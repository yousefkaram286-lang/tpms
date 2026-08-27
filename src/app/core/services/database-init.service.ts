import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of, from } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { STORE_NAMES, SEED_FLAG_KEY } from '../constants/storage.constants';
import {
  SEED_USERS,
  SEED_PRODUCTS,
  SEED_MATERIALS,
  SEED_LINES,
  SEED_SHIFTS,
  SEED_MACHINES,
  SEED_RECIPES,
  SEED_UNIT_COSTS,
  SEED_PRODUCT_MACHINES
} from '../constants/seed-data';

@Injectable({
  providedIn: 'root'
})
export class DatabaseInitService {
  private storageService = inject(StorageService);

  /**
   * Initializes the database connection and seeds data if it hasn't been seeded yet.
   */
  initialize(): Observable<boolean> {
    return from(this.storageService.connect()).pipe(
      switchMap(() => {
        const isSeededV3 = localStorage.getItem(SEED_FLAG_KEY);
        
        if (isSeededV3 === 'true') {
          console.log('IndexedDB v3 already seeded.');
          return of(true);
        }

        const isSeededV2 = localStorage.getItem('tpms_db_seeded_v2');
        
        if (isSeededV2 === 'true') {
          console.log('Migrating IndexedDB to v3... Seeding Product Machine configs.');
          return this.migrateToV3();
        }

        const isSeededV1 = localStorage.getItem('tpms_db_seeded');
        
        if (isSeededV1 === 'true') {
          console.log('Migrating IndexedDB to v2... Clearing incompatible stores.');
          return this.migrateToV2();
        }

        console.log('Seeding IndexedDB with initial data (v3)...');
        return this.seedData();
      }),
      catchError(error => {
        console.error('Database initialization failed:', error);
        return of(true); 
      })
    );
  }

  private migrateToV2(): Observable<boolean> {
    const clearOps = [
      this.storageService.clear(STORE_NAMES.RECIPES),
      this.storageService.clear(STORE_NAMES.UNIT_COSTS),
      this.storageService.clear(STORE_NAMES.MATERIAL_RECORDS),
    ];

    return forkJoin(clearOps).pipe(
      switchMap(() => {
        console.log('Incompatible stores cleared. Seeding v2 specific data...');
        const seedOps = [
          ...SEED_MATERIALS.map(mat => this.storageService.add(STORE_NAMES.MATERIALS, mat)),
          ...SEED_RECIPES.map(recipe => this.storageService.add(STORE_NAMES.RECIPES, recipe)),
          ...SEED_UNIT_COSTS.map(cost => this.storageService.add(STORE_NAMES.UNIT_COSTS, cost)),
        ];
        return forkJoin(seedOps);
      }),
      tap(() => {
        console.log('Migration to v2 complete.');
        localStorage.setItem(SEED_FLAG_KEY, 'true');
      }),
      map(() => true),
      catchError(error => {
        console.error('Error during database migration:', error);
        return of(false);
      })
    );
  }

  private migrateToV3(): Observable<boolean> {
    const seedOps = SEED_PRODUCT_MACHINES.map(pm => this.storageService.add(STORE_NAMES.PRODUCT_MACHINES, pm));
    
    if (seedOps.length === 0) {
      localStorage.setItem(SEED_FLAG_KEY, 'true');
      return of(true);
    }

    return forkJoin(seedOps).pipe(
      tap(() => {
        console.log('Migration to v3 complete.');
        localStorage.setItem(SEED_FLAG_KEY, 'true');
      }),
      map(() => true),
      catchError(error => {
        console.error('Error during database migration to v3:', error);
        return of(false);
      })
    );
  }

  private seedData(): Observable<boolean> {
    const seedOperations = [
      ...SEED_USERS.map(user => this.storageService.add(STORE_NAMES.USERS, user)),
      ...SEED_PRODUCTS.map(product => this.storageService.add(STORE_NAMES.PRODUCTS, product)),
      ...SEED_MATERIALS.map(mat => this.storageService.add(STORE_NAMES.MATERIALS, mat)),
      ...SEED_LINES.map(line => this.storageService.add(STORE_NAMES.LINES, line)),
      ...SEED_SHIFTS.map(shift => this.storageService.add(STORE_NAMES.SHIFTS, shift)),
      ...SEED_MACHINES.map(machine => this.storageService.add(STORE_NAMES.MACHINES, machine)),
      ...SEED_RECIPES.map(recipe => this.storageService.add(STORE_NAMES.RECIPES, recipe)),
      ...SEED_UNIT_COSTS.map(cost => this.storageService.add(STORE_NAMES.UNIT_COSTS, cost)),
      ...SEED_PRODUCT_MACHINES.map(pm => this.storageService.add(STORE_NAMES.PRODUCT_MACHINES, pm)),
    ];

    if (seedOperations.length === 0) {
      localStorage.setItem(SEED_FLAG_KEY, 'true');
      return of(true);
    }

    return forkJoin(seedOperations).pipe(
      tap(() => {
        console.log('IndexedDB v3 seed complete.');
        localStorage.setItem(SEED_FLAG_KEY, 'true');
      }),
      map(() => true),
      catchError(error => {
        console.error('Error during database seeding:', error);
        return of(false);
      })
    );
  }
}
