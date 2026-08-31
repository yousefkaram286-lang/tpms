import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, from, of, switchMap, map, catchError, tap } from 'rxjs';
import { StorageService } from './storage.service';
import { STORE_NAMES, DB_NAME, DB_VERSION, SEED_FLAG_KEY } from '../constants/storage.constants';
import { OUTPUT_RELEASE_MIGRATION_KEY } from './output-release-migration.service';
import { MASTER_DATA_MIGRATION_KEY } from './master-data-migration.service';
import {
  FACTORY_CONFIG_MIGRATION_KEY,
  QUALITY_MIGRATION_KEY,
  PIECES_PER_PRESS_MIGRATION_KEY,
  ADMIXTURE_DEACTIVATED_KEY,
} from './database-init.service';

export const BACKUP_FORMAT = 'TPMS_BACKUP';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupMetadata {
  format: string;
  formatVersion: number;
  appVersion: string;
  dbVersion: number;
  dbName: string;
  exportedAt: string;
  stores: Record<string, number>;
  totalRecords: number;
}

export interface BackupData {
  format: string;
  formatVersion: number;
  metadata: BackupMetadata;
  stores: Record<string, unknown[]>;
  localStorageFlags: Record<string, string>;
}

export interface RestoreValidationResult {
  valid: boolean;
  errors: string[];
  metadata?: BackupMetadata;
}

export interface RestoreResult {
  success: boolean;
  error?: string;
  preRestoreBackup?: BackupData;
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private storageService = inject(StorageService);

  private readonly STORES_TO_BACKUP = [
    STORE_NAMES.USERS,
    STORE_NAMES.PRODUCTS,
    STORE_NAMES.MATERIALS,
    STORE_NAMES.LINES,
    STORE_NAMES.SHIFTS,
    STORE_NAMES.MACHINES,
    STORE_NAMES.RECIPES,
    STORE_NAMES.UNIT_COSTS,
    STORE_NAMES.PRODUCTIONS,
    STORE_NAMES.PRODUCTION_SESSIONS,
    STORE_NAMES.MATERIAL_RECORDS,
    STORE_NAMES.QUALITY_TESTS,
    STORE_NAMES.PRODUCT_MACHINES,
    STORE_NAMES.OUTPUT_RELEASES,
    STORE_NAMES.LINE_PRODUCTS,
  ] as const;

  private readonly LOCAL_STORAGE_FLAGS = [
    SEED_FLAG_KEY,
    MASTER_DATA_MIGRATION_KEY,
    OUTPUT_RELEASE_MIGRATION_KEY,
    FACTORY_CONFIG_MIGRATION_KEY,
    QUALITY_MIGRATION_KEY,
    PIECES_PER_PRESS_MIGRATION_KEY,
    ADMIXTURE_DEACTIVATED_KEY,
  ] as const;

  private readonly REQUIRED_STORES = [
    STORE_NAMES.USERS,
    STORE_NAMES.PRODUCTS,
    STORE_NAMES.MATERIALS,
    STORE_NAMES.LINES,
    STORE_NAMES.SHIFTS,
    STORE_NAMES.RECIPES,
    STORE_NAMES.UNIT_COSTS,
    STORE_NAMES.PRODUCTIONS,
    STORE_NAMES.PRODUCTION_SESSIONS,
    STORE_NAMES.MATERIAL_RECORDS,
    STORE_NAMES.QUALITY_TESTS,
    STORE_NAMES.OUTPUT_RELEASES,
    STORE_NAMES.LINE_PRODUCTS,
  ] as const;

  private getAppVersion(): string {
    try {
      const pkg = (window as unknown as { __APP_VERSION__?: string }).__APP_VERSION__;
      return pkg || '0.0.0';
    } catch {
      return '0.0.0';
    }
  }

  private formatLocalDateTime(date: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  }

  private generateBackupFilename(prefix: string = 'TPMS_Backup'): string {
    return `${prefix}_${this.formatLocalDateTime()}.json`;
  }

  private generatePreRestoreFilename(): string {
    return this.generateBackupFilename('TPMS_PreRestore_Backup');
  }

  exportBackup(): Observable<BackupData> {
    const storeObservables = this.STORES_TO_BACKUP.map(storeName =>
      this.storageService.getAll(storeName).pipe(
        map(records => ({ storeName, records }))
      )
    );

    return forkJoin(storeObservables).pipe(
      map(results => {
        const stores: Record<string, unknown[]> = {};
        const storeCounts: Record<string, number> = {};
        let totalRecords = 0;

        for (const { storeName, records } of results) {
          stores[storeName] = records;
          storeCounts[storeName] = records.length;
          totalRecords += records.length;
        }

        const localStorageFlags: Record<string, string> = {};
        for (const flag of this.LOCAL_STORAGE_FLAGS) {
          const value = localStorage.getItem(flag);
          if (value !== null) {
            localStorageFlags[flag] = value;
          }
        }

        const metadata: BackupMetadata = {
          format: BACKUP_FORMAT,
          formatVersion: BACKUP_FORMAT_VERSION,
          appVersion: this.getAppVersion(),
          dbVersion: DB_VERSION,
          dbName: DB_NAME,
          exportedAt: new Date().toISOString(),
          stores: storeCounts,
          totalRecords,
        };

        return {
          format: BACKUP_FORMAT,
          formatVersion: BACKUP_FORMAT_VERSION,
          metadata,
          stores,
          localStorageFlags,
        };
      })
    );
  }

