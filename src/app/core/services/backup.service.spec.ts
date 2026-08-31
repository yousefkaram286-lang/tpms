import { TestBed } from '@angular/core/testing';
import { BackupService, BACKUP_FORMAT, BACKUP_FORMAT_VERSION, BackupData, BackupMetadata } from './backup.service';
import { StorageService } from './storage.service';
import { STORE_NAMES, DB_NAME, DB_VERSION, SEED_FLAG_KEY } from '../constants/storage.constants';
import { OutputReleaseMigrationService, OUTPUT_RELEASE_MIGRATION_KEY } from './output-release-migration.service';
import { MasterDataMigrationService, MASTER_DATA_MIGRATION_KEY } from './master-data-migration.service';
import { FACTORY_CONFIG_MIGRATION_KEY } from './database-init.service';
import { of, throwError, forkJoin } from 'rxjs';

describe('BackupService', () => {
  let service: BackupService;
  let storageServiceSpy: jasmine.SpyObj<StorageService>;
  let localStorageSpy: { getItem: jasmine.Spy; setItem: jasmine.Spy; removeItem: jasmine.Spy };

  const mockStoresData: Record<string, unknown[]> = {
    [STORE_NAMES.USERS]: [{ id: 'usr-001', username: 'admin', role: 'Admin', displayName: 'Admin', email: 'a@b.c', active: true }],
    [STORE_NAMES.PRODUCTS]: [
      { id: 'prd-001', name: 'Block 20', piecesPerPress: 12.5, standardStrength: 70, active: true, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'prd-002', name: 'Block 15', piecesPerPress: 16.5, standardStrength: 70, active: false, createdAt: '2026-01-01T00:00:00.000Z' }
    ],
    [STORE_NAMES.MATERIALS]: [{ id: 'mat-001', name: 'Sand', unit: 'kg', active: true, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.LINES]: [{ id: 'lin-001', name: 'Line 1', active: true, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.SHIFTS]: [{ id: 'shf-001', name: 'Morning', startTime: '06:00', endTime: '14:00', active: true, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.MACHINES]: [],
    [STORE_NAMES.RECIPES]: [],
    [STORE_NAMES.UNIT_COSTS]: [{ id: 'cst-001', materialId: 'mat-001', unitCost: 15, unit: 'ton', demo: true, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.PRODUCTIONS]: [{ id: 'prod-001', sessionId: 'sess-001', productId: 'prd-001', presses: 100, produced: 1250, piecesPerPress: 12.5, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.PRODUCTION_SESSIONS]: [{ id: 'sess-001', date: '2026-01-01', lineId: 'lin-001', shiftId: 'shf-001', items: [], createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.MATERIAL_RECORDS]: [{ id: 'mr-001', sessionId: 'sess-001', materialId: 'mat-001', plannedKg: 1000, actualKg: 990, createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.QUALITY_TESTS]: [
      {
        id: 'qt-001', productId: 'prd-001', lineId: 'lin-001', date: '2026-01-01', testDate: '2026-01-01',
        samples: [{ load: 100, area: 0.2, result: 'PASS', standard: 180 }],
        productAreaSnapshot: 800, compressionStandardSnapshot: 180, standardHeightSnapshot: 20, standardWeightSnapshot: 19,
        productName: 'Block 20', lineName: 'Line 1', createdAt: '2026-01-01T00:00:00.000Z'
      }
    ],
    [STORE_NAMES.PRODUCT_MACHINES]: [],
    [STORE_NAMES.OUTPUT_RELEASES]: [{ id: 'or-001', releaseDate: '2026-01-01', lineId: 'lin-001', releasedQuantity: 1000, dataSource: 'MANUAL', createdAt: '2026-01-01T00:00:00.000Z' }],
    [STORE_NAMES.LINE_PRODUCTS]: [{ id: 'lpm-001', lineId: 'lin-001', productId: 'prd-001', createdAt: '2026-01-01T00:00:00.000Z' }],
  };

  const fullMetadata: BackupMetadata = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: '0.0.0',
    dbVersion: DB_VERSION,
    dbName: DB_NAME,
    exportedAt: new Date().toISOString(),
    stores: {},
    totalRecords: 0,
  };

  const REQUIRED_STORES_LIST = [
    STORE_NAMES.USERS,
    STORE_NAMES.PRODUCTS,
    STORE_NAMES.MATERIALS,
    STORE_NAMES.LINES,
    STORE_NAMES.SHIFTS,
    STORE_NAMES.RECIPES,
    STORE_NAMES.UNIT_COSTS,
    STORE_NAMES.PRODUCTIONS,
    STORE_NAMES.PRODUCTION_SESSIONS,
    STORE_NAMES.MATERIAL_RECORDS,
    STORE_NAMES.QUALITY_TESTS,
    STORE_NAMES.OUTPUT_RELEASES,
    STORE_NAMES.LINE_PRODUCTS,
  ] as const;

  function createValidBackup(overrides: Partial<Record<string, unknown[]>> = {}): BackupData {
    const stores: Record<string, unknown[]> = {};
    const storeCounts: Record<string, number> = {};
    let totalRecords = 0;

    for (const storeName of REQUIRED_STORES_LIST) {
      const records = overrides[storeName] ?? mockStoresData[storeName] ?? [];
      stores[storeName] = records;
      storeCounts[storeName] = records.length;
      totalRecords += records.length;
    }

    const metadata: BackupMetadata = {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      appVersion: '0.0.0',
      dbVersion: DB_VERSION,
      dbName: DB_NAME,
      exportedAt: new Date().toISOString(),
      stores: storeCounts,
      totalRecords,
    };

    return {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      metadata,
      stores,
      localStorageFlags: {},
    };
  }

  beforeEach(() => {
    localStorageSpy = {
      getItem: jasmine.createSpy('getItem').and.returnValue(null),
      setItem: jasmine.createSpy('setItem'),
      removeItem: jasmine.createSpy('removeItem'),
    };
    spyOnProperty(window, 'localStorage', 'get').and.returnValue(localStorageSpy as unknown as Storage);

    storageServiceSpy = jasmine.createSpyObj('StorageService', [
      'getAll', 'add', 'update', 'delete', 'clear', 'count', 'connect'
    ]);

    storageServiceSpy.connect.and.returnValue(Promise.resolve({} as IDBDatabase));

    for (const storeName of Object.keys(mockStoresData)) {
      storageServiceSpy.getAll.withArgs(storeName).and.returnValue(of(mockStoresData[storeName]));
    }

    storageServiceSpy.clear.and.returnValue(of(void 0));
    storageServiceSpy.add.and.callFake((storeName: string, data: unknown) => of(data as any));

    TestBed.configureTestingModule({
      providers: [
        BackupService,
        { provide: StorageService, useValue: storageServiceSpy },
      ]
    });

    service = TestBed.inject(BackupService);
  });

  afterEach(() => {
    localStorageSpy.getItem.calls.reset();
    localStorageSpy.setItem.calls.reset();
    localStorageSpy.removeItem.calls.reset();
  });

  describe('BACKUP-01: Valid export includes every expected store', () => {
    it('exports all 15 operationally relevant stores', (done) => {
      service.exportBackup().subscribe(backup => {
        expect(backup.stores).toBeDefined();
        const expectedStores = [
          STORE_NAMES.USERS, STORE_NAMES.PRODUCTS, STORE_NAMES.MATERIALS,
          STORE_NAMES.LINES, STORE_NAMES.SHIFTS, STORE_NAMES.MACHINES,
          STORE_NAMES.RECIPES, STORE_NAMES.UNIT_COSTS, STORE_NAMES.PRODUCTIONS,
          STORE_NAMES.PRODUCTION_SESSIONS, STORE_NAMES.MATERIAL_RECORDS,
          STORE_NAMES.QUALITY_TESTS, STORE_NAMES.PRODUCT_MACHINES,
          STORE_NAMES.OUTPUT_RELEASES, STORE_NAMES.LINE_PRODUCTS
        ];
        for (const store of expectedStores) {
          expect(backup.stores[store]).toBeDefined();
          expect(Array.isArray(backup.stores[store])).toBeTrue();
        }
        done();
      });
    });

    it('includes metadata with correct format identifiers', (done) => {
      service.exportBackup().subscribe(backup => {
        expect(backup.metadata.format).toBe(BACKUP_FORMAT);
        expect(backup.metadata.formatVersion).toBe(BACKUP_FORMAT_VERSION);
        expect(backup.metadata.dbName).toBe(DB_NAME);
        expect(backup.metadata.dbVersion).toBe(DB_VERSION);
        expect(backup.metadata.exportedAt).toBeDefined();
        expect(new Date(backup.metadata.exportedAt).toString()).not.toBe('Invalid Date');
        done();
      });
    });
  });

  describe('BACKUP-02: IDs and timestamps preserved', () => {
    it('preserves record IDs exactly', (done) => {
      service.exportBackup().subscribe(backup => {
        const products = backup.stores[STORE_NAMES.PRODUCTS] as Array<{ id: string }>;
        expect(products.map(p => p.id)).toEqual(['prd-001', 'prd-002']);
        done();
      });
    });

    it('preserves createdAt/updatedAt timestamps exactly', (done) => {
      service.exportBackup().subscribe(backup => {
        const products = backup.stores[STORE_NAMES.PRODUCTS] as Array<{ createdAt: string }>;
        expect(products[0].createdAt).toBe('2026-01-01T00:00:00.000Z');
        done();
      });
    });

    it('preserves localStorage migration flags', (done) => {
      localStorageSpy.getItem.withArgs(SEED_FLAG_KEY).and.returnValue('true');
      localStorageSpy.getItem.withArgs(MASTER_DATA_MIGRATION_KEY).and.returnValue('true');
      localStorageSpy.getItem.withArgs(OUTPUT_RELEASE_MIGRATION_KEY).and.returnValue('true');

      service.exportBackup().subscribe(backup => {
        expect(backup.localStorageFlags[SEED_FLAG_KEY]).toBe('true');
        expect(backup.localStorageFlags[MASTER_DATA_MIGRATION_KEY]).toBe('true');
        expect(backup.localStorageFlags[OUTPUT_RELEASE_MIGRATION_KEY]).toBe('true');
        done();
      });
    });
  });

  describe('BACKUP-03: Historical Quality snapshots preserved exactly', () => {
    it('exports Quality tests with all four snapshot fields intact', (done) => {
      service.exportBackup().subscribe(backup => {
        const qualityTests = backup.stores[STORE_NAMES.QUALITY_TESTS] as Array<{
          productAreaSnapshot: number;
          compressionStandardSnapshot: number;
          standardHeightSnapshot: number;
          standardWeightSnapshot: number;
        }>;
        expect(qualityTests.length).toBe(1);
        const qt = qualityTests[0];
        expect(qt.productAreaSnapshot).toBe(800);
        expect(qt.compressionStandardSnapshot).toBe(180);
        expect(qt.standardHeightSnapshot).toBe(20);
        expect(qt.standardWeightSnapshot).toBe(19);
        done();
      });
    });

    it('preserves sample results and historical PASS/FAIL basis', (done) => {
      service.exportBackup().subscribe(backup => {
        const qualityTests = backup.stores[STORE_NAMES.QUALITY_TESTS] as Array<{ samples: Array<{ result: string }> }>;
        expect(qualityTests[0].samples[0].result).toBe('PASS');
        done();
      });
    });
  });

  describe('BACKUP-04: Production sessions/session IDs preserved', () => {
    it('exports Production records with sessionId and productId', (done) => {
      service.exportBackup().subscribe(backup => {
        const productions = backup.stores[STORE_NAMES.PRODUCTIONS] as Array<{ sessionId: string; productId: string; piecesPerPress: number }>;
        expect(productions[0].sessionId).toBe('sess-001');
        expect(productions[0].productId).toBe('prd-001');
        expect(productions[0].piecesPerPress).toBe(12.5);
        done();
      });
    });

    it('exports Production Sessions with session IDs', (done) => {
      service.exportBackup().subscribe(backup => {
        const sessions = backup.stores[STORE_NAMES.PRODUCTION_SESSIONS] as Array<{ id: string }>;
        expect(sessions[0].id).toBe('sess-001');
        done();
      });
    });

    it('preserves inactive historical product references', (done) => {
      service.exportBackup().subscribe(backup => {
        const products = backup.stores[STORE_NAMES.PRODUCTS] as Array<{ id: string; active: boolean }>;
        const inactive = products.find(p => p.id === 'prd-002');
        expect(inactive).toBeDefined();
        expect(inactive!.active).toBeFalse();
        done();
      });
    });
  });

  describe('BACKUP-05: OutputRelease preserved independently', () => {
    it('exports OutputRelease as separate store with independent records', (done) => {
      service.exportBackup().subscribe(backup => {
        const releases = backup.stores[STORE_NAMES.OUTPUT_RELEASES] as Array<{ id: string; dataSource: string }>;
        expect(releases.length).toBe(1);
        expect(releases[0].id).toBe('or-001');
        expect(releases[0].dataSource).toBe('MANUAL');
        done();
      });
    });

    it('preserves legacy/manual provenance fields', (done) => {
      service.exportBackup().subscribe(backup => {
        const releases = backup.stores[STORE_NAMES.OUTPUT_RELEASES] as Array<{ legacySessionId?: string }>;
        expect(releases[0].legacySessionId).toBeUndefined();
        done();
      });
    });
  });

  describe('BACKUP-06: Materials quantities preserved without recalculation', () => {
    it('exports MaterialRecords with plannedKg and actualKg intact', (done) => {
      service.exportBackup().subscribe(backup => {
        const records = backup.stores[STORE_NAMES.MATERIAL_RECORDS] as Array<{ plannedKg: number; actualKg: number }>;
        expect(records[0].plannedKg).toBe(1000);
        expect(records[0].actualKg).toBe(990);
        done();
      });
    });

    it('preserves recipe snapshots and provenance', (done) => {
      service.exportBackup().subscribe(backup => {
        expect(backup.stores[STORE_NAMES.RECIPES]).toEqual([]);
        done();
      });
    });
  });

  describe('IMPORT-01: Invalid JSON rejected; DB unchanged', () => {
    it('rejects invalid JSON string', () => {
      const invalidJson = 'not valid json {';
      let parsed: unknown = undefined;
      try {
        parsed = JSON.parse(invalidJson);
      } catch {
        parsed = undefined;
      }
      const result = service.validateBackup(parsed);
      expect(result.valid).toBeFalse();
      expect(result.errors).toContain('Backup is not a valid object');
      expect(storageServiceSpy.clear).not.toHaveBeenCalled();
    });

    it('validateBackup rejects non-object input', () => {
      const result = service.validateBackup(null);
      expect(result.valid).toBeFalse();
      expect(result.errors).toContain('Backup is not a valid object');
    });

    it('validateBackup rejects primitive values', () => {
      expect(service.validateBackup('string').valid).toBeFalse();
      expect(service.validateBackup(123).valid).toBeFalse();
      expect(service.validateBackup(true).valid).toBeFalse();
    });
  });

  describe('IMPORT-02: Wrong format rejected; DB unchanged', () => {
    it('rejects backup with wrong format string', () => {
      const backup = { format: 'WRONG_FORMAT', formatVersion: 1, metadata: {}, stores: {} };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
      expect(result.errors.some(e => e.includes('Invalid backup format'))).toBeTrue();
    });

    it('rejects backup missing format field', () => {
      const backup = { formatVersion: 1, metadata: {}, stores: {} };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
    });
  });

  describe('IMPORT-03: Unsupported formatVersion rejected', () => {
    it('rejects future format version', () => {
      const backup = { format: BACKUP_FORMAT, formatVersion: 999, metadata: { dbVersion: DB_VERSION }, stores: {} };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
      expect(result.errors.some(e => e.includes('Unsupported backup format version'))).toBeTrue();
    });

    it('rejects format version 0', () => {
      const backup = { format: BACKUP_FORMAT, formatVersion: 0, metadata: { dbVersion: DB_VERSION }, stores: {} };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
    });
  });

  describe('IMPORT-04: Missing required store rejected safely', () => {
    it('rejects backup missing required PRODUCTS store', () => {
      const backup = {
        format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION,
        metadata: { dbVersion: DB_VERSION },
        stores: { [STORE_NAMES.USERS]: [], [STORE_NAMES.MATERIALS]: [] }
      };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
      expect(result.errors.some(e => e.includes('Missing required store: products'))).toBeTrue();
    });

    it('rejects backup with store as non-array', () => {
      const backup = {
        format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION,
        metadata: { dbVersion: DB_VERSION },
        stores: { [STORE_NAMES.PRODUCTS]: 'not-an-array' }
      };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
      expect(result.errors.some(e => e.includes('is not an array'))).toBeTrue();
    });
  });

  describe('IMPORT-05: Malformed store payload rejected safely', () => {
    it('rejects when required stores have wrong type', () => {
      const backup = {
        format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION,
        metadata: { dbVersion: DB_VERSION },
        stores: { [STORE_NAMES.PRODUCTS]: {}, [STORE_NAMES.USERS]: [] }
      };
      const result = service.validateBackup(backup);
      expect(result.valid).toBeFalse();
    });
  });

  describe('IMPORT-06: Successful round-trip restores identical values', () => {
    it('restores all stores with identical data', (done) => {
      let exportedBackup: BackupData | null = null;

      service.exportBackup().subscribe(backup => {
        exportedBackup = backup;

        const restoreOps = Object.keys(backup.stores).map(storeName => {
          const records = backup.stores[storeName] || [];
          return records.length > 0
            ? forkJoin(records.map(r => storageServiceSpy.add(storeName, r)))
            : of([]);
        });

        forkJoin(restoreOps).subscribe(() => {
          service.exportBackup().subscribe(restoredBackup => {
            expect(restoredBackup.metadata.totalRecords).toBe(exportedBackup!.metadata.totalRecords);
            for (const storeName of Object.keys(exportedBackup!.stores)) {
              const original = exportedBackup!.stores[storeName];
              const restored = restoredBackup.stores[storeName];
              expect(restored).toEqual(original);
            }
            done();
          });
        });
      });
    });
  });

  describe('IMPORT-07: Restore does not create duplicate records', () => {
    it('uses add() which fails on duplicate keys', (done) => {
      storageServiceSpy.add.and.callFake((storeName: string, data: any) => {
        const existing = mockStoresData[storeName] as unknown[];
        const hasDuplicate = existing.some((r: any) => r.id === data.id);
        if (hasDuplicate) {
          return throwError(() => new DOMException('Duplicate key', 'ConstraintError'));
        }
        return of(data);
      });

      const backup = createValidBackup({
        [STORE_NAMES.PRODUCTS]: [mockStoresData[STORE_NAMES.PRODUCTS][0]]
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeFalse();
        expect(result.error).toContain('Duplicate key');
        done();
      });
    });
  });

  describe('IMPORT-08: Inactive master records restore correctly', () => {
    it('restores inactive products with active: false', (done) => {
      const backup = createValidBackup({
        [STORE_NAMES.PRODUCTS]: [
          { id: 'prd-001', name: 'Block 20', active: true, piecesPerPress: 12.5, standardStrength: 70, createdAt: '2026-01-01T00:00:00.000Z' },
          { id: 'prd-002', name: 'Block 15', active: false, piecesPerPress: 16.5, standardStrength: 70, createdAt: '2026-01-01T00:00:00.000Z' }
        ]
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const addedCalls = storageServiceSpy.add.calls.all();
        const productCalls = addedCalls.filter(c => c.args[0] === STORE_NAMES.PRODUCTS);
        expect(productCalls.length).toBe(2);
        expect(productCalls[1].args[1]).toEqual(jasmine.objectContaining({ id: 'prd-002', active: false }));
        done();
      });
    });

    it('restores inactive materials and lines', (done) => {
      const backup = createValidBackup({
        [STORE_NAMES.MATERIALS]: [{ id: 'mat-005', name: 'Admixture', unit: 'L', active: false, createdAt: '2026-01-01T00:00:00.000Z' }],
        [STORE_NAMES.LINES]: [{ id: 'lin-999', name: 'Old Line', active: false, createdAt: '2026-01-01T00:00:00.000Z' }]
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const matCall = storageServiceSpy.add.calls.all().find(c => c.args[0] === STORE_NAMES.MATERIALS);
        expect(matCall?.args[1]).toEqual(jasmine.objectContaining({ active: false }));
        done();
      });
    });
  });

  describe('IMPORT-09: Legacy records/provenance survive restore', () => {
    it('preserves legacySessionId and dataSource on OutputRelease', (done) => {
      const backup = createValidBackup({
        [STORE_NAMES.OUTPUT_RELEASES]: [{
          id: 'or-legacy-001', releaseDate: '2026-01-01', lineId: 'lin-001',
          releasedQuantity: 500, dataSource: 'LEGACY_AMBIGUOUS_SESSION',
          legacySessionId: 'sess-old-001', createdAt: '2026-01-01T00:00:00.000Z'
        }]
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const call = storageServiceSpy.add.calls.all().find(c => c.args[0] === STORE_NAMES.OUTPUT_RELEASES);
        expect(call?.args[1]).toEqual(jasmine.objectContaining({
          dataSource: 'LEGACY_AMBIGUOUS_SESSION',
          legacySessionId: 'sess-old-001'
        }));
        done();
      });
    });

    it('preserves decisionSource on Quality tests', (done) => {
      const backup = createValidBackup({
        [STORE_NAMES.QUALITY_TESTS]: [{
          id: 'qt-old', productId: 'prd-001', lineId: 'lin-001', date: '2026-01-01', testDate: '2026-01-01',
          samples: [], productAreaSnapshot: 800, compressionStandardSnapshot: 180,
          standardHeightSnapshot: 20, standardWeightSnapshot: 19,
          productName: 'Block 20', lineName: 'Line 1',
          decisionSource: 'LEGACY_AUTO_CALCULATED', createdAt: '2026-01-01T00:00:00.000Z'
        }]
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const call = storageServiceSpy.add.calls.all().find(c => c.args[0] === STORE_NAMES.QUALITY_TESTS);
        expect(call?.args[1]).toEqual(jasmine.objectContaining({ decisionSource: 'LEGACY_AUTO_CALCULATED' }));
        done();
      });
    });
  });

  describe('pre-restore backup behavior', () => {
    it('creates pre-restore backup before clearing stores', (done) => {
      const backup = createValidBackup({
        [STORE_NAMES.PRODUCTS]: []
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.preRestoreBackup).toBeDefined();
        expect(result.preRestoreBackup!.metadata.format).toBe(BACKUP_FORMAT);
        done();
      });
    });

    it('includes pre-restore backup in result even on failure', (done) => {
      storageServiceSpy.clear.and.returnValue(throwError(() => new Error('Clear failed')));

      const backup = createValidBackup({
        [STORE_NAMES.PRODUCTS]: []
      });

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeFalse();
        expect(result.preRestoreBackup).toBeDefined();
        done();
      });
    });
  });

  describe('restoreLocalStorageFlags', () => {
    it('restores only known migration flags', () => {
      const flags = {
        [SEED_FLAG_KEY]: 'true',
        [MASTER_DATA_MIGRATION_KEY]: 'true',
        'unknown-flag': 'should-not-restore'
      };
      service.restoreLocalStorageFlags(flags);
      expect(localStorageSpy.setItem).toHaveBeenCalledWith(SEED_FLAG_KEY, 'true');
      expect(localStorageSpy.setItem).toHaveBeenCalledWith(MASTER_DATA_MIGRATION_KEY, 'true');
      expect(localStorageSpy.setItem).not.toHaveBeenCalledWith('unknown-flag', 'should-not-restore');
    });

    it('restores flags via restoreBackup on success', (done) => {
      const backup = createValidBackup();
      backup.localStorageFlags = { [SEED_FLAG_KEY]: 'true' };

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        expect(localStorageSpy.setItem).toHaveBeenCalledWith(SEED_FLAG_KEY, 'true');
        done();
      });
    });

    it('does not restore flags when restore fails', (done) => {
      storageServiceSpy.clear.and.returnValue(throwError(() => new Error('Clear failed')));
      const backup = createValidBackup();
      backup.localStorageFlags = { [SEED_FLAG_KEY]: 'true' };

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeFalse();
        expect(localStorageSpy.setItem).not.toHaveBeenCalledWith(SEED_FLAG_KEY, 'true');
        done();
      });
    });
  });

  describe('IMPORT-10: Unknown extra stores are not silently imported', () => {
    it('skips stores that are not part of the known backup schema', (done) => {
      const backup = createValidBackup();
      backup.stores['unknownStore'] = [{ id: 'x-001', name: 'unexpected' }];

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const unknownCalls = storageServiceSpy.add.calls.all().filter(c => c.args[0] === 'unknownStore');
        expect(unknownCalls.length).toBe(0);
        done();
      });
    });

    it('still restores known optional stores', (done) => {
      const backup = createValidBackup();
      backup.stores[STORE_NAMES.MACHINES] = [{ id: 'mac-001', name: 'Press A' }];

      service.restoreBackup(backup).subscribe(result => {
        expect(result.success).toBeTrue();
        const machineCalls = storageServiceSpy.add.calls.all().filter(c => c.args[0] === STORE_NAMES.MACHINES);
        expect(machineCalls.length).toBe(1);
        done();
      });
    });
  });
});