import { Product } from '../models/product.model';
import { Material } from '../models/material.model';
import { Line } from '../models/line.model';
import { Shift } from '../models/shift.model';
import { Machine } from '../models/machine.model';
import { UnitCost } from '../models/unit-cost.model';
import { Recipe } from '../models/recipe.model';
import { LineProductMapping } from '../models/line-product.model';
import { STORE_NAMES, StoreName } from '../constants/storage.constants';
import {
  SEED_MATERIALS,
  SEED_SHIFTS,
  SEED_MACHINES,
  SEED_LINES,
  SEED_LINE_PRODUCTS,
  SEED_UNIT_COSTS
} from '../constants/seed-data';
import {
  computeMasterDataMigration,
  MasterDataMigrationPlan
} from './master-data-migration.util';
import {
  computeFactoryConfigMigration,
  FactoryConfigMigrationPlan
} from './factory-config-migration.util';

// ============================================================================
// Master-data health + additive reconciliation — PURE planning logic.
// ----------------------------------------------------------------------------
// LOCALSTORAGE FLAGS ARE NOT SUFFICIENT PROOF THAT INDEXEDDB DATA EXISTS.
// Startup must reconcile the seed/migration flags against the ACTUAL
// IndexedDB master-data state.
//
// CORE master stores (required for Settings + Production dropdowns):
//   products, materials, lines, shifts
// DEPENDENT factory-config stores (some may legitimately be empty):
//   lineProducts, machines, unitCosts, productMachines, recipes
//
// Recovery is ADDITIVE and IDEMPOTENT:
//   - never deletes / clears stores
//   - never overwrites an existing user-modified record (only ADDs missing ids)
//   - never wipes operational history (productions, sessions, releases,
//     material records, quality tests)
//   - reuses the approved baseline already encoded in seed-data and the
//     existing master-data / factory-config reconciliation utilities.
// ============================================================================

export interface MasterDataHealth {
  /** Presence of each core store (non-empty = present). */
  coreStoresPresent: { products: boolean; materials: boolean; lines: boolean; shifts: boolean };
  /** true when all four core stores are non-empty. */
  coreHealthy: boolean;
  /** Core stores that are empty / missing. */
  missingCore: StoreName[];
  /** Dependent factory-config stores that are empty (informational; some are legitimately empty). */
  missingDependents: StoreName[];
  /** true when reconnectable additive reconciliation is needed (any core store empty). */
  recoverable: boolean;
}

export interface MasterDataHealthInput {
  products: unknown[];
  materials: unknown[];
  lines: unknown[];
  shifts: unknown[];
  lineProducts?: unknown[];
  machines?: unknown[];
  unitCosts?: unknown[];
  recipes?: unknown[];
  productMachines?: unknown[];
}

const CORE_STORES: { key: keyof MasterDataHealth['coreStoresPresent']; store: StoreName }[] = [
  { key: 'products', store: STORE_NAMES.PRODUCTS },
  { key: 'materials', store: STORE_NAMES.MATERIALS },
  { key: 'lines', store: STORE_NAMES.LINES },
  { key: 'shifts', store: STORE_NAMES.SHIFTS }
];

/**
 * Assesses whether the required core master data is actually present in
 * IndexedDB. Pure decision — never touches storage / localStorage directly.
 */
export function assessMasterDataHealth(input: MasterDataHealthInput): MasterDataHealth {
  const coreStoresPresent = {
    products: (input.products?.length ?? 0) > 0,
    materials: (input.materials?.length ?? 0) > 0,
    lines: (input.lines?.length ?? 0) > 0,
    shifts: (input.shifts?.length ?? 0) > 0
  };

  const missingCore: StoreName[] = CORE_STORES
    .filter(c => !coreStoresPresent[c.key])
    .map(c => c.store);

  const coreHealthy = missingCore.length === 0;

  const missingDependents: StoreName[] = [
    { store: STORE_NAMES.LINE_PRODUCTS, data: input.lineProducts },
    { store: STORE_NAMES.MACHINES, data: input.machines },
    { store: STORE_NAMES.UNIT_COSTS, data: input.unitCosts },
    { store: STORE_NAMES.PRODUCT_MACHINES, data: input.productMachines },
    { store: STORE_NAMES.RECIPES, data: input.recipes }
  ]
    .filter(d => (d.data?.length ?? 0) === 0)
    .map(d => d.store);

  return {
    coreStoresPresent,
    coreHealthy,
    missingCore,
    missingDependents,
    recoverable: !coreHealthy
  };
}

// ============================================================================
// Reconciliation plan
// ============================================================================

