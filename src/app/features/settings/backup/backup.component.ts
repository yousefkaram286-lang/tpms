import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { BackupService, BackupData, RestoreValidationResult } from '../../../core/services/backup.service';
import { AuthService } from '../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

interface BackupSummary {
  exportedAt: string;
  formatVersion: number;
  dbVersion: number;
  appVersion: string;
  totalRecords: number;
  storeCounts: Record<string, number>;
}

@Component({
  selector: 'app-backup',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatDialogModule,
    MatDividerModule,
    MatListModule,
    MatTooltipModule,
    PageHeaderComponent,
  ],
  template: `
    <div class="backup-container">
      <app-page-header
        title="Backup & Restore"
        subtitle="Export and import TPMS database backups"
        icon="backup"
      ></app-page-header>

      <div class="backup-content">
        <!-- Export Section -->
        <mat-card class="section-card">
          <mat-card-header>
            <mat-card-title>
              <mat-icon>download</mat-icon>
              Export Backup
            </mat-card-title>
            <mat-card-subtitle>
              Create a complete backup of all TPMS operational data and master data
            </mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <p class="description">
              The backup includes all products, lines, production records, quality tests, materials,
              output releases, recipes, unit costs, line↔product mappings, and migration flags.
              Historical snapshots and inactive records are preserved exactly as stored.
            </p>
            <button
              mat-raised-button
              color="primary"
              (click)="exportBackup()"
              [disabled]="exporting"
              class="action-button"
            >
              <mat-spinner diameter="20" *ngIf="exporting"></mat-spinner>
              <span *ngIf="!exporting">Export Backup</span>
              <span *ngIf="exporting">Exporting...</span>
            </button>
          </mat-card-content>
        </mat-card>

        <mat-divider class="section-divider"></mat-divider>

        <!-- Import Section -->
        <mat-card class="section-card warning-card">
          <mat-card-header>
            <mat-card-title>
              <mat-icon class="warning-icon">warning</mat-icon>
              Import Backup (Restore)
            </mat-card-title>
            <mat-card-subtitle class="warning-subtitle">
              <strong>Destructive action — replaces all current data</strong>
            </mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div class="warning-box">
              <mat-icon>error_outline</mat-icon>
              <div>
                <p class="warning-title">Importing a backup will replace the current TPMS database on this device.</p>
                <p class="warning-detail">
                  Existing data will be removed after the backup file is validated.
                  This action should only be performed with a verified backup.
                </p>
                <p class="warning-detail">
                  A pre-restore backup of your current data will be automatically created and offered for download
                  before any changes are made, protecting against importing the wrong file.
                </p>
              </div>
            </div>

            <div class="file-input-wrapper">
              <input
                type="file"
                #fileInput
                accept=".json"
                (change)="onFileSelected($event)"
                hidden
              />
              <button
                mat-stroked-button
                (click)="fileInput.click()"
                [disabled]="importing || validating || !selectedFile"
                class="file-select-button"
              >
                <mat-icon>attach_file</mat-icon>
                Choose Backup File
              </button>
              <span class="file-name" *ngIf="selectedFile">{{ selectedFile.name }}</span>
            </div>

            <div class="validation-preview" *ngIf="validationResult">
              <h4>Backup Validation Summary</h4>
              <mat-list>
                <mat-list-item>
                  <mat-icon matListItemIcon>event</mat-icon>
                  <div matListItemTitle>Exported</div>
                  <div matListItemLine>{{ formatDateTime(validationResult.metadata!.exportedAt) }}</div>
                </mat-list-item>
                <mat-list-item>
                  <mat-icon matListItemIcon>tag</mat-icon>
                  <div matListItemTitle>Format Version</div>
                  <div matListItemLine>{{ validationResult.metadata!.formatVersion }}</div>
                </mat-list-item>
                <mat-list-item>
                  <mat-icon matListItemIcon>storage</mat-icon>
                  <div matListItemTitle>DB Version</div>
                  <div matListItemLine>{{ validationResult.metadata!.dbVersion }}</div>
                </mat-list-item>
                <mat-list-item>
                  <mat-icon matListItemIcon>app_registration</mat-icon>
                  <div matListItemTitle>App Version</div>
                  <div matListItemLine>{{ validationResult.metadata!.appVersion }}</div>
                </mat-list-item>
                <mat-list-item>
                  <mat-icon matListItemIcon>dataset</mat-icon>
                  <div matListItemTitle>Total Records</div>
                  <div matListItemLine>{{ validationResult.metadata!.totalRecords }}</div>
                </mat-list-item>
                <mat-list-item>
                  <mat-icon matListItemIcon>folder</mat-icon>
                  <div matListItemTitle>Stores Included</div>
                  <div matListItemLine>{{ Object.keys(validationResult.metadata!.stores).length }}</div>
                </mat-list-item>
              </mat-list>

              <div class="store-breakdown">
                <h5>Per-Store Record Counts</h5>
                <mat-list dense>
                  <mat-list-item *ngFor="let entry of storeEntries(validationResult.metadata!.stores)">
                    <div matListItemTitle>{{ entry.key }}</div>
                    <div matListItemLine>{{ entry.value }} records</div>
                  </mat-list-item>
                </mat-list>
              </div>

              <div class="confirm-actions">
                <button
                  mat-button
                  color="warn"
                  (click)="cancelImport()"
                  [disabled]="importing"
                >
                  Cancel
                </button>
                <button
                  mat-raised-button
                  color="warn"
                  (click)="confirmRestore()"
                  [disabled]="importing"
                >
                  <mat-spinner diameter="20" *ngIf="importing"></mat-spinner>
                  <span *ngIf="!importing">Confirm Restore</span>
                  <span *ngIf="importing">Restoring...</span>
                </button>
              </div>
            </div>

            <div class="validation-error" *ngIf="validationError">
              <mat-icon>error</mat-icon>
              <span>{{ validationError }}</span>
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
  styles: [`
    .backup-container {
      display: flex;
      flex-direction: column;
      height: 100%;
      animation: fadeSlideUp 0.4s cubic-bezier(0.215, 0.61, 0.355, 1) both;
    }

    .backup-content {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
      padding: var(--space-2) 0;
    }

    .section-card {
      background: var(--surface);
      border: 1px solid var(--border-subtle);
    }

    .warning-card {
      border-color: var(--warn-border, #f57c00);
      background: linear-gradient(180deg, var(--warn-50, #fff8e1) 0%, var(--surface) 100%);
    }

    .warning-icon {
      color: var(--warn, #f57c00);
    }

    .warning-subtitle {
      color: var(--text-secondary);
    }

    .description {
      color: var(--text-secondary);
      margin-bottom: var(--space-4);
      line-height: 1.6;
    }

    .action-button {
      min-width: 180px;
    }

    .section-divider {
      margin: var(--space-2) 0;
    }

    .warning-box {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-4);
      background: var(--error-container, #fce4ec);
      border: 1px solid var(--error-border, #ef9a9a);
      border-radius: var(--radius-md);
      margin-bottom: var(--space-4);
      color: var(--error, #c62828);
    }

    .warning-box mat-icon {
      font-size: 28px;
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      margin-top: 2px;
    }

    .warning-title {
      font-weight: var(--weight-medium);
      margin: 0 0 var(--space-1) 0;
    }

    .warning-detail {
      margin: 0;
      font-size: var(--text-sm);
      opacity: 0.9;
    }

    .file-input-wrapper {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
      flex-wrap: wrap;
    }

    .file-select-button {
      min-width: 160px;
    }

    .file-name {
      color: var(--text-secondary);
      font-size: var(--text-sm);
      font-family: monospace;
    }

    .validation-preview {
      border-top: 1px solid var(--border-subtle);
      padding-top: var(--space-4);
    }

    .validation-preview h4 {
      margin: 0 0 var(--space-3) 0;
      color: var(--text-primary);
    }

    .store-breakdown {
      margin-top: var(--space-3);
      max-height: 200px;
      overflow-y: auto;
    }

    .store-breakdown h5 {
      margin: 0 0 var(--space-2) 0;
      font-size: var(--text-sm);
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-3);
      margin-top: var(--space-4);
      padding-top: var(--space-3);
      border-top: 1px solid var(--border-subtle);
    }

    .validation-error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-3);
      background: var(--error-container, #fce4ec);
      border: 1px solid var(--error-border, #ef9a9a);
      border-radius: var(--radius-md);
      color: var(--error, #c62828);
      margin-top: var(--space-3);
    }

    @keyframes fadeSlideUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `]
})
export class BackupComponent implements OnInit {
  private backupService = inject(BackupService);
  private authService = inject(AuthService);
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);

  exporting = false;
  importing = false;
  validating = false;
  selectedFile: File | null = null;
  validationResult: RestoreValidationResult | null = null;
  validationError: string | null = null;
  backupData: BackupData | null = null;

  ngOnInit(): void {
    if (!this.authService.hasRole('Admin')) {
      this.snackBar.open('Admin access required', 'Close', { duration: 3000 });
    }
  }

  exportBackup(): void {
    if (!this.authService.hasRole('Admin')) return;
    this.exporting = true;
    this.backupService.exportBackup().subscribe({
      next: (backup) => {
        this.backupService.downloadBackup(backup);
        this.snackBar.open('Backup exported successfully', 'Close', { duration: 3000 });
        this.exporting = false;
      },
      error: (err) => {
        console.error('Export failed:', err);
        this.snackBar.open(`Export failed: ${err.message || err}`, 'Close', { duration: 5000 });
        this.exporting = false;
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.selectedFile = input.files[0];
      this.validateFile();
    }
  }

  validateFile(): void {
    if (!this.selectedFile) return;
    this.validating = true;
    this.validationError = null;
    this.validationResult = null;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const backup = JSON.parse(content);
        this.validationResult = this.backupService.validateBackup(backup);
        if (this.validationResult.valid) {
          this.backupData = backup as BackupData;
        } else {
          this.validationError = this.validationResult.errors.join('\n');
        }
      } catch (err) {
        this.validationError = `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        this.validating = false;
      }
    };
    reader.onerror = () => {
      this.validationError = 'Failed to read file';
      this.validating = false;
    };
    reader.readAsText(this.selectedFile);
  }

  cancelImport(): void {
    this.selectedFile = null;
    this.validationResult = null;
    this.validationError = null;
    this.backupData = null;
  }

  confirmRestore(): void {
    if (!this.backupData || this.importing) return;
    this.importing = true;

    this.backupService.restoreBackup(this.backupData).subscribe({
      next: (result) => {
        this.importing = false;
        if (result.success) {
          this.snackBar.open('Database restored successfully. Reloading...', 'Close', { duration: 5000 });
          if (result.preRestoreBackup) {
            this.backupService.downloadBackup(result.preRestoreBackup, 'TPMS_PreRestore_Backup');
            this.snackBar.open('Pre-restore backup downloaded for safety', 'Close', { duration: 5000 });
          }
          setTimeout(() => window.location.reload(), 1500);
        } else {
          this.snackBar.open(`Restore failed: ${result.error}`, 'Close', { duration: 8000 });
          if (result.preRestoreBackup) {
            this.backupService.downloadBackup(result.preRestoreBackup, 'TPMS_PreRestore_Backup');
            this.snackBar.open('Pre-restore backup available for recovery', 'Close', { duration: 8000 });
          }
        }
        this.cancelImport();
      },
      error: (err) => {
        this.importing = false;
        this.snackBar.open(`Restore error: ${err.message || err}`, 'Close', { duration: 8000 });
        this.cancelImport();
      }
    });
  }

  formatDateTime(isoString: string): string {
    const date = new Date(isoString);
    return date.toLocaleString();
  }

  storeEntries(obj: Record<string, number>): { key: string; value: number }[] {
    return Object.entries(obj)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, value]) => ({ key, value }));
  }

  Object = Object;
}