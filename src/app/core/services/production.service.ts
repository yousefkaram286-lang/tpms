import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Production } from '../models/production.model';
import { ProductionUtil } from '../utils/production.util';

export interface ProductionRecordInput {
  id: string;
  sessionId?: string;
  date: string;
  shiftId?: string;
  lineId: string;
  productId: string;
  supervisor?: string;
  piecesPerPress: number | undefined;
  presses: number;
  machineId?: string;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class ProductionService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.PRODUCTIONS;

  getAll(): Observable<Production[]> {
    return this.storageService.getAll<Production>(this.storeName);
  }

  getById(id: string): Observable<Production | undefined> {
    return this.storageService.getById<Production>(this.storeName, id);
  }

  create(production: Production): Observable<Production> {
    return this.storageService.add<Production>(this.storeName, production);
  }

  update(production: Production): Observable<Production> {
    return this.storageService.update<Production>(this.storeName, production);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }

  getBySessionId(sessionId: string): Observable<Production[]> {
    return this.storageService.getAll<Production>(this.storeName).pipe(
      map(records => records.filter(r => r.sessionId === sessionId))
    );
  }

  /**
   * Calculates the total produced items.
   * Formula: Produced = Pieces Per Press × Presses
   */
  calculateProduced(piecesPerPress: number, presses: number): number {
    return ProductionUtil.calculateProduced(piecesPerPress, presses);
  }

  /**
   * Builds a Production record with a PiecesPerPress snapshot taken at entry time.
   * ProducedQuantity is ALWAYS system-calculated from NumberOfPresses × PiecesPerPress;
   * any manually supplied produced value is ignored.
   *
   * @throws Error when presses is negative or PiecesPerPress is not configured.
   */
  createProductionRecord(input: ProductionRecordInput): Production {
    if (!ProductionUtil.isValidPressCount(input.presses)) {
      throw new Error('Negative press count is not allowed.');
    }

    if (!ProductionUtil.isConfigured(input.piecesPerPress)) {
      throw new Error('PiecesPerPress is not configured for this product.');
    }

    const piecesPerPress = input.piecesPerPress as number;
    const produced = this.calculateProduced(piecesPerPress, input.presses);

    const record: Production = {
      id: input.id,
      sessionId: input.sessionId,
      date: input.date,
      shiftId: input.shiftId ?? '',
      lineId: input.lineId,
      productId: input.productId,
      supervisor: input.supervisor ?? '',
      piecesPerPress,
      presses: input.presses,
      produced,
      createdAt: input.createdAt,
    };

    if (input.machineId) record.machineId = input.machineId;

    return record;
  }
}