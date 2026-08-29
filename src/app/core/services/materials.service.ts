import { Injectable, inject } from '@angular/core';
import { Observable, of, from, throwError, forkJoin } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { ProductService } from './product.service';
import { LineService } from './line.service';
import { ShiftService } from './shift.service';
import { MaterialService } from './material.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { MaterialRecord, MaterialTransactionItem } from '../models/material-record.model';

@Injectable({
  providedIn: 'root'
})
export class MaterialsService {
  private storageService = inject(StorageService);
  private productService = inject(ProductService);
  private lineService    = inject(LineService);
  private shiftService   = inject(ShiftService);
  private materialService = inject(MaterialService);
  private storeName = STORE_NAMES.MATERIAL_RECORDS;

  getAll(): Observable<MaterialRecord[]> {
    return this.storageService.getAll<MaterialRecord>(this.storeName);
  }

  getById(id: string): Observable<MaterialRecord | undefined> {
    return this.storageService.getById<MaterialRecord>(this.storeName, id);
  }

  create(record: MaterialRecord): Observable<MaterialRecord> {
    return this.storageService.add<MaterialRecord>(this.storeName, record);
  }

  update(record: MaterialRecord): Observable<MaterialRecord> {
    return this.storageService.update<MaterialRecord>(this.storeName, record);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }

  /**
   * Creates a MaterialRecord with submission-level idempotency.
   *
   * Idempotency identifies the SAVE ATTEMPT, not the record content:
   * the caller generates one unique id when a NEW submission begins, reuses
   * it across uncertain/failed saves, and clears it only after a confirmed
   * successful save or an explicit reset. Two legitimate records with
   * identical business content MUST use different ids and both persist.
   *
   * New records are validated before persist (corrected business model):
   *   - Required: id, date, lineId (transaction grain = Line/day), mixCount > 0,
   *     at least one material item.
   *   - shiftId / productId / operator are OPTIONAL metadata. Product is not
   *     required to compute Line/day material usage.
   *   - Each material item: a non-empty materialName and perMixActual >= 0.
   *     Daily totals are MixCount × per-mix — never derived from presses.
   *   - Master references checked only when provided: Line always; Shift,
   *     Product, and per-item MaterialId (when non-empty).
   *
   * Daily totals are NOT validated for equality against the stored items —
   * the caller computes them (perMix × mixCount) and the service trusts the
   * stored perMixActual/mixCount pair as authoritative.
   *
   * No Production linkage is required or implied.
   */
  createIdempotent(record: MaterialRecord): Observable<MaterialRecord> {
    if (!record.id) {
      return throwError(() => new Error('Submission id is required'));
    }

    // Idempotent retry check FIRST — same logical submission returns as-is.
    return this.getById(record.id).pipe(
      switchMap(existing => {
        if (existing) {
          return of(existing);
        }

        const requiredError = this.validateRequiredFields(record);
        if (requiredError) {
          return throwError(() => requiredError);
        }

        return this.validateMasterReferences(record).pipe(
          switchMap(() => this.storageService.add<MaterialRecord>(this.storeName, record)),
          catchError(err => {
            if (err?.message?.includes('Key already exists')) {
              return this.getById(record.id).pipe(
                map(existing => existing!)
              );
            }
            return from(Promise.reject(err));
          })
        );
      }),
      catchError(err => {
        if (err?.message?.includes('Key already exists')) {
          return this.getById(record.id).pipe(
            map(existing => existing!)
          );
        }
        return from(Promise.reject(err));
      })
    );
  }

  /**
   * Calculates the daily actual total for a material.
   * Formula: Daily Total = Actual Per Mix × Mix Count
   * The authoritative materials rule — never derived from Presses,
   * PiecesPerPress, or ProducedQuantity.
   */
  calculateDailyTotal(perMixActual: number, mixCount: number): number {
    return perMixActual * mixCount;
  }

  /**
   * Calculates the theoretical (standard) daily quantity for a material.
   * Formula: Theoretical = Standard Per Mix × Mix Count (reference only)
   */
  calculateTheoretical(perMixStandard: number, mixCount: number): number {
    return perMixStandard * mixCount;
  }

  /**
   * Calculates the variance between actual and theoretical quantities.
   * Formula: Variance = Actual - Theoretical
   */
  calculateVariance(actual: number, theoretical: number): number {
    return actual - theoretical;
  }

  /**
   * Calculates the total cost for all materials used.
   */
  calculateTotalCost(materialCosts: number[]): number {
    return materialCosts.reduce((sum, cost) => sum + (cost || 0), 0);
  }

  /**
   * Calculates the cost for a single material line item.
   * Formula: Cost = Actual Quantity × Unit Cost
   */
  calculateMaterialCost(actual: number, unitCost: number): number {
    return actual * unitCost;
  }

  private validateRequiredFields(record: MaterialRecord): Error | null {
    if (!record.date) {
      return new Error('Date is required');
    }
    if (!record.lineId) {
      return new Error('Line is required');
    }
    if (record.mixCount == null || !(record.mixCount > 0)) {
      return new Error('Mix count must be greater than zero');
    }
    if (!record.materials || record.materials.length === 0) {
      return new Error('At least one material item is required');
    }

    for (let i = 0; i < record.materials.length; i++) {
      const item = record.materials[i];
      if (!item.materialName || !item.materialName.trim()) {
        return new Error(`Material name is required on item ${i + 1}`);
      }
      if (item.perMixActual == null) {
        return new Error(`Actual per mix is required for ${item.materialName || item.materialId}`);
      }
      if (item.perMixActual < 0) {
        return new Error(`Actual per mix cannot be negative for ${item.materialName || item.materialId}`);
      }
    }
    return null;
  }

  private validateMasterReferences(record: MaterialRecord): Observable<void> {
    const checks: Observable<unknown>[] = [
      this.lineService.getById(record.lineId).pipe(map(l => {
        if (!l) throw new Error(`Line not found: ${record.lineId}`);
      }))
    ];

    if (record.shiftId) {
      checks.push(this.shiftService.getById(record.shiftId).pipe(map(s => {
        if (!s) throw new Error(`Shift not found: ${record.shiftId}`);
      })));
    }

    if (record.productId) {
      checks.push(this.productService.getById(record.productId).pipe(map(p => {
        if (!p) throw new Error(`Product not found: ${record.productId}`);
      })));
    }

    record.materials.forEach(item => {
      if (item.materialId) {
        checks.push(this.materialService.getById(item.materialId).pipe(map(m => {
          if (!m) throw new Error(`Material not found: ${item.materialId}`);
        })));
      }
    });

    return forkJoin(checks).pipe(map(() => void 0));
  }
}