import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { UnitCost } from '../models/unit-cost.model';

@Injectable({
  providedIn: 'root'
})
export class UnitCostService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.UNIT_COSTS;

  getAll(): Observable<UnitCost[]> {
    return this.storageService.getAll<UnitCost>(this.storeName);
  }

  getById(id: string): Observable<UnitCost | undefined> {
    return this.storageService.getById<UnitCost>(this.storeName, id);
  }

  getByMaterialId(materialId: string): Observable<UnitCost | undefined> {
    return this.getAll().pipe(
      map(costs => costs.find(c => c.materialId === materialId))
    );
  }

  create(unitCost: UnitCost): Observable<UnitCost> {
    return this.storageService.add<UnitCost>(this.storeName, unitCost);
  }

  update(unitCost: UnitCost): Observable<UnitCost> {
    return this.storageService.update<UnitCost>(this.storeName, unitCost);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
