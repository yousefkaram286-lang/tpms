import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MaterialRecord, MaterialTransactionItem } from '../../core/models/material-record.model';
import { MaterialsService } from '../../core/services/materials.service';

@Component({
  selector: 'app-materials-edit-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>Edit Materials Transaction</h2>
    <mat-dialog-content>
      
      <div class="info-banner">
        Note: You are editing historical actual values. Costs and variance will recalculate based on the historical unit costs from the time this record was created.
      </div>

      <div class="details-grid mt-3">
        <div class="detail-item">
          <span class="detail-label">Product:</span>
          <span class="detail-value font-medium text-primary">{{ data.productName }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Mix Count:</span>
          <span class="detail-value">{{ data.record.mixCount }}</span>
        </div>
      </div>

      <form [formGroup]="editForm" class="mt-4">
        <div class="table-responsive">
          <table class="tpms-table edit-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Theoretical</th>
                <th>Actual *</th>
                <th>Variance</th>
                <th>Cost (Historical)</th>
              </tr>
            </thead>
            <tbody formArrayName="materials">
              <tr *ngFor="let item of materials.controls; let i = index" [formGroupName]="i">
                <td><span class="font-medium">{{ item.get('materialName')?.value || item.get('material')?.value }}</span></td>
                <td>{{ item.get('theoreticalQuantity')?.value }} {{ item.get('unit')?.value }}</td>
                <td>
                  <input type="number" formControlName="actualQuantity" class="form-control actual-input" (input)="onActualChange(i)" min="0"
                         [class.is-invalid]="item.get('actualQuantity')?.invalid && item.get('actualQuantity')?.touched">
                </td>
                <td>
                  <span class="variance-badge" [ngClass]="getVarianceClass(item.get('variance')?.value)">
                    {{ (item.get('variance')?.value > 0 ? '+' : '') + item.get('variance')?.value }}
                  </span>
                </td>
                <td>{{ item.get('totalCost')?.value | number:'1.2-2' }} (&#64;{{ item.get('unitCost')?.value }}/{{item.get('unit')?.value}})</td>
              </tr>
            </tbody>
          </table>
        </div>
      </form>

      <div class="total-section mt-4">
        <span class="total-label">Total Material Cost:</span>
        <span class="total-value">{{ getTotalCost() | number:'1.2-2' }}</span>
      </div>

    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button color="primary" (click)="save()" [disabled]="editForm.invalid">Save Changes</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .info-banner {
      background: var(--info-light);
      color: var(--accent-dark);
      padding: var(--space-3);
      border-radius: var(--radius-md);
      font-size: var(--text-sm);
      font-weight: var(--weight-medium);
    }
    
    .details-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-3);
      background: var(--surface-alt);
      padding: var(--space-3);
      border-radius: var(--radius-md);
    }

    .detail-item { display: flex; flex-direction: column; }
    .detail-label { font-size: var(--text-xs); color: var(--text-secondary); text-transform: uppercase; }
    .detail-value { font-size: var(--text-sm); color: var(--text-primary); margin-top: 2px; }

    .edit-table { width: 100%; border-collapse: collapse; }
    .edit-table th { background: var(--surface-alt); text-align: left; padding: var(--space-2) var(--space-3); font-size: var(--text-sm); font-weight: var(--weight-semibold); border-bottom: 1px solid var(--border); }
    .edit-table td { padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border-subtle); vertical-align: middle; }

    .actual-input { width: 90px; padding: 4px 8px; border: 1px solid var(--border); border-radius: var(--radius-md); }
    .actual-input:focus { outline: none; border-color: var(--accent); }
    .is-invalid { border-color: var(--error); }

    .variance-badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-weight: var(--weight-semibold); font-size: var(--text-xs); }
    .variance-positive { background: var(--error-light); color: var(--error-dark); }
    .variance-negative { background: var(--success-light); color: var(--success-dark); }
    .variance-zero { background: var(--surface-alt); color: var(--text-secondary); }

    .total-section { display: flex; justify-content: flex-end; align-items: center; gap: var(--space-3); padding-top: var(--space-3); border-top: 2px solid var(--border); }
    .total-label { font-weight: var(--weight-medium); color: var(--text-secondary); }
    .total-value { font-size: var(--text-xl); font-weight: var(--weight-bold); color: var(--primary); }

    .mt-3 { margin-top: var(--space-3); }
    .mt-4 { margin-top: var(--space-4); }
  `]
})
export class MaterialsEditDialogComponent implements OnInit {
  editForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private materialsService: MaterialsService,
    private dialogRef: MatDialogRef<MaterialsEditDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: {
      record: MaterialRecord;
      productName: string;
    }
  ) {}

  ngOnInit(): void {
    this.editForm = this.fb.group({
      materials: this.fb.array([])
    });
    this.populateForm();
  }

  get materials(): FormArray {
    return this.editForm.get('materials') as FormArray;
  }

  private populateForm(): void {
    this.data.record.materials.forEach((item: MaterialTransactionItem) => {
      this.materials.push(this.fb.group({
        materialId: [item.materialId],
        materialName: [item.materialName],
        material: [item.materialName], // Fallback if still using material
        unit: [item.unit],
        recipePerMix: [item.recipePerMix],
        theoreticalQuantity: [item.theoreticalQuantity],
        actualQuantity: [item.actualQuantity, [Validators.required, Validators.min(0)]],
        variance: [item.variance],
        unitCost: [item.unitCost],
        totalCost: [item.totalCost]
      }));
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

  save(): void {
    if (this.editForm.invalid) return;
    
    // Construct updated materials array
    const updatedMaterials: MaterialTransactionItem[] = this.materials.controls.map(c => c.getRawValue());
    
    const updatedRecord: MaterialRecord = {
      ...this.data.record,
      materials: updatedMaterials,
      totalCost: this.getTotalCost(),
      updatedAt: new Date().toISOString()
    };
    
    this.materialsService.update(updatedRecord).subscribe(() => {
      this.dialogRef.close(true);
    });
  }
}
