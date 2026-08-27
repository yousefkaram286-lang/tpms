import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Machine } from '../models/machine.model';

@Injectable({
  providedIn: 'root'
})
export class MachineService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.MACHINES;

  getAll(): Observable<Machine[]> {
    return this.storageService.getAll<Machine>(this.storeName);
  }

  getById(id: string): Observable<Machine | undefined> {
    return this.storageService.getById<Machine>(this.storeName, id);
  }

  getByLine(lineId: string): Observable<Machine[]> {
    return this.getAll().pipe(
      map(machines => machines.filter(m => m.lineId === lineId))
    );
  }

  create(machine: Machine): Observable<Machine> {
    return this.storageService.add<Machine>(this.storeName, machine);
  }

  update(machine: Machine): Observable<Machine> {
    return this.storageService.update<Machine>(this.storeName, machine);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
