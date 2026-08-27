import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, FormsModule } from '@angular/forms';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';

import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { QualityDetailsDialogComponent } from './quality-details-dialog.component';

import { QualityService } from '../../core/services/quality.service';
import { ProductService } from '../../core/services/product.service';
import { LineService } from '../../core/services/line.service';
import { QualityTest } from '../../core/models/quality-test.model';
import { Product } from '../../core/models/product.model';
import { Line } from '../../core/models/line.model';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-quality',
  standalone: true,
  imports: [
    CommonModule, 
    ReactiveFormsModule,
    FormsModule,
    MatTableModule,
    MatIconModule,
    MatButtonModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatSelectModule,
    MatDialogModule,
    MatSortModule,
    PageHeaderComponent, 
    EmptyStateComponent,
    StatusBadgeComponent
  ],
  template: `
    <div class="quality-container">
      <app-page-header
        title="Quality"
        subtitle="Quality testing and inspection"
        icon="verified"
      ></app-page-header>

      <div class="quality-content">
        <!-- Entry Form Section -->
        <div class="card entry-card">
          <div class="card-header">
            <h3>Quality Test</h3>
          </div>
          
          <form [formGroup]="qualityForm" class="card-body tpms-form">
            <div class="form-row header-row">
              <div class="form-group">
                <label>Date *</label>
                <div class="date-input-wrapper">
                  <input matInput [matDatepicker]="datePicker" formControlName="date" class="form-control" [class.is-invalid]="isInvalid('date')">
                  <mat-datepicker-toggle matIconSuffix [for]="datePicker"></mat-datepicker-toggle>
                  <mat-datepicker #datePicker></mat-datepicker>
                </div>
                <div class="invalid-feedback" *ngIf="isInvalid('date')">Date is required.</div>
              </div>

              <div class="form-group">
                <label>Product *</label>
                <select formControlName="productId" class="form-control" (change)="onProductChange()" [class.is-invalid]="isInvalid('productId')">
                  <option value="" disabled>Select Product</option>
                  <option *ngFor="let product of activeProducts" [value]="product.id">{{ product.name }}</option>
                </select>
                <div class="invalid-feedback" *ngIf="isInvalid('productId')">Product is required.</div>
              </div>

              <div class="form-group">
                <label>Production Line *</label>
                <select formControlName="lineId" class="form-control" [class.is-invalid]="isInvalid('lineId')">
                  <option value="" disabled>Select Line</option>
                  <option *ngFor="let line of activeLines" [value]="line.id">{{ line.name }}</option>
                </select>
                <div class="invalid-feedback" *ngIf="isInvalid('lineId')">Production Line is required.</div>
              </div>

              <div class="form-group">
                <label>Sample *</label>
                <input type="text" formControlName="sample" class="form-control" [class.is-invalid]="isInvalid('sample')" placeholder="Sample identifier">
                <div class="invalid-feedback" *ngIf="isInvalid('sample')">Sample is required.</div>
              </div>

              <div class="form-group">
                <label>Test Date *</label>
                <div class="date-input-wrapper">
                  <input matInput [matDatepicker]="testDatePicker" formControlName="testDate" class="form-control" [class.is-invalid]="isInvalid('testDate')">
                  <mat-datepicker-toggle matIconSuffix [for]="testDatePicker"></mat-datepicker-toggle>
                  <mat-datepicker #testDatePicker></mat-datepicker>
                </div>
                <div class="invalid-feedback" *ngIf="isInvalid('testDate')">Test Date is required.</div>
              </div>

              <div class="form-group">
                <label>Strength (MPa) *</label>
                <input type="number" formControlName="strength" class="form-control" (input)="onStrengthChange()" [class.is-invalid]="isInvalid('strength')" min="0" step="0.1">
                <div class="invalid-feedback" *ngIf="isInvalid('strength')">Strength is required and must be >= 0.</div>
              </div>

              <div class="form-group">
                <label>Standard Strength (MPa)</label>
                <input type="number" formControlName="standardStrength" class="form-control readonly-input" readonly tabindex="-1">
              </div>

              <div class="form-group">
                <label>Result</label>
                <div class="result-display">
                  <app-status-badge 
                    *ngIf="currentResult"
                    [label]="currentResult" 
                    [variant]="currentResult === 'PASS' ? 'success' : 'error'"
                    [icon]="currentResult === 'PASS' ? 'check_circle' : 'cancel'"
                    size="lg">
                  </app-status-badge>
                  <span *ngIf="!currentResult" class="no-result">-</span>
                </div>
              </div>
            </div>

            <!-- Warning for missing standard strength -->
            <div class="warning-alert mt-4" *ngIf="noStandardStrengthWarning">
              <mat-icon>warning</mat-icon>
              <span>No standard strength is configured for this product. Please configure the product's Standard Strength in Settings before recording a quality test.</span>
            </div>

            <div class="form-actions">
              <button type="button" class="btn-secondary" (click)="confirmClear()">Clear</button>
              <button type="button" class="btn-primary" (click)="saveQualityTest()" [disabled]="qualityForm.invalid || saving || noStandardStrengthWarning">
                {{ saving ? 'Saving...' : 'Save Test' }}
              </button>
            </div>
          </form>
        </div>

        <!-- History Section -->
        <div class="card history-card">
          <div class="card-header history-header">
            <h3>Quality History</h3>
            <div class="history-actions">
              <div class="search-bar">
                <mat-icon class="search-icon">search</mat-icon>
                <input type="text" placeholder="Search quality tests..." [(ngModel)]="searchTerm" (ngModelChange)="applyFilter()">
              </div>
            </div>
          </div>
          
          <!-- Filters -->
          <div class="filters-section" *ngIf="activeFilters.length > 0">
            <div class="filter-group">
              <label>Date Filter:</label>
              <select [(ngModel)]="dateFilter" (ngModelChange)="applyFilter()" class="filter-select">
                <option value="">All Dates</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
              </select>
            </div>
            <div class="filter-group">
              <label>Product Filter:</label>
              <select [(ngModel)]="productFilter" (ngModelChange)="applyFilter()" class="filter-select">
                <option value="">All Products</option>
                <option *ngFor="let product of activeProducts" [value]="product.id">{{ product.name }}</option>
              </select>
            </div>
            <div class="filter-group">
              <label>Line Filter:</label>
              <select [(ngModel)]="lineFilter" (ngModelChange)="applyFilter()" class="filter-select">
                <option value="">All Lines</option>
                <option *ngFor="let line of activeLines" [value]="line.id">{{ line.name }}</option>
              </select>
            </div>
            <div class="filter-group">
              <label>Result Filter:</label>
              <select [(ngModel)]="resultFilter" (ngModelChange)="applyFilter()" class="filter-select">
                <option value="">All Results</option>
                <option value="PASS">PASS</option>
                <option value="FAIL">FAIL</option>
              </select>
            </div>
            <button type="button" class="btn-text" (click)="clearFilters()">Clear Filters</button>
          </div>
          
          <div class="card-body p-0">
            <div *ngIf="loadingHistory" class="loading-state">Loading history...</div>
            
            <app-empty-state
              *ngIf="!loadingHistory && !filteredHistory.length"
              icon="verified"
              title="No quality tests yet."
              description="Start by recording your first quality test."
              variant="neutral"
            ></app-empty-state>

            <div class="table-responsive" *ngIf="!loadingHistory && filteredHistory.length > 0">
              <table mat-table [dataSource]="dataSource" matSort (matSortChange)="sortData($event)" class="tpms-table history-table">
                <ng-container matColumnDef="date">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Date </th>
                  <td mat-cell *matCellDef="let element"> {{element.date | date:'shortDate'}} </td>
                </ng-container>

                <ng-container matColumnDef="product">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Product </th>
                  <td mat-cell *matCellDef="let element"> <span class="font-medium text-primary">{{element.productName}}</span> </td>
                </ng-container>

                <ng-container matColumnDef="line">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Line </th>
                  <td mat-cell *matCellDef="let element">
                    <span *ngIf="element.lineName" class="line-badge">{{ element.lineName }}</span>
                    <span *ngIf="!element.lineName" class="text-tertiary">Not specified</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="sample">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Sample </th>
                  <td mat-cell *matCellDef="let element"> {{element.sample}} </td>
                </ng-container>

                <ng-container matColumnDef="testDate">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Test Date </th>
                  <td mat-cell *matCellDef="let element"> {{element.testDate | date:'shortDate'}} </td>
                </ng-container>

                <ng-container matColumnDef="strength">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Strength (MPa) </th>
                  <td mat-cell *matCellDef="let element"> {{element.strength}} </td>
                </ng-container>

                <ng-container matColumnDef="standardStrength">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Standard (MPa) </th>
                  <td mat-cell *matCellDef="let element"> {{element.standardStrength}} </td>
                </ng-container>

                <ng-container matColumnDef="result">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header> Result </th>
                  <td mat-cell *matCellDef="let element"> 
                    <app-status-badge 
                      [label]="element.result" 
                      [variant]="element.result === 'PASS' ? 'success' : 'error'"
                      size="sm">
                    </app-status-badge>
                  </td>
                </ng-container>

                <ng-container matColumnDef="actions">
                  <th mat-header-cell *matHeaderCellDef class="actions-col actions-col-wide"> Actions </th>
                  <td mat-cell *matCellDef="let element" class="actions-col actions-col-wide">
                    <div class="table-actions">
                      <button mat-icon-button class="action-btn" title="View Details" (click)="viewDetails(element)">
                        <mat-icon>visibility</mat-icon>
                      </button>
                      <button mat-icon-button class="action-btn" title="Edit" (click)="editRecord(element)">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button mat-icon-button class="action-btn delete-btn" title="Delete" (click)="deleteRecord(element)">
                        <mat-icon>delete</mat-icon>
                      </button>
                    </div>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="historyColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: historyColumns;"></tr>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      animation: fadeSlideUp 0.4s cubic-bezier(0.215, 0.61, 0.355, 1) both;
    }

    .quality-container {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
      padding: var(--space-6);
      max-width: 1200px;
      margin: 0 auto;
    }

    /* ── Card Base ─────────────────────────────────── */
    .card {
      background: var(--surface);
      border-radius: var(--radius-xl);
      border: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-sm);
      overflow: hidden;
      transition: box-shadow var(--transition-base);

      &:hover { box-shadow: var(--shadow-md); }
    }

    .card-header {
      padding: var(--space-5) var(--space-6);
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface);
      display: flex;
      align-items: center;
      justify-content: space-between;

      h3 {
        margin: 0;
        font-size: var(--text-base);
        font-weight: var(--weight-medium);
        color: var(--text-primary);
        letter-spacing: -0.01em;
      }
    }

    .card-body { padding: var(--space-6); }
    .p-0 { padding: 0 !important; }
    .mt-4 { margin-top: var(--space-4) !important; }

    /* ── Form ──────────────────────────────────────── */
    .tpms-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .form-row {
      display: grid;
      gap: var(--space-4);
    }

    .header-row {
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;

      label {
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        color: var(--text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    }

    .form-control {
      padding: 9px var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--surface);
      color: var(--text-primary);
      font-size: var(--text-sm);
      font-family: var(--font-sans);
      height: 40px;
      width: 100%;
      transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
      box-shadow: var(--shadow-xs);

      &:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: var(--shadow-glow);
      }

      &.is-invalid {
        border-color: var(--error);
        &:focus { box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15); }
      }

      option { background: var(--surface); color: var(--text-primary); }
    }

    .date-input-wrapper {
      position: relative;
      display: flex;
      align-items: center;

      input { flex: 1; padding-right: 40px; }
      mat-datepicker-toggle { position: absolute; right: 0; color: var(--text-tertiary); }
    }

    .readonly-input {
      background-color: var(--surface-alt);
      color: var(--text-secondary);
      cursor: not-allowed;
      border-color: transparent;
    }

    .invalid-feedback {
      font-size: var(--text-xs);
      color: var(--error);
      margin-top: 2px;
    }

    .warning-alert {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      background: var(--warning-light);
      color: var(--warning-dark);
      border-radius: var(--radius-md);
      border: 1px solid rgba(245, 158, 11, 0.3);
      font-size: var(--text-sm);

      mat-icon { font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; }
    }

    .result-display {
      padding: var(--space-1) 0;
      min-height: 40px;
      display: flex;
      align-items: center;
    }

    .no-result {
      color: var(--text-tertiary);
      font-size: var(--text-sm);
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: 1px solid var(--border-subtle);
    }

    /* ── History Section ───────────────────────────── */
    .history-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-3);
    }

    .search-bar {
      position: relative;
      display: flex;
      align-items: center;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 0 var(--space-3);
      height: 36px;
      width: 240px;
      background: var(--surface);
      transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
      box-shadow: var(--shadow-xs);

      &:focus-within {
        border-color: var(--primary);
        box-shadow: var(--shadow-glow);
      }

      input {
        border: none;
        background: transparent;
        outline: none;
        padding: 0 var(--space-2);
        width: 100%;
        font-size: var(--text-sm);
        color: var(--text-primary);
        font-family: var(--font-sans);

        &::placeholder { color: var(--text-tertiary); }
      }
    }

    .search-icon { color: var(--text-tertiary); font-size: 18px; width: 18px; height: 18px; }

    .filters-section {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-6);
      background: var(--surface-alt);
      border-bottom: 1px solid var(--border-subtle);
      flex-wrap: wrap;
    }

    .filter-group {
      display: flex;
      align-items: center;
      gap: var(--space-2);

      label {
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        color: var(--text-tertiary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    }

    .filter-select {
      padding: 4px var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--text-primary);
      font-size: var(--text-xs);
      font-family: var(--font-sans);
      height: 30px;
      transition: border-color var(--transition-fast);

      &:focus { outline: none; border-color: var(--primary); }
    }

    .btn-text {
      background: none;
      border: none;
      color: var(--primary);
      font-size: var(--text-xs);
      font-weight: var(--weight-medium);
      cursor: pointer;
      padding: 4px var(--space-2);
      border-radius: var(--radius-sm);
      transition: all var(--transition-fast);

      &:hover { background: var(--primary-50); }
    }

    .history-table { width: 100%; }

    .actions-col { width: 80px; text-align: right; }
    .table-actions { display: flex; justify-content: flex-end; gap: 4px; }

    .action-btn {
      color: var(--text-tertiary);
      width: 32px; height: 32px;
      transition: all var(--transition-fast);
      border-radius: var(--radius-md);

      &:hover { color: var(--primary); background: var(--primary-50); }
    }

    .delete-btn:hover { color: var(--error) !important; background: var(--error-light) !important; }

    .loading-state {
      padding: var(--space-12);
      text-align: center;
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }

    .font-medium { font-weight: var(--weight-medium); }
    .text-primary-color { color: var(--text-primary); }
    .text-tertiary { color: var(--text-tertiary); font-size: var(--text-sm); font-style: italic; }

    .line-badge {
      font-size: var(--text-sm);
      color: var(--text-primary);
    }

    /* ── Mat Table Overrides ───────────────────────── */
    ::ng-deep .tpms-table {
      background: transparent;

      .mat-mdc-header-row {
        background: var(--surface-alt);
        border-bottom: 1px solid var(--border);
      }

      .mat-mdc-header-cell {
        color: var(--text-tertiary);
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        border-bottom-color: var(--border);
        background: var(--surface-alt);
      }

      .mat-mdc-row {
        background: var(--surface);
        border-bottom: 1px solid var(--border-subtle);
        transition: background var(--transition-fast);

        &:hover { background: var(--surface-alt); }
        &:last-child { border-bottom: none; }
      }

      .mat-mdc-cell {
        color: var(--text-primary);
        font-size: var(--text-sm);
        border-bottom-color: var(--border-subtle);
      }
    }

    /* ── Dark Mode ──────────────────────────────────── */
    :host-context([data-theme="dark"]) {
      .warning-alert { border-color: rgba(245, 158, 11, 0.2); }
    }

    @keyframes fadeSlideUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `]
})
export class QualityComponent implements OnInit {
  private fb = inject(FormBuilder);
  private dialog = inject(MatDialog);
  private qualityService = inject(QualityService);
  private productService = inject(ProductService);
  private lineService = inject(LineService);

