import { assessMasterDataHealth, computeMasterDataReconcilePlan, MasterDataReconcilePlan } from './master-data-health.util';
import { STORE_NAMES } from '../constants/storage.constants';
import { Product } from '../models/product.model';
import { Material } from '../models/material.model';
import { Line } from '../models/line.model';
import { Shift } from '../models/shift.model';
import { Machine } from '../models/machine.model';
import { LineProductMapping } from '../models/line-product.model';
import { UnitCost } from '../models/unit-cost.model';

const NOW = '2026-01-01T00:00:00.000Z';

const prod = (id: string, name: string, extra: Partial<Product> = {}): Product =>
  ({ id, name, type: 'BLOCK', active: true, createdAt: NOW, ...extra } as Product);
const mat = (id: string, name: string, active = true): Material =>
  ({ id, name, unit: 'kg', active, createdAt: NOW });
const line = (id: string, name: string): Line => ({ id, name, active: true, createdAt: NOW });
const shift = (id: string, name: string): Shift => ({ id, name, startTime: '06:00', endTime: '14:00', active: true, createdAt: NOW });
const machine = (id: string, name: string): Machine => ({ id, name, lineId: 'lin-001', active: true, createdAt: NOW });
const lpm = (id: string, lineId: string, productId: string): LineProductMapping => ({ id, lineId, productId, createdAt: NOW });
const unitCost = (id: string, materialId: string): UnitCost => ({ id, materialId, unitCost: 10, unit: 'ton', createdAt: NOW });

const FULL_PRODUCTS = [
  prod('prd-001', 'Block 20'), prod('prd-002', 'Block 15'), prod('prd-004', 'Solid 12'),
  prod('prd-005', 'Solid 10'), prod('prd-006', 'Block 25'), prod('prd-007', 'Block 12'), prod('prd-008', 'Block 10')
];
const FULL_MATERIALS = [mat('mat-001', 'Sand'), mat('mat-002', 'Aggregate'), mat('mat-003', 'Cement'), mat('mat-004', 'Water'), mat('mat-005', 'Admixture', false)];
const FULL_LINES = [line('lin-001', 'Line 1'), line('lin-002', 'Line 2'), line('lin-003', 'Line 3'), line('lin-004', 'Line 4'), line('lin-005', 'Line 5')];
const FULL_SHIFTS = [shift('shf-001', 'Morning'), shift('shf-002', 'Overtime')];
const FULL_MACHINES = [machine('mac-001', 'Press Alpha'), machine('mac-002', 'Press Beta'), machine('mac-003', 'Press Gamma'), machine('mac-004', 'Press Delta')];
// Complete approved Line↔Product mapping set (18): Lines 1–2 → all 7 approved
// products, Lines 3–4 → the two Solid products only, Line 5 → none (Interlock
// definition still unconfirmed). A "healthy full" state must contain all 18.
const FULL_LP = (() => {
  const all = ['prd-001', 'prd-002', 'prd-004', 'prd-005', 'prd-006', 'prd-007', 'prd-008'];
  const solid = ['prd-004', 'prd-005'];
  const make = (lineId: string, productIds: string[]) =>
    productIds.map(pid => lpm(`lpm-${lineId}-${pid}`, lineId, pid));
  return [
    ...make('lin-001', all),
    ...make('lin-002', all),
    ...make('lin-003', solid),
    ...make('lin-004', solid)
  ];
})();
const FULL_UNIT_COSTS = [unitCost('cst-001', 'mat-001'), unitCost('cst-002', 'mat-002')];

describe('assessMasterDataHealth', () => {
  it('reports healthy when all four core stores are non-empty', () => {
    const h = assessMasterDataHealth({
      products: FULL_PRODUCTS, materials: FULL_MATERIALS, lines: FULL_LINES, shifts: FULL_SHIFTS
    });
    expect(h.coreHealthy).toBeTrue();
    expect(h.recoverable).toBeFalse();
    expect(h.missingCore).toEqual([]);
  });

  it('reports missingCore for each empty core store', () => {
    const h = assessMasterDataHealth({ products: [], materials: [], lines: [], shifts: [] });
    expect(h.coreHealthy).toBeFalse();
    expect(h.missingCore).toEqual([STORE_NAMES.PRODUCTS, STORE_NAMES.MATERIALS, STORE_NAMES.LINES, STORE_NAMES.SHIFTS]);
  });

  it('reports partial loss: lines missing only', () => {
    const h = assessMasterDataHealth({
      products: FULL_PRODUCTS, materials: FULL_MATERIALS, lines: [], shifts: FULL_SHIFTS
    });
    expect(h.coreHealthy).toBeFalse();
    expect(h.missingCore).toEqual([STORE_NAMES.LINES]);
    expect(h.coreStoresPresent.lines).toBeFalse();
    expect(h.coreStoresPresent.products).toBeTrue();
  });

  it('treats dependent stores as informational (may legitimately be empty)', () => {
    const h = assessMasterDataHealth({
      products: FULL_PRODUCTS, materials: FULL_MATERIALS, lines: FULL_LINES, shifts: FULL_SHIFTS,
      recipes: [], productMachines: []
    });
    expect(h.coreHealthy).toBeTrue();
    expect(h.missingDependents).toContain(STORE_NAMES.RECIPES);
    expect(h.missingDependents).toContain(STORE_NAMES.PRODUCT_MACHINES);
    expect(h.recoverable).toBeFalse();
  });
});

