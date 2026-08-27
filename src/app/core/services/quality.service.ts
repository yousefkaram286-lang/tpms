import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { QualityTest } from '../models/quality-test.model';

@Injectable({
  providedIn: 'root'
})
export class QualityService {
  private storageService = inject(StorageService);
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
   * Calculates the result of a quality test based on strength.
   */
  calculateResult(strength: number, standardStrength: number): 'PASS' | 'FAIL' {
    return strength >= standardStrength ? 'PASS' : 'FAIL';
  }
}