  qualityForm!: FormGroup;
  saving = false;
  editingId: string | null = null;

  noStandardStrengthWarning = false;
  currentResult: 'PASS' | 'FAIL' | null = null;

  // Master Data
  activeProducts: Product[] = [];
  activeLines: Line[] = [];
  linesMap = new Map<string, Line>();

  // History Data
  history: QualityTest[] = [];
  filteredHistory: QualityTest[] = [];
  dataSource = new MatTableDataSource<QualityTest>();
  loadingHistory = true;
  searchTerm = '';
  historyColumns: string[] = ['date', 'product', 'line', 'sample', 'testDate', 'strength', 'standardStrength', 'result', 'actions'];

  // Filters
  dateFilter = '';
  productFilter = '';
  lineFilter = '';
  resultFilter = '';

  get activeFilters(): string[] {
    const filters: string[] = [];
    if (this.dateFilter) filters.push('date');
    if (this.productFilter) filters.push('product');
    if (this.lineFilter) filters.push('line');
    if (this.resultFilter) filters.push('result');
    return filters;
  }

  ngOnInit(): void {
    this.initForm();
    this.loadMasterData();
  }

  private initForm(): void {
    this.qualityForm = this.fb.group({
      date: [new Date(), Validators.required],
      productId: ['', Validators.required],
      lineId: ['', Validators.required],
      sample: ['', [Validators.required, Validators.maxLength(100)]],
      testDate: [new Date(), Validators.required],
      strength: [null, [Validators.required, Validators.min(0)]],
      standardStrength: [{value: null, disabled: true}]
    });
  }

