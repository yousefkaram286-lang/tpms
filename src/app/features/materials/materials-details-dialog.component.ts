import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MaterialRecord } from '../../core/models/material-record.model';

@Component({
  selector: 'app-materials-details-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatTableModule],
  template: `
    <h2 mat-dialog-title>Materials Transaction Details</h2>
    <mat-dialog-content>
      <div class="details-grid">
        <div class="detail-item">
          <span class="detail-label">Date:</span>
          <span class="detail-value">{{ data.record.date | date:'shortDate' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Product:</span>
          <span class="detail-value font-medium text-primary">{{ data.productName }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Shift:</span>
          <span class="detail-value">{{ data.shiftName }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Line:</span>
          <span class="detail-value">{{ data.lineName }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Mix Count:</span>
          <span class="detail-value">{{ data.record.mixCount }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Operator:</span>
          <span class="detail-value">{{ data.record.operator }}</span>
        </div>
      </div>

      <h3 class="section-subtitle">Materials Consumed</h3>
      
      <table mat-table [dataSource]="data.record.materials" class="tpms-table mt-3 mb-3 details-table">
        <ng-container matColumnDef="material">
          <th mat-header-cell *matHeaderCellDef> Material </th>
          <td mat-cell *matCellDef="let element"> <span class="font-medium">{{element.materialName || element.material}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="theoretical">
          <th mat-header-cell *matHeaderCellDef> Theoretical </th>
          <td mat-cell *matCellDef="let element"> {{element.theoreticalQuantity}} {{element.unit}} </td>
        </ng-container>

        <ng-container matColumnDef="actual">
          <th mat-header-cell *matHeaderCellDef> Actual </th>
          <td mat-cell *matCellDef="let element"> <span class="font-medium">{{element.actualQuantity}} {{element.unit}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="variance">
          <th mat-header-cell *matHeaderCellDef> Variance </th>
          <td mat-cell *matCellDef="let element"> 
            <span class="variance-badge" [ngClass]="getVarianceClass(element.variance)">
              {{ (element.variance > 0 ? '+' : '') + element.variance }} {{element.unit}}
            </span>
          </td>
        </ng-container>

        <ng-container matColumnDef="unitCost">
          <th mat-header-cell *matHeaderCellDef> Unit Cost </th>
          <td mat-cell *matCellDef="let element"> {{element.unitCost | number:'1.2-2'}} </td>
        </ng-container>

        <ng-container matColumnDef="cost">
          <th mat-header-cell *matHeaderCellDef> Cost </th>
          <td mat-cell *matCellDef="let element"> {{element.totalCost | number:'1.2-2'}} </td>
        </ng-container>

        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns;"></tr>
      </table>

      <div class="total-section">
        <span class="total-label">Total Material Cost:</span>
        <span class="total-value">{{ data.record.totalCost | number:'1.2-2' }}</span>
      </div>

    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .details-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-3);
      margin-bottom: var(--space-5);
      background: var(--surface-alt);
      padding: var(--space-4);
      border-radius: var(--radius-md);
    }

    .detail-item {
      display: flex;
      flex-direction: column;
    }

    .detail-label {
      font-size: var(--text-xs);
      color: var(--text-secondary);
      font-weight: var(--weight-medium);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .detail-value {
      font-size: var(--text-sm);
      color: var(--text-primary);
      margin-top: 2px;
    }

    .section-subtitle {
      font-size: var(--text-md);
      font-weight: var(--weight-semibold);
      color: var(--text-primary);
      margin-top: var(--space-4);
      margin-bottom: var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
      padding-bottom: var(--space-2);
    }

    .details-table {
      width: 100%;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      overflow: hidden;
    }

    .variance-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 12px;
      font-weight: var(--weight-semibold);
      font-size: var(--text-xs);
    }

    .variance-positive { background: var(--error-light); color: var(--error-dark); }
    .variance-negative { background: var(--success-light); color: var(--success-dark); }
    .variance-zero { background: var(--surface-alt); color: var(--text-secondary); }

    .total-section {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-4) 0 0;
    }

    .total-label {
      font-weight: var(--weight-medium);
      color: var(--text-secondary);
    }

    .total-value {
      font-size: var(--text-xl);
      font-weight: var(--weight-bold);
      color: var(--primary);
    }
    
    .mt-3 { margin-top: var(--space-3); }
    .mb-3 { margin-bottom: var(--space-3); }
  `]
})
export class MaterialsDetailsDialogComponent {
  columns: string[] = ['material', 'theoretical', 'actual', 'variance', 'unitCost', 'cost'];

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: {
      record: MaterialRecord;
      productName: string;
      lineName: string;
      shiftName: string;
    }
  ) {}

  getVarianceClass(variance: number): string {
    if (variance > 0) return 'variance-positive';
    if (variance < 0) return 'variance-negative';
    return 'variance-zero';
  }
}