export interface MasterDataReconcilePlan {
  /** Verified products to create (missing only). */
  productCreates: Product[];
  /** Verified products to normalize/deactivate in place (approved rules). */
  productUpdates: Product[];
  productDeactivations: Product[];
  /** Missing approved materials to add (never overwrite existing). */
  materialCreates: Material[];
  /** Missing approved lines to add. */
  lineCreates: Line[];
  /** Existing lines to rename in place (approved rule). */
  lineUpdates: Line[];
  /** Missing approved Line↔Product mappings to add. */
  lineProductCreates: LineProductMapping[];
  /** Missing approved shifts to add. */
  shiftCreates: Shift[];
  /** Missing approved machines to add. */
  machineCreates: Machine[];
  /** Unit costs to mark demo (approved rule). */
  unitCostUpdates: UnitCost[];
  /** Material conversion-factor backfills for Sand/Aggregate (approved rule). */
  materialConversionUpdates: Material[];
  /** Recipe demo flag updates (approved rule). */
  recipeUpdates: Recipe[];
  /** Total number of additive create operations in this plan. */
  createCount: number;
  /** Number of additive creates in missing core stores. */
  coreCreateCount: number;
}

export interface MasterDataReconcileOptions {
  now?: string;
}

/**
 * Computes the additive, idempotent reconciliation plan for recovering missing
 * approved master data. Pure function — never touches storage.
 *
 * Reuses:
 *   - computeMasterDataMigration for products (approved normalize/create rules)
 *   - computeFactoryConfigMigration for lines / mappings / conversions / costs
 *   - SEED_* constants for approved materials, shifts, machines
 *
 * Materials / shifts / machines are only ever CREATED when their approved id is
 * absent — an existing record (including user-modified or inactive legacy
 * records) is never overwritten or re-activated by this plan.
 */
export function computeMasterDataReconcilePlan(
  input: {
    products: Product[];
    materials: Material[];
    lines: Line[];
    shifts: Shift[];
    lineProducts: LineProductMapping[];
    machines: Machine[];
    unitCosts: UnitCost[];
    recipes: Recipe[];
  },
  options?: MasterDataReconcileOptions
): MasterDataReconcilePlan {
  const now = options?.now ?? new Date().toISOString();

  // ── Products: reuse approved master-data planning ────────────────────────
  const masterDataPlan: MasterDataMigrationPlan = computeMasterDataMigration(
    input.products,
    input.materials,
    input.recipes,
    { now }
  );

  // ── Lines / mappings / conversions / costs: reuse factory-config planning ─
  const factoryPlan: FactoryConfigMigrationPlan = computeFactoryConfigMigration(
    input.lines,
    input.materials,
    input.lineProducts,
    input.unitCosts,
    { now }
  );

  // ── Materials: add approved ids that are missing ─────────────────────────
  const existingMaterialIds = new Set(input.materials.map(m => m.id));
  const materialCreates = SEED_MATERIALS
    .filter(m => !existingMaterialIds.has(m.id))
    .map(m => ({ ...m, createdAt: m.createdAt ?? now }));

  // ── Shifts: add approved ids that are missing ────────────────────────────
  const existingShiftIds = new Set(input.shifts.map(s => s.id));
  const shiftCreates = SEED_SHIFTS
    .filter(s => !existingShiftIds.has(s.id))
    .map(s => ({ ...s, createdAt: s.createdAt ?? now }));

  // ── Machines: add approved ids that are missing ──────────────────────────
  const existingMachineIds = new Set(input.machines.map(m => m.id));
  const machineCreates = SEED_MACHINES
    .filter(m => !existingMachineIds.has(m.id))
    .map(m => ({ ...m, createdAt: m.createdAt ?? now }));

  // Note: mat-005 (Admixture) is part of SEED_MATERIALS with active:false.
  // If it is missing, it is restored INACTIVE (never re-activated). If it
  // exists as inactive it is left untouched. See INIT-08.

  const createCount =
    materialCreates.length + shiftCreates.length + machineCreates.length +
    factoryPlan.lineCreates.length + factoryPlan.lineProductCreates.length +
    masterDataPlan.productCreates.length;

  const coreCreateCount =
    materialCreates.length + shiftCreates.length + factoryPlan.lineCreates.length +
    masterDataPlan.productCreates.length;

  return {
    productCreates: masterDataPlan.productCreates,
    productUpdates: masterDataPlan.productUpdates,
    productDeactivations: masterDataPlan.productDeactivations,
    materialCreates,
    lineCreates: factoryPlan.lineCreates,
    lineUpdates: factoryPlan.lineUpdates,
    lineProductCreates: factoryPlan.lineProductCreates,
    shiftCreates,
    machineCreates,
    unitCostUpdates: factoryPlan.unitCostUpdates,
    materialConversionUpdates: factoryPlan.materialUpdates,
    recipeUpdates: masterDataPlan.recipeUpdates,
    createCount,
    coreCreateCount
  };
}
