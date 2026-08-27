import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { QualityTest } from '../../core/models/quality-test.model';

@Component({
  selector: 'app-quality-details-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, StatusBadgeComponent],
  template: `
    <h2 mat-dialog-title>Quality Test Details</h2>
    <mat-dialog-content>
      <div class="details-grid">
        <div class="detail-item">
          <span class="detail-label">Product:</span>
          <span class="detail-value font-medium text-primary">{{ data.record.productName }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Production Line:</span>
          <span class="detail-value">{{ data.record.lineName || 'Not specified' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Sample:</span>
          <span class="detail-value">{{ data.record.sample }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Date:</span>
          <span class="detail-value">{{ data.record.date | date:'shortDate' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Test Date:</span>
          <span class="detail-value">{{ data.record.testDate | date:'shortDate' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Standard Strength:</span>
          <span class="detail-value font-medium">{{ data.record.standardStrength }} MPa</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Actual Strength:</span>
          <span class="detail-value font-medium">{{ data.record.strength }} MPa</span>
        </div>
        <div class="detail-item result-item">
          <span class="detail-label">Result:</span>
          <div class="detail-value">
            <app-status-badge 
              [label]="data.record.result" 
              [variant]="data.record.result === 'PASS' ? 'success' : 'error'"
              [icon]="data.record.result === 'PASS' ? 'check_circle' : 'cancel'"
              size="lg">
            </app-status-badge>
          </div>
        </div>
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
      gap: var(--space-4);
      margin-bottom: var(--space-5);
      background: var(--surface-alt);
      padding: var(--space-5);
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
      margin-top: 4px;
    }

    .result-item {
      grid-column: span 2;
    }

    .font-medium {
      font-weight: var(--weight-medium);
    }

    .text-primary {
      color: var(--text-primary);
    }
  `]
})
export class QualityDetailsDialogComponent {
  constructor(
    @Inject(MAT_DIALOG_DATA) public data: {
      record: QualityTest;
    }
  ) {}
}
