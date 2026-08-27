import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Line } from '../models/line.model';

@Injectable({
  providedIn: 'root'
})
export class LineService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.LINES;

  getAll(): Observable<Line[]> {
    return this.storageService.getAll<Line>(this.storeName);
  }

  getById(id: string): Observable<Line | undefined> {
    return this.storageService.getById<Line>(this.storeName, id);
  }

  create(line: Line): Observable<Line> {
    return this.storageService.add<Line>(this.storeName, line);
  }

  update(line: Line): Observable<Line> {
    return this.storageService.update<Line>(this.storeName, line);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
