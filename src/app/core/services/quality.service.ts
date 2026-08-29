import { Injectable, inject } from '@angular/core';
import { Observable, of, from, throwError, forkJoin } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { ProductService } from './product.service';
import { LineService } from './line.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { QualityTest } from '../models/quality-test.model';
import { QualityCalculationUtil } from '../utils/quality-calculation.util';
import { MasterDataUtil } from '../utils/master-data.util';

@Injectable({
  providedIn: 'root'
})
export class QualityService {
  private storageService = inject(StorageService);
  private productService = inject(ProductService);
  private lineService = inject(LineService);
  private storeName = STORE_NAMES.QUALITY_TESTS;

  getAll(): Observable<QualityTest[]> {
    return this.storageService.getAll<QualityTest>(this.storeName);
  }

  getById(id: string): Observable<QualityTest | undefined> {
    return this.storageService.getById<QualityTest>(this.storeName, id);
  }

  create(record: QualityTest): Observable<QualityTest> {
    return this.storageService.add<QualityTest>(this.storeName, record);
  }

  update(record: QualityTest): Observable<QualityTest> {
    return this.storageService.update<QualityTest>(this.storeName, record);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }

  /**
   * Creates a QualityTest with submission-level idempotency (confirmed rule).
   *
   * Idempotency identifies the SAVE ATTEMPT — the record's `submissionId` —
   * never a business-content key. An exact retry (same id) returns the
   * already-saved record without duplicating it; two legitimate records with
   * identical content but different submission ids both persist.
   *
   * Validation (confirmed Quality three-sample rule):
   *   - Required: id, Test Date, Line, Product, exactly 3 samples.
   *   - Each sample (independent measurement): Actual Height > 0, Actual
   *     Weight > 0, Load > 0, and a computed Compression + PASS/FAIL result.
   *   - Product Area and Compression Standard are snapshotted at save time
   *     from the Product Master and MUST be configured (> 0) for automatic
   *     Compression PASS/FAIL. A config-incomplete test is REJECTED — no
   *     PASS/FAIL/result is ever invented.
   *   - Standard Height / Standard Weight snapshots are optional (informative
   *     only — no Height/Weight tolerance exists yet, so no PASS/FAIL for
   *     those is produced).
   *   - Master references checked: Line and Product always.
   *   - Production Record Id / Production Date are OPTIONAL traceability.
   */
  createIdempotent(record: QualityTest): Observable<QualityTest> {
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
          switchMap(() => this.storageService.add<QualityTest>(this.storeName, record)),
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

  private validateRequiredFields(record: QualityTest): Error | null {
    if (!record.testDate) {
      return new Error('Test Date is required');
    }
    if (!record.lineId) {
      return new Error('Line is required');
    }
    if (!record.productId) {
      return new Error('Product is required');
    }
    if (!record.samples || record.samples.length !== 3) {
      return new Error('Exactly 3 samples are required');
    }
    for (let i = 0; i < record.samples.length; i++) {
      const sample = record.samples[i];
      const label = `Sample ${sample.sampleNumber || i + 1}`;
      if (!Number.isFinite(sample.actualHeight) || !(sample.actualHeight > 0)) {
        return new Error(`${label} Actual Height must be greater than zero`);
      }
      if (!Number.isFinite(sample.actualWeight) || !(sample.actualWeight > 0)) {
        return new Error(`${label} Actual Weight must be greater than zero`);
      }
      if (!Number.isFinite(sample.load) || !(sample.load > 0)) {
        return new Error(`${label} Load must be greater than zero`);
      }
      if (!Number.isFinite(sample.compression) || sample.compressionResult !== 'PASS' && sample.compressionResult !== 'FAIL') {
        return new Error(`${label} Compression result could not be calculated`);
      }
    }
    if (!MasterDataUtil.isConfiguredPositive(record.productAreaSnapshot)) {
      return new Error('Product Area is not configured for this product — Compression cannot be calculated');
    }
    if (!MasterDataUtil.isConfiguredPositive(record.compressionStandardSnapshot)) {
      return new Error('Compression Standard is not configured for this product');
    }
    return null;
  }

  private validateMasterReferences(record: QualityTest): Observable<void> {
    const lineId = record.lineId as string;
    const productId = record.productId as string;
    const checks: Observable<unknown>[] = [
      this.lineService.getById(lineId).pipe(map(l => {
        if (!l) throw new Error(`Line not found: ${lineId}`);
      })),
      this.productService.getById(productId).pipe(map(p => {
        if (!p) throw new Error(`Product not found: ${productId}`);
      }))
    ];

    return forkJoin(checks).pipe(map(() => void 0));
  }

  /**
   * Calculates Compression = Load ÷ ProductArea snapshot.
   * Delegates to the authoritative domain utility so the formula lives in one place.
   */
  calculateCompression(load: number, productArea: number | undefined | null): number | undefined {
    return QualityCalculationUtil.calculateCompression(load, productArea);
  }
}