  downloadBackup(backup: BackupData, filenamePrefix: string = 'TPMS_Backup'): void {
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.generateBackupFilename(filenamePrefix);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  validateBackup(backup: unknown): RestoreValidationResult {
    const errors: string[] = [];

    if (!backup || typeof backup !== 'object') {
      errors.push('Backup is not a valid object');
      return { valid: false, errors };
    }

    const b = backup as Record<string, unknown>;

    if (b['format'] !== BACKUP_FORMAT) {
      errors.push(`Invalid backup format: expected "${BACKUP_FORMAT}", got "${b['format']}"`);
    }

    if (typeof b['formatVersion'] !== 'number' || b['formatVersion'] !== BACKUP_FORMAT_VERSION) {
      errors.push(`Unsupported backup format version: ${b['formatVersion']}. Current version is ${BACKUP_FORMAT_VERSION}`);
    }

    if (!b['metadata'] || typeof b['metadata'] !== 'object') {
      errors.push('Missing or invalid metadata');
    } else {
      const meta = b['metadata'] as Record<string, unknown>;
      if (typeof meta['dbVersion'] !== 'number') {
        errors.push('Missing or invalid dbVersion in metadata');
      }
    }

    if (!b['stores'] || typeof b['stores'] !== 'object') {
      errors.push('Missing or invalid stores object');
    } else {
      const stores = b['stores'] as Record<string, unknown>;
      for (const requiredStore of this.REQUIRED_STORES) {
        if (!(requiredStore in stores)) {
          errors.push(`Missing required store: ${requiredStore}`);
        } else if (!Array.isArray(stores[requiredStore])) {
          errors.push(`Store "${requiredStore}" is not an array`);
        }
      }

      for (const storeName of Object.keys(stores)) {
        if (!Array.isArray(stores[storeName])) {
          errors.push(`Store "${storeName}" is not an array`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      metadata: b['metadata'] as BackupMetadata | undefined,
    };
  }

  createPreRestoreBackup(): Observable<BackupData | null> {
    return this.exportBackup().pipe(
      catchError(err => {
        console.error('[BackupService] Failed to create pre-restore backup:', err);
        return of(null);
      })
    );
  }

  restoreBackup(backup: BackupData): Observable<RestoreResult> {
    const validation = this.validateBackup(backup);
    if (!validation.valid) {
      return of({ success: false, error: validation.errors.join('; ') } as RestoreResult);
    }

    return this.createPreRestoreBackup().pipe(
      switchMap(preRestoreBackup => {
        const clearOps = this.REQUIRED_STORES.map(storeName =>
          this.storageService.clear(storeName)
        );

        return forkJoin(clearOps).pipe(
          switchMap(() => {
            const stores = backup.stores as Record<string, unknown[]>;
            const restoreOps: Observable<unknown>[] = [];

            for (const storeName of this.REQUIRED_STORES) {
              const records = stores[storeName] || [];
              for (const record of records) {
                restoreOps.push(this.storageService.add(storeName, record));
              }
            }

            for (const storeName of Object.keys(stores)) {
              const knownOptional = (this.STORES_TO_BACKUP as readonly string[]).includes(storeName)
                && !(this.REQUIRED_STORES as readonly string[]).includes(storeName);
              if (knownOptional) {
                const records = stores[storeName] || [];
                for (const record of records) {
                  restoreOps.push(this.storageService.add(storeName, record));
                }
              }
            }

            if (restoreOps.length === 0) {
              return of({ success: true, preRestoreBackup: preRestoreBackup || undefined } as RestoreResult);
            }

            return forkJoin(restoreOps).pipe(
              map(() => {
                this.restoreLocalStorageFlags(backup.localStorageFlags || {});
                return { success: true, preRestoreBackup: preRestoreBackup || undefined } as RestoreResult;
              }),
              catchError(err => {
                console.error('[BackupService] Restore failed:', err);
                return of({ success: false, error: `Restore failed: ${err.message || err}`, preRestoreBackup: preRestoreBackup || undefined } as RestoreResult);
              })
            );
          }),
          catchError(err => {
            console.error('[BackupService] Failed to clear stores:', err);
            return of({ success: false, error: `Failed to clear stores: ${err.message || err}`, preRestoreBackup: preRestoreBackup || undefined } as RestoreResult);
          })
        );
      })
    );
  }

  restoreLocalStorageFlags(flags: Record<string, string>): void {
    for (const [key, value] of Object.entries(flags)) {
      if (this.LOCAL_STORAGE_FLAGS.includes(key as typeof this.LOCAL_STORAGE_FLAGS[number])) {
        localStorage.setItem(key, value);
      }
    }
  }
}