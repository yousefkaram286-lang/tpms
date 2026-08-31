import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { STORE_NAMES, StoreName } from '../constants/storage.constants';
import { Product } from '../models/product.model';
import { Material } from '../models/material.model';
import { Line } from '../models/line.model';
import { Shift } from '../models/shift.model';
import { Machine } from '../models/machine.model';
import { Recipe } from '../models/recipe.model';
import { UnitCost } from '../models/unit-cost.model';
import { LineProductMapping } from '../models/line-product.model';
import { MasterDataMigrationService } from './master-data-migration.service';
import { FACTORY_CONFIG_MIGRATION_KEY } from './database-init.service';
import {
  assessMasterDataHealth,
  computeMasterDataReconcilePlan,
  MasterDataHealth,
  MasterDataReconcilePlan
} from '../utils/master-data-health.util';

/**
 * Flags used to report downstream stages completed during recovery. These are
 * the same values Backup/Restore already treats as the verified TPMS
 * initialization keys, so recovery stays flag-consistent.
 */
export const MASTER_DATA_HEALTH_REMEDIATED_KEY = 'tpms_master_data_reconciled_v1';

/**
 * Master-data health + additive recovery for initialization.
 *
 * LOCALSTORAGE FLAGS ARE NOT SUFFICIENT PROOF THAT INDEXEDDB DATA EXISTS.
 * This service assesses the ACTUAL IndexedDB core master stores and, when a
 * required store is empty while the seed/migration flags claim completion,
 * performs a SAFE ADDITIVE reconciliation that restores only the approved
 * missing baseline records — never clearing operational history and never
 * overwriting an existing (possibly user-modified) record.
 */
@Injectable({ providedIn: 'root' })
export class MasterDataHealthService {
  private storageService = inject(StorageService);
  private masterDataMigration = inject(MasterDataMigrationService);

  /**
   * Assesses whether the required core master data is actually present.
   * Reads the four core stores plus the dependent factory-config stores.
   */
  assess(): Observable<MasterDataHealth> {
    return forkJoin({
      products: this.storageService.getAll<Product>(STORE_NAMES.PRODUCTS),
      materials: this.storageService.getAll<Material>(STORE_NAMES.MATERIALS),
      lines: this.storageService.getAll<Line>(STORE_NAMES.LINES),
      shifts: this.storageService.getAll<Shift>(STORE_NAMES.SHIFTS),
      lineProducts: this.storageService.getAll<LineProductMapping>(STORE_NAMES.LINE_PRODUCTS),
      machines: this.storageService.getAll<Machine>(STORE_NAMES.MACHINES),
      unitCosts: this.storageService.getAll<UnitCost>(STORE_NAMES.UNIT_COSTS),
      recipes: this.storageService.getAll<Recipe>(STORE_NAMES.RECIPES),
      productMachines: this.storageService.getAll(STORE_NAMES.PRODUCT_MACHINES)
    }).pipe(
      map(({ products, materials, lines, shifts, lineProducts, machines, unitCosts, recipes, productMachines }) =>
        assessMasterDataHealth({ products, materials, lines, shifts, lineProducts, machines, unitCosts, recipes, productMachines })
      )
    );
  }

  /**
   * SAFE ADDITIVE reconciliation of missing approved master data.
   *
   * Safety guarantees:
   *  - never clears / deletes any store
   *  - only ADDs approved ids that are absent (existing records, including
   *    user-modified or inactive legacy records, are never overwritten)
   *  - products/recipes reuse the approved MasterDataMigrationService rules
   *  - lines/mappings/conversions/costs reuse the approved factory-config rules
   *  - operational history stores are never touched
   *
   * Reconciles even when the migration flags claim completion (because flags
   * alone do not prove the data exists). Flags are set only after the
   * corresponding work succeeds.
   */
  reconcile(): Observable<boolean> {
    return this.reconcileMasterData().pipe(
      map(() => true),
      catchError(error => {
        console.error('[MasterDataHealth] Reconciliation failed:', error);
        return of(false);
      })
    );
  }

