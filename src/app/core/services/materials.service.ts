import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { MaterialRecord } from '../models/material-record.model';

@Injectable({
  providedIn: 'root'
})
export class MaterialsService {
  private storageService = inject(StorageService);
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
   * Calculates the theoretical quantity for a material.
   * Formula: Theoretical = Recipe Quantity × Mix Count
   */
  calculateTheoretical(recipeQuantity: number, mixCount: number): number {
    return recipeQuantity * mixCount;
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
    return materialCosts.reduce((sum, cost) => sum + cost, 0);
  }
  
  /**
   * Calculates the cost for a single material line item.
   * Formula: Cost = Actual Quantity × Unit Cost
   */
  calculateMaterialCost(actual: number, unitCost: number): number {
    return actual * unitCost;
  }
}
