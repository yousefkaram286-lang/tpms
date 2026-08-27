import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { ProductMachineConfig } from '../models/product-machine.model';

@Injectable({
  providedIn: 'root'
})
export class ProductMachineService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.PRODUCT_MACHINES;

  getAll(): Observable<ProductMachineConfig[]> {
    return this.storageService.getAll<ProductMachineConfig>(this.storeName);
  }

  getById(id: string): Observable<ProductMachineConfig | undefined> {
    return this.storageService.getById<ProductMachineConfig>(this.storeName, id);
  }

  create(config: ProductMachineConfig): Observable<ProductMachineConfig> {
    return this.storageService.add<ProductMachineConfig>(this.storeName, config);
  }

  update(config: ProductMachineConfig): Observable<ProductMachineConfig> {
    return this.storageService.update<ProductMachineConfig>(this.storeName, config);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
