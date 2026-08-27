import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Production } from '../models/production.model';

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

  /**
   * Calculates the total produced items.
   * Formula: Produced = Pieces Per Press × Presses
   */
  calculateProduced(piecesPerPress: number, presses: number): number {
    return piecesPerPress * presses;
  }
}
