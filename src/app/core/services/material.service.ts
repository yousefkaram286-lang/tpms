import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Material } from '../models/material.model';

@Injectable({
  providedIn: 'root'
})
export class MaterialService {
  private storage = inject(StorageService);

  getAll(): Observable<Material[]> {
    return this.storage.getAll<Material>(STORE_NAMES.MATERIALS);
  }

  getById(id: string): Observable<Material | undefined> {
    return this.storage.getById<Material>(STORE_NAMES.MATERIALS, id);
  }

  create(material: Material): Observable<Material> {
    return this.storage.add<Material>(STORE_NAMES.MATERIALS, material);
  }

  update(material: Material): Observable<Material> {
    return this.storage.update<Material>(STORE_NAMES.MATERIALS, material);
  }

  delete(id: string): Observable<void> {
    return this.storage.delete(STORE_NAMES.MATERIALS, id);
  }
}
