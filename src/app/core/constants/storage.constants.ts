// ============================================================
// TPMS — Storage Constants
// ============================================================

export const DB_NAME = 'TPMS_DB';
export const DB_VERSION = 4; // bumped from 3 → 4 to create productionSessions store

export const SEED_FLAG_KEY = 'tpms_db_seeded_v3';

export const STORE_NAMES = {
  USERS: 'users',
  PRODUCTS: 'products',
  MATERIALS: 'materials',
  LINES: 'lines',
  SHIFTS: 'shifts',
  MACHINES: 'machines',
  RECIPES: 'recipes',
  UNIT_COSTS: 'unitCosts',
  PRODUCTIONS: 'productions',
  PRODUCTION_SESSIONS: 'productionSessions',
  MATERIAL_RECORDS: 'materialRecords',
  QUALITY_TESTS: 'qualityTests',
  PRODUCT_MACHINES: 'productMachines',
} as const;

export type StoreName = typeof STORE_NAMES[keyof typeof STORE_NAMES];
