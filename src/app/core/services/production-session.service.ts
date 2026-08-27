import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { ProductionSession } from '../models/production-session.model';

@Injectable({
  providedIn: 'root'
})
export class ProductionSessionService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.PRODUCTION_SESSIONS;

  getAll(): Observable<ProductionSession[]> {
    return this.storageService.getAll<ProductionSession>(this.storeName);
  }

  getById(id: string): Observable<ProductionSession | undefined> {
    return this.storageService.getById<ProductionSession>(this.storeName, id);
  }

  create(session: ProductionSession): Observable<ProductionSession> {
    return this.storageService.add<ProductionSession>(this.storeName, session);
  }

  update(session: ProductionSession): Observable<ProductionSession> {
    return this.storageService.update<ProductionSession>(this.storeName, session);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