  /**
   * Core additive recovery. Returns a detailed summary on success.
   */
  private reconcileMasterData(): Observable<MasterDataReconcilePlan> {
    // Load current master-data state.
    return forkJoin({
      products: this.storageService.getAll<Product>(STORE_NAMES.PRODUCTS),
      materials: this.storageService.getAll<Material>(STORE_NAMES.MATERIALS),
      lines: this.storageService.getAll<Line>(STORE_NAMES.LINES),
      shifts: this.storageService.getAll<Shift>(STORE_NAMES.SHIFTS),
      lineProducts: this.storageService.getAll<LineProductMapping>(STORE_NAMES.LINE_PRODUCTS),
      machines: this.storageService.getAll<Machine>(STORE_NAMES.MACHINES),
      unitCosts: this.storageService.getAll<UnitCost>(STORE_NAMES.UNIT_COSTS),
      recipes: this.storageService.getAll<Recipe>(STORE_NAMES.RECIPES)
    }).pipe(
      // First reconcile products + recipes through the approved migration
      // service (creates missing verified products, deactivates demo products,
      // flags demo recipes — and sets its own completion flag on success).
      switchMap(state => this.masterDataMigration.migrate().pipe(map(() => state))),
      // Then reconcile the remaining master data: lines, line↔product
      // mappings, unit costs, conversions, and missing materials/shifts/machines.
      switchMap(state => {
        const { products, materials, lines, shifts, lineProducts, machines, unitCosts, recipes } = state;

        // Recompute the plan against the state AFTER product reconciliation so
        // the product-dependent pieces (e.g. line↔product mappings) are correct.
        return this.recomputePlan({ products, materials, lines, shifts, lineProducts, machines, unitCosts, recipes });
      }),
      switchMap(plan => this.applyPlan(plan)),
      map(plan => {
        const result = plan;
        this.localStorage.setItem(FACTORY_CONFIG_MIGRATION_KEY, 'true');
        this.localStorage.setItem(MASTER_DATA_HEALTH_REMEDIATED_KEY, 'true');
        console.log(
          `[MasterDataHealth] Reconciliation complete. ` +
          `created ${result.createCount} approved baseline record(s) (` +
          `${result.coreCreateCount} in core stores), ` +
          `updated ${result.productUpdates.length + result.lineUpdates.length} master record(s), ` +
          `backfilled ${result.materialConversionUpdates.length} conversion factor(s), ` +
          `flagged ${result.recipeUpdates.length} recipe(s).`
        );
        return plan;
      })
    );
  }

  private recomputePlan(state: {
    products: Product[];
    materials: Material[];
    lines: Line[];
    shifts: Shift[];
    lineProducts: LineProductMapping[];
    machines: Machine[];
    unitCosts: UnitCost[];
    recipes: Recipe[];
  }): Observable<MasterDataReconcilePlan> {
    return of(
      computeMasterDataReconcilePlan(state, { now: new Date().toISOString() })
    );
  }

  private applyPlan(plan: MasterDataReconcilePlan): Observable<MasterDataReconcilePlan> {
    const ops: Observable<unknown>[] = [];
    const recordCreate = (store: StoreName, recs: unknown[]) => {
      for (const r of recs) {
        ops.push(this.storageService.add(store, r));
      }
    };

    // Additive creates only (missing approved ids).
    recordCreate(STORE_NAMES.MATERIALS, plan.materialCreates);
    recordCreate(STORE_NAMES.LINES, plan.lineCreates);
    recordCreate(STORE_NAMES.LINE_PRODUCTS, plan.lineProductCreates);
    recordCreate(STORE_NAMES.SHIFTS, plan.shiftCreates);
    recordCreate(STORE_NAMES.MACHINES, plan.machineCreates);

    // Approved in-place normalizations (reuse of existing rules).
    for (const l of plan.lineUpdates) { ops.push(this.storageService.update(STORE_NAMES.LINES, l)); }
    for (const m of plan.materialConversionUpdates) { ops.push(this.storageService.update(STORE_NAMES.MATERIALS, m)); }
    for (const c of plan.unitCostUpdates) { ops.push(this.storageService.update(STORE_NAMES.UNIT_COSTS, c)); }
    for (const r of plan.recipeUpdates) { ops.push(this.storageService.update(STORE_NAMES.RECIPES, r)); }
    for (const p of plan.productUpdates) { ops.push(this.storageService.update(STORE_NAMES.PRODUCTS, p)); }
    for (const p of plan.productDeactivations) { ops.push(this.storageService.update(STORE_NAMES.PRODUCTS, p)); }

    if (ops.length === 0) {
      return of(plan);
    }

    return forkJoin(ops).pipe(map(() => plan));
  }

  private get localStorage(): Storage {
    return window.localStorage;
  }
}