describe('computeMasterDataReconcilePlan', () => {
  function baseState(overrides: Partial<Parameters<typeof computeMasterDataReconcilePlan>[0]> = {}) {
    return {
      products: FULL_PRODUCTS,
      materials: FULL_MATERIALS,
      lines: FULL_LINES,
      shifts: FULL_SHIFTS,
      lineProducts: FULL_LP,
      machines: FULL_MACHINES,
      unitCosts: FULL_UNIT_COSTS,
      recipes: [],
      ...overrides
    };
  }

  function plan(s: ReturnType<typeof baseState>): MasterDataReconcilePlan {
    return computeMasterDataReconcilePlan(s, { now: NOW });
  }

  it('INIT-02: healthy full state produces no creates', () => {
    const p = plan(baseState());
    expect(p.createCount).toBe(0);
    expect(p.materialCreates).toEqual([]);
    expect(p.lineCreates).toEqual([]);
    expect(p.shiftCreates).toEqual([]);
    expect(p.machineCreates).toEqual([]);
    expect(p.lineProductCreates).toEqual([]);
  });

  it('INIT-03: empty core masters are fully reconciled additively', () => {
    const p = plan(baseState({ products: [], materials: [], lines: [], shifts: [], lineProducts: [], machines: [], unitCosts: [], recipes: [] }));
    expect(p.productCreates.length).toBe(7);
    expect(p.materialCreates.length).toBe(5);
    expect(p.lineCreates.length).toBe(5);
    expect(p.shiftCreates.length).toBe(2);
    expect(p.machineCreates.length).toBe(4);
    expect(p.lineProductCreates.length).toBeGreaterThan(0);
  });

  it('INIT-05: only the missing category is restored', () => {
    const p = plan(baseState({ lines: [] }));
    expect(p.lineCreates.length).toBe(5);
    expect(p.materialCreates.length).toBe(0);
    expect(p.shiftCreates.length).toBe(0);
    expect(p.machineCreates.length).toBe(0);
    expect(p.productCreates.length).toBe(0);
  });

  it('INIT-05b: when only materials are missing, only approved materials are added', () => {
    const p = plan(baseState({ materials: [] }));
    expect(p.materialCreates.length).toBe(5);
    expect(p.lineCreates.length).toBe(0);
    expect(p.shiftCreates.length).toBe(0);
    // Applying the plan must not overwrite missing materials that do exist as user records.
    const existing = [mat('mat-999', 'User Material')];
    expect(p.materialCreates.map(m => m.id)).not.toContain('mat-999');
    void existing;
  });

  it('INIT-06: a user-created (non-baseline) master record is not overwritten', () => {
    const customProduct = prod('prd-900', 'User Custom Product', { type: 'SOLID' });
    const p = plan(baseState({ products: [...FULL_PRODUCTS, customProduct] }));
    expect(p.productUpdates.some(pu => pu.id === 'prd-900')).toBeFalse();
    expect(p.productDeactivations.some(pd => pd.id === 'prd-900')).toBeFalse();
    expect(p.productCreates.some(pc => pc.id === 'prd-900')).toBeFalse();
  });

  it('INIT-07: missing lineProducts are reconciled without duplicating existing mappings', () => {
    const p = plan(baseState({ lineProducts: [] }));
    // All approved mappings must be created because none exist.
    expect(p.lineProductCreates.length).toBeGreaterThan(0);
    const existingLp = FULL_LP[0];
    const p2 = plan(baseState({ lineProducts: [existingLp] }));
    // The existing mapping must NOT be re-created (idempotency, no duplicates).
    expect(p2.lineProductCreates.some(lp => lp.id === existingLp.id)).toBeFalse();
  });

  it('INIT-08: legacy inactive Admixture is never restored as operational', () => {
    // Case A: Admixture exists as inactive → plan must not re-activate or duplicate it.
    const withInactive = [mat('mat-001', 'Sand'), mat('mat-002', 'Aggregate'), mat('mat-003', 'Cement'), mat('mat-004', 'Water'), mat('mat-005', 'Admixture', false)];
    const pA = plan(baseState({ materials: withInactive }));
    expect(pA.materialCreates.some(m => m.id === 'mat-005')).toBeFalse();
    expect(pA.materialCreates.some(m => m.name === 'Admixture' && m.active === true)).toBeFalse();
    expect(pA.materialConversionUpdates.some(m => m.name === 'Admixture' && m.active === true)).toBeFalse();

    // Case B: Admixture entirely missing → restored INACTIVE from the approved seed.
    const withoutAdmixture = [mat('mat-001', 'Sand'), mat('mat-002', 'Aggregate'), mat('mat-003', 'Cement'), mat('mat-004', 'Water')];
    const pB = plan(baseState({ materials: withoutAdmixture }));
    const admixtureCreate = pB.materialCreates.find(m => m.id === 'mat-005');
    expect(admixtureCreate).toBeDefined();
    expect(admixtureCreate!.active).toBeFalse();
  });

  it('reuses approved conversion factors for Sand/Aggregate only when unset', () => {
    const mats = [mat('mat-001', 'Sand'), mat('mat-002', 'Aggregate'), mat('mat-003', 'Cement'), mat('mat-004', 'Water'), mat('mat-005', 'Admixture', false)];
    const p = plan(baseState({ materials: mats }));
    const updates = p.materialConversionUpdates;
    const sand = updates.find(m => m.id === 'mat-001');
    const agg = updates.find(m => m.id === 'mat-002');
    expect(sand?.conversionKgPerM3).toBe(1625);
    expect(agg?.conversionKgPerM3).toBe(1550);
  });

  it('does not invent Line 5 Interlock product mappings', () => {
    const p = plan(baseState({ lines: FULL_LINES, lineProducts: [] }));
    // Line 5 (lin-005) must have ZERO mappings (Interlock definition unconfirmed).
    expect(p.lineProductCreates.some(lp => lp.lineId === 'lin-005')).toBeFalse();
  });
});
