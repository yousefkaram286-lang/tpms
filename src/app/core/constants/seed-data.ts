import { User } from '../models/user.model';
import { Product } from '../models/product.model';
import { Line } from '../models/line.model';
import { Shift } from '../models/shift.model';
import { Machine } from '../models/machine.model';
import { Recipe } from '../models/recipe.model';
import { UnitCost } from '../models/unit-cost.model';
import { Material } from '../models/material.model';
import { ProductMachineConfig } from '../models/product-machine.model';

const now = new Date().toISOString();

export const SEED_USERS: User[] = [
  { id: 'usr-001', username: 'admin', password: 'admin123', role: 'Admin', displayName: 'Admin User', active: true, email: 'admin@tpms.factory', department: 'Management' },
  { id: 'usr-002', username: 'user', password: 'user123', role: 'User', displayName: 'Factory User', active: true, email: 'user@tpms.factory', department: 'Production' }
];

export const SEED_PRODUCTS: Product[] = [
  { id: 'prd-001', name: 'Block 20', piecesPerPress: 5, standardStrength: 15, active: true, createdAt: now },
  { id: 'prd-002', name: 'Block 15', piecesPerPress: 6, standardStrength: 12, active: true, createdAt: now },
  { id: 'prd-003', name: 'Interlock', piecesPerPress: 12, standardStrength: 35, active: true, createdAt: now }
];

export const SEED_MATERIALS: Material[] = [
  { id: 'mat-001', name: 'Sand', unit: 'kg', active: true, createdAt: now },
  { id: 'mat-002', name: 'Aggregate', unit: 'kg', active: true, createdAt: now },
  { id: 'mat-003', name: 'Cement', unit: 'kg', active: true, createdAt: now },
  { id: 'mat-004', name: 'Water', unit: 'L', active: true, createdAt: now },
  { id: 'mat-005', name: 'Admixture', unit: 'L', active: true, createdAt: now }
];

export const SEED_LINES: Line[] = [
  { id: 'lin-001', name: 'Line 1 - Heavy', active: true, createdAt: now },
  { id: 'lin-002', name: 'Line 2 - Standard', active: true, createdAt: now },
  { id: 'lin-003', name: 'Line 3 - Specialty', active: true, createdAt: now }
];

export const SEED_SHIFTS: Shift[] = [
  { id: 'shf-001', name: 'Morning',  startTime: '06:00', endTime: '14:00', active: true, createdAt: now },
  { id: 'shf-002', name: 'Overtime', startTime: '14:00', endTime: '18:00', active: true, createdAt: now }
];

export const SEED_MACHINES: Machine[] = [
  { id: 'mac-001', name: 'Press Alpha', lineId: 'lin-001', active: true, createdAt: now },
  { id: 'mac-002', name: 'Press Beta', lineId: 'lin-001', active: true, createdAt: now },
  { id: 'mac-003', name: 'Press Gamma', lineId: 'lin-002', active: true, createdAt: now },
  { id: 'mac-004', name: 'Press Delta', lineId: 'lin-003', active: true, createdAt: now }
];

export const SEED_RECIPES: Recipe[] = [
  { 
    id: 'rec-001', 
    productId: 'prd-001', 
    items: [
      { materialId: 'mat-001', quantity: 1200 },
      { materialId: 'mat-002', quantity: 800 },
      { materialId: 'mat-003', quantity: 300 },
      { materialId: 'mat-004', quantity: 150 },
      { materialId: 'mat-005', quantity: 5 }
    ],
    createdAt: now 
  },
  { 
    id: 'rec-002', 
    productId: 'prd-002', 
    items: [
      { materialId: 'mat-001', quantity: 1000 },
      { materialId: 'mat-002', quantity: 700 },
      { materialId: 'mat-003', quantity: 250 },
      { materialId: 'mat-004', quantity: 120 },
      { materialId: 'mat-005', quantity: 4 }
    ],
    createdAt: now 
  },
  { 
    id: 'rec-003', 
    productId: 'prd-003', 
    items: [
      { materialId: 'mat-001', quantity: 1400 },
      { materialId: 'mat-002', quantity: 1000 },
      { materialId: 'mat-003', quantity: 400 },
      { materialId: 'mat-004', quantity: 180 },
      { materialId: 'mat-005', quantity: 8 }
    ],
    createdAt: now 
  }
];

export const SEED_UNIT_COSTS: UnitCost[] = [
  { id: 'cst-001', materialId: 'mat-001', unitCost: 15, unit: 'ton', createdAt: now },
  { id: 'cst-002', materialId: 'mat-002', unitCost: 20, unit: 'ton', createdAt: now },
  { id: 'cst-003', materialId: 'mat-003', unitCost: 80, unit: 'ton', createdAt: now },
  { id: 'cst-004', materialId: 'mat-004', unitCost: 2, unit: 'm3', createdAt: now },
  { id: 'cst-005', materialId: 'mat-005', unitCost: 5, unit: 'L', createdAt: now }
];

export const SEED_PRODUCT_MACHINES: ProductMachineConfig[] = [
  { id: 'pmc-001', productId: 'prd-001', machineId: 'mac-001', piecesPerPress: 5, createdAt: now },
  { id: 'pmc-002', productId: 'prd-001', machineId: 'mac-002', piecesPerPress: 5, createdAt: now },
  { id: 'pmc-003', productId: 'prd-002', machineId: 'mac-001', piecesPerPress: 6, createdAt: now },
  { id: 'pmc-004', productId: 'prd-002', machineId: 'mac-002', piecesPerPress: 6, createdAt: now },
  { id: 'pmc-005', productId: 'prd-003', machineId: 'mac-003', piecesPerPress: 12, createdAt: now },
  { id: 'pmc-006', productId: 'prd-003', machineId: 'mac-004', piecesPerPress: 12, createdAt: now }
];