  isInvalid(controlName: string): boolean {
    const control = this.qualityForm.get(controlName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  onProductChange(): void {
    const productId = this.qualityForm.get('productId')?.value;
    this.qualityForm.get('standardStrength')?.setValue(null);
    this.noStandardStrengthWarning = false;
    this.currentResult = null;

    if (productId) {
      const product = this.activeProducts.find(p => p.id === productId);
      if (product) {
        if (product.standardStrength && product.standardStrength > 0) {
          this.qualityForm.get('standardStrength')?.setValue(product.standardStrength);
          this.recalculateResult();
        } else {
          this.noStandardStrengthWarning = true;
        }
      }
    }
  }

  onStrengthChange(): void {
    this.recalculateResult();
  }

  private recalculateResult(): void {
    const strength = this.qualityForm.get('strength')?.value;
    const standardStrength = this.qualityForm.get('standardStrength')?.value;

    if (strength !== null && strength !== undefined && standardStrength !== null && standardStrength !== undefined) {
      this.currentResult = this.qualityService.calculateResult(strength, standardStrength);
    } else {
      this.currentResult = null;
    }
  }

  saveQualityTest(): void {
    if (this.qualityForm.invalid || this.noStandardStrengthWarning) {
      this.qualityForm.markAllAsTouched();
      return;
    }

    this.saving = true;
    const formValue = this.qualityForm.getRawValue();
    const productId = formValue.productId;
    const product = this.activeProducts.find(p => p.id === productId);

    if (!product) {
      this.saving = false;
      return;
    }

    const lineId = formValue.lineId;
    const line = this.linesMap.get(lineId);

    const result = this.qualityService.calculateResult(formValue.strength, formValue.standardStrength);

    const qualityTest: QualityTest = {
      id: this.editingId || this.generateId(),
      date: this.formatDate(formValue.date),
      productId: productId,
      productName: product.name,
      lineId: lineId,
      lineName: line?.name ?? '',
      sample: formValue.sample.trim(),
      testDate: this.formatDate(formValue.testDate),
      strength: formValue.strength,
      standardStrength: formValue.standardStrength,
      result: result,
      createdAt: this.editingId ? this.history.find(h => h.id === this.editingId)?.createdAt || new Date().toISOString() : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const save$ = this.editingId 
      ? this.qualityService.update(qualityTest)
      : this.qualityService.create(qualityTest);

    save$.subscribe({
      next: () => {
        this.saving = false;
        this.editingId = null;
        this.clearForm();
        this.loadHistory();
      },
      error: (err) => {
        console.error('Error saving quality test:', err);
        this.saving = false;
      }
    });
  }

  editRecord(record: QualityTest): void {
    this.editingId = record.id;
    this.qualityForm.patchValue({
      date: new Date(record.date),
      productId: record.productId,
      lineId: record.lineId ?? '',
      sample: record.sample,
      testDate: new Date(record.testDate),
      strength: record.strength,
      standardStrength: record.standardStrength
    });
    this.noStandardStrengthWarning = false;
    this.recalculateResult();
    // Scroll to form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteRecord(record: QualityTest): void {
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Delete Quality Test?',
        message: 'Are you sure you want to delete this quality test?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        variant: 'danger'
      }
    });

    dialogRef.afterClosed().subscribe(confirmed => {
      if (confirmed) {
        this.qualityService.delete(record.id).subscribe({
          next: () => {
            this.loadHistory();
          },
          error: (err) => {
            console.error('Error deleting quality test:', err);
          }
        });
      }
    });
  }

