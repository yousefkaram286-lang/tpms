import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Product } from '../models/product.model';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.PRODUCTS;

  getAll(): Observable<Product[]> {
    return this.storageService.getAll<Product>(this.storeName);
  }

  getById(id: string): Observable<Product | undefined> {
    return this.storageService.getById<Product>(this.storeName, id);
  }

  create(product: Product): Observable<Product> {
    return this.storageService.add<Product>(this.storeName, product);
  }

  update(product: Product): Observable<Product> {
    return this.storageService.update<Product>(this.storeName, product);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
