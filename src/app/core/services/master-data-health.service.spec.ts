import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MasterDataHealthService, MASTER_DATA_HEALTH_REMEDIATED_KEY } from './master-data-health.service';
import { StorageService } from './storage.service';
import { MasterDataMigrationService } from './master-data-migration.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { FACTORY_CONFIG_MIGRATION_KEY } from './database-init.service';

describe('MasterDataHealthService', () => {
  let service: MasterDataHealthService;
  let storage: jasmine.SpyObj<StorageService>;
  let masterMigration: jasmine.SpyObj<MasterDataMigrationService>;
  let localStorageSpy: { getItem: jasmine.Spy; setItem: jasmine.Spy; removeItem: jasmine.Spy };

  const NOW = '2026-01-01T00:00:00.000Z';

  // Full healthy master-data store snapshot.
  const FULL: Record<string, unknown[]> = {
    [STORE_NAMES.PRODUCTS]: [
      { id: 'prd-001', name: 'Block 20', type: 'BLOCK', active: true, createdAt: NOW },
      { id: 'prd-002', name: 'Block 15', type: 'BLOCK', active: true, createdAt: NOW },
      { id: 'prd-004', name: 'Solid 12', type: 'SOLID', active: true, createdAt: NOW },
      { id: 'prd-005', name: 'Solid 10', type: 'SOLID', active: true, createdAt: NOW },
      { id: 'prd-006', name: 'Block 25', type: 'BLOCK', active: true, createdAt: NOW },
      { id: 'prd-007', name: 'Block 12', type: 'BLOCK', active: true, createdAt: NOW },
      { id: 'prd-008', name: 'Block 10', type: 'BLOCK', active: true, createdAt: NOW }
    ],
    [STORE_NAMES.MATERIALS]: [
      { id: 'mat-001', name: 'Sand', unit: 'kg', active: true, createdAt: NOW },
      { id: 'mat-002', name: 'Aggregate', unit: 'kg', active: true, createdAt: NOW },
      { id: 'mat-003', name: 'Cement', unit: 'kg', active: true, createdAt: NOW },
      { id: 'mat-004', name: 'Water', unit: 'L', active: true, createdAt: NOW },
      { id: 'mat-005', name: 'Admixture', unit: 'L', active: false, createdAt: NOW }
    ],
    [STORE_NAMES.LINES]: [
      { id: 'lin-001', name: 'Line 1', active: true, createdAt: NOW },
      { id: 'lin-002', name: 'Line 2', active: true, createdAt: NOW },
      { id: 'lin-003', name: 'Line 3', active: true, createdAt: NOW },
      { id: 'lin-004', name: 'Line 4', active: true, createdAt: NOW },
      { id: 'lin-005', name: 'Line 5', active: true, createdAt: NOW }
    ],
    [STORE_NAMES.SHIFTS]: [
      { id: 'shf-001', name: 'Morning', startTime: '06:00', endTime: '14:00', active: true, createdAt: NOW },
      { id: 'shf-002', name: 'Overtime', startTime: '14:00', endTime: '18:00', active: true, createdAt: NOW }
    ]
  };

  const OPERATIONAL = {
    [STORE_NAMES.PRODUCTIONS]: [{ id: 'prod-001', sessionId: 'sess-001', productId: 'prd-001', presses: 100, produced: 1250, createdAt: NOW }],
    [STORE_NAMES.PRODUCTION_SESSIONS]: [{ id: 'sess-001', date: '2026-01-01', lineId: 'lin-001', shiftId: 'shf-001', items: [], createdAt: NOW }],
    [STORE_NAMES.MATERIAL_RECORDS]: [{ id: 'mr-001', sessionId: 'sess-001', materialId: 'mat-001', plannedKg: 1000, actualKg: 990, createdAt: NOW }],
    [STORE_NAMES.QUALITY_TESTS]: [{ id: 'qt-001', productId: 'prd-001', lineId: 'lin-001', date: '2026-01-01', samples: [], decisionSource: 'LEGACY_AUTO_CALCULATED', createdAt: NOW }],
    [STORE_NAMES.OUTPUT_RELEASES]: [{ id: 'or-001', releaseDate: '2026-01-01', lineId: 'lin-001', releasedQuantity: 1000, dataSource: 'MANUAL', createdAt: NOW }]
  };

  function makeStorage(storeData: Record<string, unknown[]>): void {
    // Default all reads to empty; per-store overrides below.
    storage.getAll.and.returnValue(of([]));
    for (const key of Object.keys(storeData)) {
      storage.getAll.withArgs(key).and.returnValue(of(storeData[key]));
    }
  }

  // Tracks what was added/updated per store.
  const added: Record<string, unknown[]> = {};
  const updated: Record<string, unknown[]> = {};

  beforeEach(() => {
    for (const k of Object.keys(added)) delete added[k];
    for (const k of Object.keys(updated)) delete updated[k];

    localStorageSpy = {
      getItem: jasmine.createSpy('getItem').and.returnValue(null),
      setItem: jasmine.createSpy('setItem'),
      removeItem: jasmine.createSpy('removeItem'),
    };
    spyOnProperty(window, 'localStorage', 'get').and.returnValue(localStorageSpy as unknown as Storage);

    storage = jasmine.createSpyObj('StorageService', ['getAll', 'add', 'update', 'clear', 'count', 'connect', 'getById', 'delete']);
    storage.connect.and.returnValue(Promise.resolve({} as IDBDatabase));

    storage.add.and.callFake((store: string, data: unknown) => {
      (added[store] ??= []).push(data);
      return of(data as any);
    });
    storage.update.and.callFake((store: string, data: unknown) => {
      (updated[store] ??= []).push(data);
      return of(data as any);
    });

    masterMigration = jasmine.createSpyObj('MasterDataMigrationService', ['migrate', 'isCompleted', 'resetForTesting']);
    masterMigration.migrate.and.returnValue(of({
      productCreates: [], productUpdates: [], productDeactivations: [], recipeUpdates: []
    }));
    masterMigration.isCompleted.and.returnValue(true);

    TestBed.configureTestingModule({
      providers: [
        MasterDataHealthService,
        { provide: StorageService, useValue: storage },
        { provide: MasterDataMigrationService, useValue: masterMigration }
      ]
    });
    service = TestBed.inject(MasterDataHealthService);
  });

  describe('assess()', () => {
    it('reports healthy when all core stores are populated', (done) => {
      makeStorage(FULL);
      service.assess().subscribe(h => {
        expect(h.coreHealthy).toBeTrue();
        expect(h.recoverable).toBeFalse();
        done();
      });
    });

    it('reports recoverable when a core store is empty', (done) => {
      const partial = { ...FULL, [STORE_NAMES.LINES]: [] };
      makeStorage(partial);
      service.assess().subscribe(h => {
        expect(h.coreHealthy).toBeFalse();
        expect(h.missingCore).toContain(STORE_NAMES.LINES);
        done();
      });
    });
  });

  describe('reconcile()', () => {
    it('INIT-03: restores missing core masters additively (does not clear anything)', (done) => {
      // Only a couple of materials present; lines/shifts empty.
      makeStorage({
        [STORE_NAMES.PRODUCTS]: FULL[STORE_NAMES.PRODUCTS] as unknown[],
        [STORE_NAMES.MATERIALS]: [(FULL[STORE_NAMES.MATERIALS] as unknown[])[0]],
        [STORE_NAMES.LINES]: [],
        [STORE_NAMES.SHIFTS]: [],
        [STORE_NAMES.LINE_PRODUCTS]: [],
        [STORE_NAMES.MACHINES]: [],
        [STORE_NAMES.UNIT_COSTS]: [],
        [STORE_NAMES.RECIPES]: [],
        [STORE_NAMES.PRODUCT_MACHINES]: []
      });

      service.reconcile().subscribe(success => {
        expect(success).toBeTrue();
        expect(storage.clear).not.toHaveBeenCalled();
        expect(added[STORE_NAMES.MATERIALS]).toBeDefined();
        expect(added[STORE_NAMES.MATERIALS]!.length).toBeGreaterThan(0);
        expect(added[STORE_NAMES.LINES]!.length).toBe(5);
        expect(added[STORE_NAMES.SHIFTS]!.length).toBe(2);
        done();
      });
    });

    it('INIT-04/12: leaves operational history stores completely untouched', (done) => {
      makeStorage({ ...FULL, ...OPERATIONAL });
      service.reconcile().subscribe(success => {
        expect(success).toBeTrue();
        for (const opStore of [
          STORE_NAMES.PRODUCTIONS, STORE_NAMES.PRODUCTION_SESSIONS,
          STORE_NAMES.MATERIAL_RECORDS, STORE_NAMES.QUALITY_TESTS, STORE_NAMES.OUTPUT_RELEASES
        ]) {
          expect(added[opStore]).toBeUndefined();
          expect(updated[opStore]).toBeUndefined();
        }
        done();
      });
    });

    it('INIT-08: a present inactive Admixture is not re-created or re-activated', (done) => {
      makeStorage(FULL);
      service.reconcile().subscribe(() => {
        const matCreates = added[STORE_NAMES.MATERIALS] as Array<{ id: string; active: boolean; name: string }> | undefined;
        const matUpdates = updated[STORE_NAMES.MATERIALS] as Array<{ id: string; active: boolean; name: string }> | undefined;
        const allTouched = [...(matCreates ?? []), ...(matUpdates ?? [])];
        expect(allTouched.some(m => m.id === 'mat-005' && m.active === true)).toBeFalse();
        expect(allTouched.some(m => m.name === 'Admixture' && m.active === true)).toBeFalse();
        done();
      });
    });

    it('sets the factory-config and remediation flags only after success', (done) => {
      makeStorage({ ...FULL, [STORE_NAMES.LINES]: [] });
      service.reconcile().subscribe(() => {
        expect(localStorageSpy.setItem).toHaveBeenCalledWith(FACTORY_CONFIG_MIGRATION_KEY, 'true');
        expect(localStorageSpy.setItem).toHaveBeenCalledWith(MASTER_DATA_HEALTH_REMEDIATED_KEY, 'true');
        done();
      });
    });

    it('INIT-10: reports failure when a store write fails (never false-ready)', (done) => {
      makeStorage({ ...FULL, [STORE_NAMES.LINES]: [] });
      storage.add.and.callFake((store: string, _data: unknown) => {
        if (store === STORE_NAMES.LINES) {
          return throwError(() => new Error('Write failed'));
        }
        return of({} as any);
      });
      service.reconcile().subscribe(success => {
        expect(success).toBeFalse();
        // Do NOT mark flags on failure.
        expect(localStorageSpy.setItem).not.toHaveBeenCalledWith(FACTORY_CONFIG_MIGRATION_KEY, 'true');
        done();
      });
    });
  });
});
