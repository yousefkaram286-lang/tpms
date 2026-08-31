import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { DatabaseInitService, FACTORY_CONFIG_MIGRATION_KEY, QUALITY_MIGRATION_KEY, PIECES_PER_PRESS_MIGRATION_KEY, ADMIXTURE_DEACTIVATED_KEY } from './database-init.service';
import { StorageService } from './storage.service';
import { MasterDataHealthService } from './master-data-health.service';
import { STORE_NAMES, SEED_FLAG_KEY } from '../constants/storage.constants';
import { MASTER_DATA_MIGRATION_KEY } from './master-data-migration.service';
import { OUTPUT_RELEASE_MIGRATION_KEY } from './output-release-migration.service';

/**
 * Minimal in-memory StorageService implementation that emulates IndexedDB
 * primary-key semantics:
 *   - add(): CONSTRAINT_ERROR if an id already exists (duplicate protection)
 *   - update(): put (overwrite by id)
 *   - no automatic deletes / clears beyond explicit calls
 * This lets the real DatabaseInitService / MasterDataMigrationService /
 * MasterDataHealthService orchestration run against a fake DB.
 */
class InMemoryDB {
  private stores: Map<string, Map<string, unknown>> = new Map();

  constructor(initial: Record<string, unknown[]> = {}) {
    for (const [name, records] of Object.entries(initial)) {
      this.stores.set(name, new Map(records.map((r: any) => [r.id, r])));
    }
    for (const name of Object.values(STORE_NAMES)) {
      if (!this.stores.has(name)) this.stores.set(name, new Map());
    }
  }

  connect(): Promise<IDBDatabase> {
    return Promise.resolve({} as IDBDatabase);
  }

  private requireStore(store: string): Map<string, unknown> {
    if (!this.stores.has(store)) this.stores.set(store, new Map());
    return this.stores.get(store)!;
  }

  getAll<T>(storeName: string): Observable<T[]> {
    return new Observable<T[]>(sub => {
      const recs = Array.from(this.requireStore(storeName).values());
      sub.next(recs as T[]);
      sub.complete();
    });
  }

  getById<T>(storeName: string, id: string): Observable<T | undefined> {
    return new Observable<T | undefined>(sub => {
      sub.next(this.requireStore(storeName).get(id) as T | undefined);
      sub.complete();
    });
  }

  add<T>(storeName: string, data: T): Observable<T> {
    return new Observable<T>(sub => {
      const map = this.requireStore(storeName);
      const key = (data as any).id;
      if (map.has(key)) {
        sub.error(new DOMException(`Key already exists in the object store.`, 'ConstraintError'));
        return;
      }
      map.set(key, data);
      sub.next(data);
      sub.complete();
    });
  }

  update<T>(storeName: string, data: T): Observable<T> {
    return new Observable<T>(sub => {
      const map = this.requireStore(storeName);
      map.set((data as any).id, data);
      sub.next(data);
      sub.complete();
    });
  }

  delete(storeName: string, id: string): Observable<void> {
    return new Observable<void>(sub => {
      this.requireStore(storeName).delete(id);
      sub.next();
      sub.complete();
    });
  }

  clear(storeName: string): Observable<void> {
    return new Observable<void>(sub => {
      this.requireStore(storeName).clear();
      sub.next();
      sub.complete();
    });
  }

  count(storeName: string): Observable<number> {
    return new Observable<number>(sub => {
      sub.next(this.requireStore(storeName).size);
      sub.complete();
    });
  }

  snapshot(): Record<string, unknown[]> {
    const out: Record<string, unknown[]> = {};
    for (const [name, map] of this.stores) {
      out[name] = Array.from(map.values());
    }
    return out;
  }
}