  viewDetails(record: QualityTest): void {
    this.dialog.open(QualityDetailsDialogComponent, {
      data: { record }
    });
  }

  confirmClear(): void {
    if (this.qualityForm.dirty) {
      const dialogRef = this.dialog.open(ConfirmDialogComponent, {
        data: {
          title: 'Clear quality test?',
          message: 'All unsaved data will be lost.',
          confirmText: 'Clear',
          cancelText: 'Cancel',
          variant: 'warning'
        }
      });

      dialogRef.afterClosed().subscribe(confirmed => {
        if (confirmed) {
          this.clearForm();
        }
      });
    } else {
      this.clearForm();
    }
  }

  clearForm(): void {
    this.editingId = null;
    this.qualityForm.reset({
      date: new Date(),
      productId: '',
      lineId: '',
      sample: '',
      testDate: new Date(),
      strength: null,
      standardStrength: null
    });
    this.qualityForm.markAsPristine();
    this.noStandardStrengthWarning = false;
    this.currentResult = null;
  }

  applyFilter(): void {
    this.filteredHistory = this.history.filter(record => {
      // Search filter — also matches line name
      const searchLower = this.searchTerm.toLowerCase();
      const lineName = record.lineName ?? this.linesMap.get(record.lineId ?? '')?.name ?? '';
      const matchesSearch = !this.searchTerm || 
        record.productName.toLowerCase().includes(searchLower) ||
        record.sample.toLowerCase().includes(searchLower) ||
        record.result.toLowerCase().includes(searchLower) ||
        lineName.toLowerCase().includes(searchLower);

      // Date filter
      let matchesDate = true;
      if (this.dateFilter) {
        const recordDate = new Date(record.date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        if (this.dateFilter === 'today') {
          const testDate = new Date(recordDate);
          testDate.setHours(0, 0, 0, 0);
          matchesDate = testDate.getTime() === today.getTime();
        } else if (this.dateFilter === 'week') {
          const weekAgo = new Date(today);
          weekAgo.setDate(weekAgo.getDate() - 7);
          matchesDate = recordDate >= weekAgo;
        } else if (this.dateFilter === 'month') {
          const monthAgo = new Date(today);
          monthAgo.setMonth(monthAgo.getMonth() - 1);
          matchesDate = recordDate >= monthAgo;
        }
      }

      // Product filter
      const matchesProduct = !this.productFilter || record.productId === this.productFilter;

      // Line filter
      const matchesLine = !this.lineFilter || record.lineId === this.lineFilter;

      // Result filter
      const matchesResult = !this.resultFilter || record.result === this.resultFilter;

      return matchesSearch && matchesDate && matchesProduct && matchesLine && matchesResult;
    });

    this.dataSource.data = this.filteredHistory;
  }

  clearFilters(): void {
    this.dateFilter = '';
    this.productFilter = '';
    this.lineFilter = '';
    this.resultFilter = '';
    this.applyFilter();
  }

  sortData(sort: Sort): void {
    if (!sort.active || sort.direction === '') {
      this.filteredHistory = [...this.history];
      this.applyFilter();
      return;
    }

    this.filteredHistory = this.filteredHistory.sort((a, b) => {
      const isAsc = sort.direction === 'asc';
      let valueA = a[sort.active as keyof QualityTest];
      let valueB = b[sort.active as keyof QualityTest];

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return this.compareStrings(valueA, valueB, isAsc);
      }
      if (typeof valueA === 'number' && typeof valueB === 'number') {
        return this.compareNumbers(valueA, valueB, isAsc);
      }
      return 0;
    });

    this.dataSource.data = this.filteredHistory;
  }

  private compareStrings(a: string, b: string, isAsc: boolean): number {
    return (a.toLowerCase() < b.toLowerCase() ? -1 : 1) * (isAsc ? 1 : -1);
  }

  private compareNumbers(a: number, b: number, isAsc: boolean): number {
    return (a - b) * (isAsc ? 1 : -1);
  }

  private loadMasterData(): void {
    forkJoin([
      this.productService.getAll(),
      this.lineService.getAll()
    ]).subscribe({
      next: ([products, lines]) => {
        this.activeProducts = products.filter(p => p.active);
        this.activeLines = lines.filter(l => l.active);
        lines.forEach(l => this.linesMap.set(l.id, l));
        this.loadHistory();
      },
      error: (err) => {
        console.error('Error loading master data:', err);
        this.loadHistory();
      }
    });
  }

  private loadHistory(): void {
    this.loadingHistory = true;
    this.qualityService.getAll().subscribe({
      next: (tests) => {
        this.history = tests.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        this.applyFilter();
        this.loadingHistory = false;
      },
      error: (err) => {
        console.error('Error loading quality tests:', err);
        this.loadingHistory = false;
      }
    });
  }

  private formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  private generateId(): string {
    return `quality_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
