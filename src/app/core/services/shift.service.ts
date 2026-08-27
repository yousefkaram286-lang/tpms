import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Shift } from '../models/shift.model';

@Injectable({
  providedIn: 'root'
})
export class ShiftService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.SHIFTS;

  getAll(): Observable<Shift[]> {
    return this.storageService.getAll<Shift>(this.storeName);
  }

  getById(id: string): Observable<Shift | undefined> {
    return this.storageService.getById<Shift>(this.storeName, id);
  }

  create(shift: Shift): Observable<Shift> {
    return this.storageService.add<Shift>(this.storeName, shift);
  }

  update(shift: Shift): Observable<Shift> {
    return this.storageService.update<Shift>(this.storeName, shift);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