describe('DatabaseInitService initialize() — master-data integrity', () => {
  let service: DatabaseInitService;
  let db: InMemoryDB;
  let health: MasterDataHealthService;

  function provideStorage(dbInstance: InMemoryDB) {
    return { provide: StorageService, useValue: dbInstance };
  }

  function setUp(initial: Record<string, unknown[]> = {}) {
    db = new InMemoryDB(initial);
    TestBed.configureTestingModule({
      providers: [provideStorage(db)]
    });
    service = TestBed.inject(DatabaseInitService);
    health = TestBed.inject(MasterDataHealthService);
  }

  function clearLocalStorage() {
    const flags = [
      SEED_FLAG_KEY, MASTER_DATA_MIGRATION_KEY, OUTPUT_RELEASE_MIGRATION_KEY,
      FACTORY_CONFIG_MIGRATION_KEY, QUALITY_MIGRATION_KEY,
      PIECES_PER_PRESS_MIGRATION_KEY, ADMIXTURE_DEACTIVATED_KEY,
      'tpms_db_seeded_v2', 'tpms_db_seeded'
    ];
    for (const f of flags) localStorage.removeItem(f);
  }

  function setFlags(...flags: string[]) {
    for (const f of flags) localStorage.setItem(f, 'true');
  }

  const NOW = '2026-01-01T00:00:00.000Z';

  const healthyMaster = () => ({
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
      { id: 'mat-001', name: 'Sand', unit: 'kg', conversionKgPerM3: 1625, active: true, createdAt: NOW },
      { id: 'mat-002', name: 'Aggregate', unit: 'kg', conversionKgPerM3: 1550, active: true, createdAt: NOW },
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
    ],
    [STORE_NAMES.LINE_PRODUCTS]: [
      { id: 'lpm-lin-001-prd-001', lineId: 'lin-001', productId: 'prd-001', createdAt: NOW }
    ],
    [STORE_NAMES.MACHINES]: [
      { id: 'mac-001', name: 'Press Alpha', lineId: 'lin-001', active: true, createdAt: NOW }
    ]
  });

  const operational = () => ({
    [STORE_NAMES.PRODUCTIONS]: [{ id: 'prod-001', sessionId: 'sess-001', productId: 'prd-001', presses: 100, produced: 1250, createdAt: NOW }],
    [STORE_NAMES.PRODUCTION_SESSIONS]: [{ id: 'sess-001', date: '2026-01-01', lineId: 'lin-001', shiftId: 'shf-001', items: [], createdAt: NOW }],
    [STORE_NAMES.MATERIAL_RECORDS]: [{ id: 'mr-001', sessionId: 'sess-001', materialId: 'mat-001', plannedKg: 1000, actualKg: 990, createdAt: NOW }],
    [STORE_NAMES.QUALITY_TESTS]: [{ id: 'qt-001', productId: 'prd-001', lineId: 'lin-001', date: '2026-01-01', samples: [], createdAt: NOW }],
    [STORE_NAMES.OUTPUT_RELEASES]: [{ id: 'or-001', releaseDate: '2026-01-01', lineId: 'lin-001', releasedQuantity: 1000, dataSource: 'MANUAL', createdAt: NOW }]
  });

  beforeEach(() => clearLocalStorage());

  function products(db: Record<string, unknown[]>): Array<{ id: string; name: string; active?: boolean }> {
    return (db[STORE_NAMES.PRODUCTS] || []) as Array<{ id: string; name: string; active?: boolean }>;
  }

  it('INIT-01: fresh DB with no flags seeds healthy master data', (done) => {
    setUp({});
    service.initialize().subscribe(ok => {
      expect(ok).toBeTrue();
      const snap = db.snapshot();
      expect(products(snap).length).toBe(7);
      expect((snap[STORE_NAMES.LINES] || []).length).toBe(5);
      expect((snap[STORE_NAMES.SHIFTS] || []).length).toBe(2);
      expect((snap[STORE_NAMES.MATERIALS] || []).length).toBeGreaterThanOrEqual(4);
      done();
    });
  });

  it('INIT-02: healthy DB with flags=true produces no duplicate masters (idempotent, no reseed)', (done) => {
    setUp(healthyMaster());
    setFlags(SEED_FLAG_KEY, MASTER_DATA_MIGRATION_KEY, OUTPUT_RELEASE_MIGRATION_KEY,
      FACTORY_CONFIG_MIGRATION_KEY, QUALITY_MIGRATION_KEY,
      PIECES_PER_PRESS_MIGRATION_KEY, ADMIXTURE_DEACTIVATED_KEY);
    const before = products(db.snapshot()).length;
    service.initialize().subscribe(ok => {
      expect(ok).toBeTrue();
      const after = products(db.snapshot()).length;
      expect(after).toBe(before);
      expect(after).toBe(7);
      done();
    });
  });

  it('INIT-09: fresh first boot runs the full chain incl. Factory Config in ONE run', (done) => {
    setUp({});
    // No flags at all → genuine first boot. seedData + full migration chain must
    // complete (including Factory Config) within this single initialize() call.
    service.initialize().subscribe(ok => {
      expect(ok).toBeTrue();
      const snap = db.snapshot();
      // Line 4 / Line 5 must exist (factory-config created them if missing).
      const lineIds = (snap[STORE_NAMES.LINES] || []).map((l: any) => l.id);
      expect(lineIds).toContain('lin-004');
      expect(lineIds).toContain('lin-005');
      // The factory-config flag must be set in the SAME run.
      expect(localStorage.getItem(FACTORY_CONFIG_MIGRATION_KEY)).toBe('true');
      done();
    });
  });

  it('INIT-03/04/12: masters missing + operational history present → recovered, history preserved', (done) => {
    setUp({
      [STORE_NAMES.LINES]: [],
      [STORE_NAMES.SHIFTS]: [],
      [STORE_NAMES.PRODUCTS]: healthyMaster()[STORE_NAMES.PRODUCTS] as unknown[],
      [STORE_NAMES.MATERIALS]: healthyMaster()[STORE_NAMES.MATERIALS] as unknown[],
      ...operational()
    });
    setFlags(SEED_FLAG_KEY, MASTER_DATA_MIGRATION_KEY);
    const beforeProd = operational()[STORE_NAMES.PRODUCTIONS][0];
    const beforeSess = operational()[STORE_NAMES.PRODUCTION_SESSIONS][0];
    const beforeMR = operational()[STORE_NAMES.MATERIAL_RECORDS][0];
    service.initialize().subscribe(ok => {
      expect(ok).toBeTrue();
      const snap = db.snapshot();
      expect((snap[STORE_NAMES.LINES] || []).length).toBe(5);
      expect((snap[STORE_NAMES.SHIFTS] || []).length).toBe(2);
      // Operational history that no migration legitimately rewrites stays byte-identical.
      expect((snap[STORE_NAMES.PRODUCTIONS] || [])[0]).toEqual(beforeProd);
      expect((snap[STORE_NAMES.PRODUCTION_SESSIONS] || [])[0]).toEqual(beforeSess);
      expect((snap[STORE_NAMES.MATERIAL_RECORDS] || [])[0]).toEqual(beforeMR);
      // Output releases: records are preserved (ids still present, never cleared).
      const orIds = (snap[STORE_NAMES.OUTPUT_RELEASES] || []).map((r: any) => r.id);
      expect(orIds).toContain('or-001');
      done();
    });
  });

  it('INIT-08: Admixture present remains inactive and is not re-activated', (done) => {
    setUp(healthyMaster());
    setFlags(SEED_FLAG_KEY, MASTER_DATA_MIGRATION_KEY, FACTORY_CONFIG_MIGRATION_KEY);
    service.initialize().subscribe(ok => {
      expect(ok).toBeTrue();
      const mats = db.snapshot()[STORE_NAMES.MATERIALS] as Array<{ id: string; active: boolean; name: string }>;
      const admixture = mats.find(m => m.id === 'mat-005' || m.name === 'Admixture');
      expect(admixture).toBeDefined();
      expect(admixture!.active).toBeFalse();
      done();
    });
  });

  it('INIT-11: repeated initialize() is idempotent (no duplicate masters)', (done) => {
    setUp(healthyMaster());
    setFlags(SEED_FLAG_KEY, MASTER_DATA_MIGRATION_KEY, OUTPUT_RELEASE_MIGRATION_KEY,
      FACTORY_CONFIG_MIGRATION_KEY, QUALITY_MIGRATION_KEY,
      PIECES_PER_PRESS_MIGRATION_KEY, ADMIXTURE_DEACTIVATED_KEY);
    service.initialize().pipe(
      // second call
    ).subscribe(() => {
      service.initialize().subscribe(() => {
        const snap = db.snapshot();
        expect(products(snap).length).toBe(7);
        const lineIds = (snap[STORE_NAMES.LINES] || []).map((l: any) => l.id);
        const lpIds = (snap[STORE_NAMES.LINE_PRODUCTS] || []).map((l: any) => l.id);
        expect(new Set(lineIds).size).toBe(lineIds.length);
        expect(new Set(lpIds).size).toBe(lpIds.length);
        done();
      });
    });
  });

  it('INIT-10: recovery failure is surfaced — initialize does not falsely succeed', (done) => {
    setUp({ [STORE_NAMES.LINES]: [], [STORE_NAMES.SHIFTS]: [], [STORE_NAMES.PRODUCTS]: [] });
    setFlags(SEED_FLAG_KEY);
    // Force a failure in the recovery write path.
    db.add = (storeName: string, _data: unknown) =>
      new Observable(() => { throw new Error('simulated recovery failure'); });

    service.initialize().subscribe({
      next: () => {
        // Should NOT emit a value on failure.
        fail('initialize() should have rejected instead of emitting a value.');
      },
      error: (err) => {
        expect(err).toBeDefined();
        done();
      }
    });
  });
});
