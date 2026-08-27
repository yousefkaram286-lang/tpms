import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators, FormsModule } from '@angular/forms';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { MaterialsDetailsDialogComponent } from './materials-details-dialog.component';
import { MaterialsEditDialogComponent } from './materials-edit-dialog.component';

import { MaterialsService } from '../../core/services/materials.service';
import { ProductService } from '../../core/services/product.service';
import { LineService } from '../../core/services/line.service';
import { ShiftService } from '../../core/services/shift.service';
import { RecipeService } from '../../core/services/recipe.service';
import { UnitCostService } from '../../core/services/unit-cost.service';
import { MaterialService } from '../../core/services/material.service';

import { MaterialRecord, MaterialTransactionItem } from '../../core/models/material-record.model';
import { Product } from '../../core/models/product.model';
import { Line } from '../../core/models/line.model';
import { Shift } from '../../core/models/shift.model';
import { Recipe } from '../../core/models/recipe.model';
import { UnitCost } from '../../core/models/unit-cost.model';
import { Material } from '../../core/models/material.model';

@Component({
  selector: 'app-materials',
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
    MatDialogModule,
    PageHeaderComponent, 
    EmptyStateComponent
  ],
  template: `
    <div class="materials-container">
      <app-page-header
        title="Materials"
        subtitle="Record actual material usage and compare with recipe values"
        icon="inventory_2"
      ></app-page-header>

      <div class="materials-content">
        <!-- Entry Form Section -->
        <div class="card entry-card">
          <div class="card-header">
            <h3>Material Entry</h3>
          </div>
          
          <form [formGroup]="materialsForm" class="card-body tpms-form">
            <div class="form-row header-row">
              <div class="form-group">
                <label>Date *</label>
                <div class="date-input-wrapper">
                  <input matInput [matDatepicker]="picker" formControlName="date" class="form-control" [class.is-invalid]="isInvalid('date')">
                  <mat-datepicker-toggle matIconSuffix [for]="picker"></mat-datepicker-toggle>
                  <mat-datepicker #picker></mat-datepicker>
                </div>
                <div class="invalid-feedback" *ngIf="isInvalid('date')">Date is required.</div>
              </div>

              <div class="form-group">
                <label>Shift *</label>
                <select formControlName="shiftId" class="form-control" [class.is-invalid]="isInvalid('shiftId')">
                  <option value="" disabled>Select Shift</option>
                  <option *ngFor="let shift of activeShifts" [value]="shift.id">{{ shift.name }}</option>
                </select>
                <div class="invalid-feedback" *ngIf="isInvalid('shiftId')">Shift is required.</div>
              </div>

              <div class="form-group">
                <label>Line *</label>
                <select formControlName="lineId" class="form-control" [class.is-invalid]="isInvalid('lineId')">
                  <option value="" disabled>Select Line</option>
                  <option *ngFor="let line of activeLines" [value]="line.id">{{ line.name }}</option>
                </select>
                <div class="invalid-feedback" *ngIf="isInvalid('lineId')">Line is required.</div>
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
                <label>Mix Count *</label>
                <input type="number" formControlName="mixCount" class="form-control" (input)="onMixCountChange()" [class.is-invalid]="isInvalid('mixCount')" min="1">
                <div class="invalid-feedback" *ngIf="isInvalid('mixCount')">Mix Count is required and must be > 0.</div>
              </div>

              <div class="form-group">
                <label>Operator *</label>
                <input type="text" formControlName="operator" class="form-control" [class.is-invalid]="isInvalid('operator')" placeholder="Operator name">
                <div class="invalid-feedback" *ngIf="isInvalid('operator')">Operator is required.</div>
              </div>
            </div>

            <!-- Warnings -->
            <div class="warning-alert mt-4" *ngIf="noRecipeWarning">
              <mat-icon>warning</mat-icon>
              <span>No recipe is configured for this product. Please configure a recipe in Settings before recording materials.</span>
            </div>
            
            <div class="warning-alert mt-2" *ngIf="missingCostsWarning">
              <mat-icon>warning</mat-icon>
              <span>Cannot calculate material cost. No unit cost configured for some materials.</span>
            </div>

            <hr class="divider">

            <!-- Recipe Materials Table -->
            <div class="recipe-section" *ngIf="materials.length > 0">
              <h4 class="section-title">Recipe Details</h4>
              <div class="table-responsive">
                <table class="tpms-table materials-input-table">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Unit</th>
                      <th>Recipe / Mix</th>
                      <th>Theoretical</th>
                      <th>Actual *</th>
                      <th>Variance</th>
                      <th>Unit Cost</th>
                      <th>Material Cost</th>
                    </tr>
                  </thead>
                  <tbody formArrayName="materials">
                    <tr *ngFor="let item of materials.controls; let i = index" [formGroupName]="i">
                      <td><span class="font-medium">{{ item.get('material')?.value }}</span></td>
                      <td>{{ item.get('unit')?.value }}</td>
                      <td>{{ item.get('recipePerMix')?.value }}</td>
                      <td>{{ item.get('theoreticalQuantity')?.value }}</td>
                      <td>
                        <input type="number" formControlName="actualQuantity" class="form-control actual-input" (input)="onActualChange(i)" [class.is-invalid]="item.get('actualQuantity')?.invalid && item.get('actualQuantity')?.touched" min="0">
                      </td>
                      <td>
                        <span class="variance-badge" [ngClass]="getVarianceClass(item.get('variance')?.value)">
                          {{ (item.get('variance')?.value > 0 ? '+' : '') + item.get('variance')?.value }}
                        </span>
                      </td>
                      <td>{{ item.get('unitCost')?.value | number:'1.2-2' }}</td>
                      <td>{{ item.get('totalCost')?.value | number:'1.2-2' }}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colspan="7" class="text-right font-medium">Total Material Cost:</td>
                      <td class="font-bold text-lg text-primary">{{ getTotalCost() | number:'1.2-2' }}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div class="form-actions">
              <button type="button" class="btn-secondary" (click)="confirmClear()">Clear</button>
              <button type="button" class="btn-primary" (click)="saveMaterials()" [disabled]="materialsForm.invalid || saving || noRecipeWarning || missingCostsWarning || materials.length === 0">
                {{ saving ? 'Saving...' : 'Save Materials' }}
              </button>
            </div>
          </form>
        </div>

        <!-- History Section -->
        <div class="card history-card">
          <div class="card-header history-header">
            <h3>Materials History</h3>
            <div class="history-actions">
              <div class="search-bar">
                <mat-icon class="search-icon">search</mat-icon>
                <input type="text" placeholder="Search materials..." [(ngModel)]="searchTerm" (ngModelChange)="applyFilter()">
              </div>
            </div>
          </div>
          
          <div class="card-body p-0">
            <div *ngIf="loadingHistory" class="loading-state">Loading history...</div>
            
            <app-empty-state
              *ngIf="!loadingHistory && !filteredHistory.length"
              icon="inventory_2"
              title="No material records yet."
              description="Start by recording your first material transaction."
              variant="neutral"
            ></app-empty-state>

            <div class="table-responsive" *ngIf="!loadingHistory && filteredHistory.length > 0">
              <table mat-table [dataSource]="filteredHistory" class="tpms-table history-table">
                <ng-container matColumnDef="date">
                  <th mat-header-cell *matHeaderCellDef> Date </th>
                  <td mat-cell *matCellDef="let element"> {{element.date | date:'shortDate'}} </td>
                </ng-container>

                <ng-container matColumnDef="product">
                  <th mat-header-cell *matHeaderCellDef> Product </th>
                  <td mat-cell *matCellDef="let element"> <span class="font-medium text-primary">{{getProductName(element.productId)}}</span> </td>
                </ng-container>

                <ng-container matColumnDef="shift">
                  <th mat-header-cell *matHeaderCellDef> Shift </th>
                  <td mat-cell *matCellDef="let element"> {{getShiftName(element.shiftId)}} </td>
                </ng-container>

                <ng-container matColumnDef="line">
                  <th mat-header-cell *matHeaderCellDef> Line </th>
                  <td mat-cell *matCellDef="let element"> {{getLineName(element.lineId)}} </td>
                </ng-container>

                <ng-container matColumnDef="mixCount">
                  <th mat-header-cell *matHeaderCellDef> Mixes </th>
                  <td mat-cell *matCellDef="let element"> {{element.mixCount}} </td>
                </ng-container>

                <ng-container matColumnDef="totalCost">
                  <th mat-header-cell *matHeaderCellDef> Total Cost </th>
                  <td mat-cell *matCellDef="let element"> 
                    <span class="cost-badge">{{element.totalCost | number:'1.2-2'}}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="operator">
                  <th mat-header-cell *matHeaderCellDef> Operator </th>
                  <td mat-cell *matCellDef="let element"> {{element.operator}} </td>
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

    .materials-container {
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
    .mt-2 { margin-top: var(--space-2) !important; }
    .mt-4 { margin-top: var(--space-4) !important; }
    .text-right { text-align: right !important; }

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

    .divider {
      border: 0;
      border-top: 1px solid var(--border-subtle);
      margin: var(--space-2) 0;
    }

    .section-title {
      margin-top: 0;
      margin-bottom: var(--space-3);
      font-size: var(--text-sm);
      font-weight: var(--weight-medium);
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    /* ── Materials Input Table ─────────────────────── */
    .materials-input-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--text-sm);

      th {
        background: var(--surface-alt);
        text-align: left;
        padding: var(--space-3);
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        color: var(--text-tertiary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        border-bottom: 1px solid var(--border);
      }

      td {
        padding: var(--space-3);
        border-bottom: 1px solid var(--border-subtle);
        vertical-align: middle;
        color: var(--text-primary);
      }

      tr:last-child td { border-bottom: none; }

      tr:hover td { background: var(--surface-alt); }
    }

    .actual-input {
      width: 100px;
      padding: 6px var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: var(--text-sm);

      &:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: var(--shadow-glow);
      }
    }

    .variance-badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: var(--radius-full);
      font-weight: var(--weight-medium);
      font-size: 12px;
    }

    .variance-positive { background: var(--error-light); color: var(--error-dark); }
    .variance-negative { background: var(--success-light); color: var(--success-dark); }
    .variance-zero { background: var(--surface-alt); color: var(--text-secondary); }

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

    .history-table { width: 100%; }

    .cost-badge {
      background: var(--primary-50);
      color: var(--primary);
      padding: 3px 10px;
      border-radius: var(--radius-full);
      font-weight: var(--weight-medium);
      font-size: 12px;
    }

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

    /* ── Dark Mode Overrides ──────────────────────── */
    :host-context([data-theme="dark"]) {
      .cost-badge { background: rgba(99, 102, 241, 0.15); }
      .warning-alert { border-color: rgba(245, 158, 11, 0.2); }
    }

    @keyframes fadeSlideUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `]
})
export class MaterialsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private dialog = inject(MatDialog);
  private materialsService = inject(MaterialsService);
  private productService = inject(ProductService);
  private lineService = inject(LineService);
  private shiftService = inject(ShiftService);
  private recipeService = inject(RecipeService);
  private unitCostService = inject(UnitCostService);
  private materialService = inject(MaterialService);

  materialsForm!: FormGroup;
  saving = false;

  noRecipeWarning = false;
  missingCostsWarning = false;

  // Master Data
  activeProducts: Product[] = [];
  activeLines: Line[] = [];
  activeShifts: Shift[] = [];
  unitCosts: UnitCost[] = [];
  activeMaterials: Material[] = [];
  
  // Maps for history resolution
  productsMap = new Map<string, Product>();
  linesMap = new Map<string, Line>();
  shiftsMap = new Map<string, Shift>();

  // History Data
  history: MaterialRecord[] = [];
  filteredHistory: MaterialRecord[] = [];
  loadingHistory = true;
  searchTerm = '';
  historyColumns: string[] = ['date', 'product', 'shift', 'line', 'mixCount', 'totalCost', 'operator', 'actions'];

  ngOnInit(): void {
    this.initForm();
    this.loadMasterData();
  }

  private initForm(): void {
    this.materialsForm = this.fb.group({
      date: [new Date(), Validators.required],
      shiftId: ['', Validators.required],
      lineId: ['', Validators.required],
      productId: ['', Validators.required],
      mixCount: [null, [Validators.required, Validators.min(1)]],
      operator: ['', Validators.required],
      notes: [''],
      materials: this.fb.array([])
    });
  }

  get materials(): FormArray {
    return this.materialsForm.get('materials') as FormArray;
  }

  isInvalid(controlName: string): boolean {
    const control = this.materialsForm.get(controlName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  private loadMasterData(): void {
    this.loadingHistory = true;

    // Load active products
    this.productService.getAll().subscribe(products => {
      this.activeProducts = products.filter(p => p.active);
      products.forEach(p => this.productsMap.set(p.id, p));
      this.checkMasterDataLoaded();
    });

    // Load active lines
    this.lineService.getAll().subscribe(lines => {
      this.activeLines = lines.filter(l => l.active);
      lines.forEach(l => this.linesMap.set(l.id, l));
      this.checkMasterDataLoaded();
    });

    // Load active shifts
    this.shiftService.getAll().subscribe(shifts => {
      this.activeShifts = shifts.filter(s => s.active);
      shifts.forEach(s => this.shiftsMap.set(s.id, s));
      this.checkMasterDataLoaded();
    });

    // Load unit costs
    this.unitCostService.getAll().subscribe(costs => {
      this.unitCosts = costs;
      this.checkMasterDataLoaded();
    });

    // Load active materials
    this.materialService.getAll().subscribe(materials => {
      this.activeMaterials = materials.filter(m => m.active);
      this.checkMasterDataLoaded();
    });
  }

  private checkMasterDataLoaded(): void {
    if (this.productsMap.size >= 0 && this.linesMap.size >= 0 && this.shiftsMap.size >= 0 && this.unitCosts.length >= 0 && this.activeMaterials.length >= 0) {
      this.loadHistory();
    }
  }

  private loadHistory(): void {
    this.materialsService.getAll().subscribe({
      next: (data) => {
        this.history = data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        this.applyFilter();
        this.loadingHistory = false;
      },
      error: (err) => {
        console.error('Failed to load history', err);
        this.loadingHistory = false;
      }
    });
  }

  getProductName(id: string): string { return this.productsMap.get(id)?.name || 'Unknown'; }
  getLineName(id: string): string { return this.linesMap.get(id)?.name || 'Unknown'; }
  getShiftName(id: string): string { return this.shiftsMap.get(id)?.name || 'Unknown'; }

  onProductChange(): void {
    const productId = this.materialsForm.get('productId')?.value;
    if (!productId) return;

    this.materials.clear();
    this.noRecipeWarning = false;
    this.missingCostsWarning = false;

    this.recipeService.getByProduct(productId).subscribe(recipes => {
      if (!recipes || recipes.length === 0) {
        this.noRecipeWarning = true;
        return;
      }
      const recipe = recipes[0];
      this.populateMaterialsFromRecipe(recipe);
    });
  }

  private populateMaterialsFromRecipe(recipe: Recipe): void {
    const mixCount = this.materialsForm.get('mixCount')?.value || 0;
    
    const tryAddMaterial = (materialId: string, materialName: string, recipeVal: number | undefined) => {
      if (recipeVal && recipeVal > 0) {
        const costConfig = this.unitCosts.find(c => c.materialId === materialId);
        if (!costConfig) {
          this.missingCostsWarning = true;
          // We will still add the row but with cost 0, the warning will block save
        }
        
        const uCost = costConfig ? costConfig.unitCost : 0;
        const matDef = this.activeMaterials.find(m => m.id === materialId);
        const unit = costConfig ? costConfig.unit : (matDef ? matDef.unit : 'kg');

        const theo = this.materialsService.calculateTheoretical(recipeVal, mixCount);

        const group = this.fb.group({
          materialId: [materialId],
          material: [materialName], // Keep the old control name for the template binding for now
          materialName: [materialName],
          unit: [unit],
          recipePerMix: [recipeVal],
          theoreticalQuantity: [theo],
          actualQuantity: [null, [Validators.required, Validators.min(0)]],
          variance: [0],
          unitCost: [uCost],
          totalCost: [0]
        });
        
        this.materials.push(group);
      }
    };

    if (recipe.items) {
      recipe.items.forEach(item => {
        const matDef = this.activeMaterials.find(m => m.id === item.materialId);
        if (matDef) {
          tryAddMaterial(item.materialId, matDef.name, item.quantity);
        }
      });
    }
  }

  onMixCountChange(): void {
    const mixCount = this.materialsForm.get('mixCount')?.value || 0;
    
    // Recalculate theoretical for all rows
    this.materials.controls.forEach(ctrl => {
      const recipeVal = ctrl.get('recipePerMix')?.value || 0;
      const theo = this.materialsService.calculateTheoretical(recipeVal, mixCount);
      ctrl.get('theoreticalQuantity')?.setValue(theo);
      
      // Also update variance
      const actual = ctrl.get('actualQuantity')?.value;
      if (actual !== null && actual !== undefined) {
        const variance = this.materialsService.calculateVariance(actual, theo);
        ctrl.get('variance')?.setValue(variance);
      }
    });
  }

  onActualChange(index: number): void {
    const row = this.materials.at(index);
    const actual = row.get('actualQuantity')?.value || 0;
    const theo = row.get('theoreticalQuantity')?.value || 0;
    const uCost = row.get('unitCost')?.value || 0;

    const variance = this.materialsService.calculateVariance(actual, theo);
    const cost = this.materialsService.calculateMaterialCost(actual, uCost);

    row.get('variance')?.setValue(variance);
    row.get('totalCost')?.setValue(cost);
  }

  getVarianceClass(variance: number): string {
    if (variance > 0) return 'variance-positive';
    if (variance < 0) return 'variance-negative';
    return 'variance-zero';
  }

  getTotalCost(): number {
    const costs = this.materials.controls.map(ctrl => ctrl.get('totalCost')?.value || 0);
    return this.materialsService.calculateTotalCost(costs);
  }

  applyFilter(): void {
    if (!this.searchTerm) {
      this.filteredHistory = [...this.history];
      return;
    }
    
    const term = this.searchTerm.toLowerCase();
    this.filteredHistory = this.history.filter(record => 
      this.getProductName(record.productId).toLowerCase().includes(term) ||
      this.getLineName(record.lineId).toLowerCase().includes(term) ||
      this.getShiftName(record.shiftId).toLowerCase().includes(term) ||
      record.operator.toLowerCase().includes(term)
    );
  }

  confirmClear(): void {
    this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Clear material entry?',
        message: 'All unsaved data will be lost.',
        confirmText: 'Clear',
        cancelText: 'Cancel',
        variant: 'warning'
      }
    }).afterClosed().subscribe(confirm => {
      if (confirm) {
        this.resetForm();
      }
    });
  }

  resetForm(): void {
    this.materialsForm.reset();
    this.materialsForm.get('date')?.setValue(new Date());
    this.materialsForm.get('shiftId')?.setValue('');
    this.materialsForm.get('lineId')?.setValue('');
    this.materialsForm.get('productId')?.setValue('');
    this.materials.clear();
    this.noRecipeWarning = false;
    this.missingCostsWarning = false;
  }

  saveMaterials(): void {
    if (this.materialsForm.invalid || this.noRecipeWarning || this.missingCostsWarning) {
      this.materialsForm.markAllAsTouched();
      return;
    }

    this.saving = true;
    const formValue = this.materialsForm.value;

    const materialsArray: MaterialTransactionItem[] = this.materials.controls.map(c => c.getRawValue());

    const record: MaterialRecord = {
      id: crypto.randomUUID(),
      date: formValue.date.toISOString(),
      shiftId: formValue.shiftId,
      lineId: formValue.lineId,
      productId: formValue.productId,
      mixCount: formValue.mixCount,
      operator: formValue.operator.trim(),
      notes: formValue.notes,
      materials: materialsArray,
      totalCost: this.getTotalCost(),
      createdAt: new Date().toISOString()
    };

    this.materialsService.create(record).subscribe({
      next: () => {
        this.saving = false;
        this.resetForm();
        this.loadHistory();
      },
      error: (err) => {
        console.error(err);
        this.saving = false;
      }
    });
  }

  deleteRecord(record: MaterialRecord): void {
    this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Delete Material Transaction?',
        message: 'Are you sure you want to delete this material record?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        variant: 'danger'
      }
    }).afterClosed().subscribe(confirm => {
      if (confirm) {
        this.materialsService.delete(record.id).subscribe(() => this.loadHistory());
      }
    });
  }

  viewDetails(record: MaterialRecord): void {
    this.dialog.open(MaterialsDetailsDialogComponent, {
      width: '700px',
      data: {
        record,
        productName: this.getProductName(record.productId),
        lineName: this.getLineName(record.lineId),
        shiftName: this.getShiftName(record.shiftId)
      }
    });
  }

  editRecord(record: MaterialRecord): void {
    this.dialog.open(MaterialsEditDialogComponent, {
      width: '800px',
      data: {
        record,
        productName: this.getProductName(record.productId)
      }
    }).afterClosed().subscribe(updated => {
      if (updated) {
        this.loadHistory();
      }
    });
  }
}
