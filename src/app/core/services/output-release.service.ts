import { Injectable, inject } from '@angular/core';
import { Observable, of, from, throwError, forkJoin } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { ProductService } from './product.service';
import { LineService } from './line.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { OutputRelease } from '../models/output-release.model';

/**
 * Input for a MANUAL_ENTRY output release.
 *
 * NEW manual entries MUST carry:
 *   - transactionId : the unique identity of THIS logical submission/save-attempt.
 *                     It identifies the save attempt, NOT the business content.
 *   - lineId        : required for MANUAL_ENTRY (master-validated).
 *   - productId     : required for MANUAL_ENTRY (master-validated).
 *
 * It is intentionally NOT derived from business content: two legitimate
 * transactions may share identical date/line/product/quantity/notes yet be
 * separate real-world releases. Only the submissionId must differ.
 */
export interface OutputReleaseInput {
  releaseDate: string;
  lineId: string;
  productId: string;
  releasedQuantity: number;
  notes?: string;
  /** Required. Identifies the save attempt. Generated once per NEW submission. */
  transactionId: string;
}

@Injectable({
  providedIn: 'root'
})
export class OutputReleaseService {
  private storageService = inject(StorageService);
  private productService = inject(ProductService);
  private lineService    = inject(LineService);
  private storeName = STORE_NAMES.OUTPUT_RELEASES;

  getAll(): Observable<OutputRelease[]> {
    return this.storageService.getAll<OutputRelease>(this.storeName);
  }

  getById(id: string): Observable<OutputRelease | undefined> {
    return this.storageService.getById<OutputRelease>(this.storeName, id);
  }

  create(record: OutputRelease): Observable<OutputRelease> {
    return this.storageService.add<OutputRelease>(this.storeName, record);
  }

  update(record: OutputRelease): Observable<OutputRelease> {
    return this.storageService.update<OutputRelease>(this.storeName, record);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }

  /**
   * Creates a MANUAL_ENTRY OutputRelease with submission-level idempotency.
   *
   * Idempotency identifies the SAVE ATTEMPT, not the output business content:
   *   - The caller generates one unique transactionId when a NEW submission
   *     begins, caches it across uncertain/failed saves, and clears it only
   *     after a confirmed successful save or an explicit reset.
   *   - Retrying with the SAME transactionId (e.g. double-click, network
   *     retry) returns the already-persisted record without duplicating it.
   *   - A NEW legitimate submission — even with byte-identical business
   *     fields — uses a DIFFERENT transactionId and saves a new record.
   *
   * Deterministic record id: output_sub_<transactionId>.
   *
   * New MANUAL_ENTRY records require a valid Line and Product reference in
   * master data (existing records only — active/passive selection is a UI
   * concern). No Production linkage is required or implied.
   */
  createIdempotent(input: OutputReleaseInput): Observable<OutputRelease> {
    if (!input.transactionId) {
      return throwError(() => new Error('Submission id is required'));
    }

    const deterministicId = `output_sub_${input.transactionId}`;

    // Check the save-attempt identity FIRST: an existing record for this
    // submission is an idempotent retry, returned as-is.
    return this.getById(deterministicId).pipe(
      switchMap(existing => {
        if (existing) {
          // Same logical submission already persisted → idempotent success
          return of(existing);
        }

        // Fresh submission → validate business fields + master references,
        // then persist.
        const requiredError = this.validateRequiredFields(input);
        if (requiredError) {
          return throwError(() => requiredError);
        }

        return forkJoin({
          line: this.lineService.getById(input.lineId),
          product: this.productService.getById(input.productId)
        }).pipe(
          switchMap(({ line, product }) => {
            if (!product) {
              return throwError(() => new Error(`Product not found: ${input.productId}`));
            }
            if (!line) {
              return throwError(() => new Error(`Line not found: ${input.lineId}`));
            }

            const record: OutputRelease = {
              id: deterministicId,
              releaseDate: input.releaseDate,
              lineId: input.lineId,
              productId: input.productId,
              releasedQuantity: input.releasedQuantity,
              notes: input.notes,
              dataSource: 'MANUAL_ENTRY',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };

            return this.storageService.add<OutputRelease>(this.storeName, record);
          })
        );
      }),
      catchError(err => {
        // IDB key-uniqueness error on add → concurrent race. The winner already
        // persisted this submission; fetch and return it (still one record).
        if (err?.message?.includes('Key already exists')) {
          return this.getById(deterministicId).pipe(
            map(existing => existing!)
          );
        }
        return from(Promise.reject(err));
      })
    );
  }

  private validateRequiredFields(input: OutputReleaseInput): Error | null {
    if (!input.releaseDate) {
      return new Error('Release date is required');
    }
    if (input.releasedQuantity == null || !(input.releasedQuantity > 0)) {
      return new Error('Released quantity must be greater than zero');
    }
    if (!input.lineId) {
      return new Error('Line is required for a manual output release');
    }
    if (!input.productId) {
      return new Error('Product is required for a manual output release');
    }
    return null;
  }
}