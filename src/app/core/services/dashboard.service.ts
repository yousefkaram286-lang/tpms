import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

import { ProductionService } from './production.service';
import { ProductionSessionService } from './production-session.service';
import { MaterialsService } from './materials.service';
import { QualityService } from './quality.service';
import { ProductService } from './product.service';
import { ShiftService } from './shift.service';
import { LineService } from './line.service';

import { Production } from '../models/production.model';
import { ProductionSession } from '../models/production-session.model';
import { MaterialRecord, MaterialTransactionItem } from '../models/material-record.model';
import { QualityTest } from '../models/quality-test.model';
import { Product } from '../models/product.model';
import { Shift } from '../models/shift.model';
import { Line } from '../models/line.model';

export type DatePreset = 'today' | 'last7' | 'last30' | 'thisMonth' | 'custom';

export interface DateRange {
  preset: DatePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  label: string;
}

export interface DashboardData {
  productions: Production[];
  sessions: ProductionSession[];
  materials: MaterialRecord[];
  qualityTests: QualityTest[];
  products: Product[];
  shifts: Shift[];
  lines: Line[];
}

export interface DashboardStats {
  totalProduction: number;
  totalMixes: number;
  qualitySamples: number;
  passRate: number;
  totalCost: number;
}

export interface ProductionTrendPoint {
  label: string;
  value: number;
}

export interface ProductBreakdown {
  productName: string;
  produced: number;
}

export interface MaterialAggregate {
  material: string;
  unit: string;
  theoreticalQuantity: number;
  actualQuantity: number;
  variance: number;
  totalCost: number;
}

export interface QualityTrendPoint {
  label: string;
  avgStrength: number;
  count: number;
}

export interface RecentActivity {
  type: 'production' | 'materials' | 'quality';
  icon: string;
  title: string;
  description: string;
  timestamp: Date;
  relativeTime: string;
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private productionService = inject(ProductionService);
  private productionSessionService = inject(ProductionSessionService);
  private materialsService = inject(MaterialsService);
  private qualityService = inject(QualityService);
  private productService = inject(ProductService);
  private shiftService = inject(ShiftService);
  private lineService = inject(LineService);

  // ─── Date Range Helpers ──────────────────────────────────────────────────

  getPresets(): { preset: DatePreset; label: string }[] {
    return [
      { preset: 'today', label: 'Today' },
      { preset: 'last7', label: 'Last 7 Days' },
      { preset: 'last30', label: 'Last 30 Days' },
      { preset: 'thisMonth', label: 'This Month' },
      { preset: 'custom', label: 'Custom Range' }
    ];
  }

  buildDateRange(preset: DatePreset, customStart?: string, customEnd?: string): DateRange {
    const today = this.localDateStr(new Date());
    const label = this.getPresets().find(p => p.preset === preset)?.label ?? preset;

    switch (preset) {
      case 'today':
        return { preset, startDate: today, endDate: today, label };

      case 'last7': {
        const start = this.offsetDays(new Date(), -6);
        return { preset, startDate: this.localDateStr(start), endDate: today, label };
      }

      case 'last30': {
        const start = this.offsetDays(new Date(), -29);
        return { preset, startDate: this.localDateStr(start), endDate: today, label };
      }

      case 'thisMonth': {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        return { preset, startDate: this.localDateStr(first), endDate: today, label };
      }

      case 'custom':
        return {
          preset,
          startDate: customStart ?? today,
          endDate: customEnd ?? today,
          label: customStart && customEnd ? `${customStart} → ${customEnd}` : label
        };
    }
  }

  localDateStr(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private offsetDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  // Extracts date part from ISO strings or plain YYYY-MM-DD
  extractDateStr(value: string): string {
    if (!value) return '';
    return value.substring(0, 10);
  }

  inRange(recordDate: string, range: DateRange): boolean {
    const d = this.extractDateStr(recordDate);
    return d >= range.startDate && d <= range.endDate;
  }

  // ─── Data Loading ─────────────────────────────────────────────────────────

  loadAll(): Observable<DashboardData> {
    return forkJoin({
      productions: this.productionService.getAll().pipe(catchError(() => of([] as Production[]))),
      sessions:    this.productionSessionService.getAll().pipe(catchError(() => of([] as ProductionSession[]))),
      materials:   this.materialsService.getAll().pipe(catchError(() => of([] as MaterialRecord[]))),
      qualityTests: this.qualityService.getAll().pipe(catchError(() => of([] as QualityTest[]))),
      products:    this.productService.getAll().pipe(catchError(() => of([] as Product[]))),
      shifts:      this.shiftService.getAll().pipe(catchError(() => of([] as Shift[]))),
      lines:       this.lineService.getAll().pipe(catchError(() => of([] as Line[])))
    });
  }

  filterData(data: DashboardData, range: DateRange): DashboardData {
    return {
      ...data,
      productions:  data.productions.filter(p => this.inRange(p.date, range)),
      sessions:     data.sessions.filter(s => this.inRange(s.date, range)),
      materials:    data.materials.filter(m => this.inRange(m.date, range)),
      qualityTests: data.qualityTests.filter(q => this.inRange(q.date, range))
    };
  }

  // ─── KPI Aggregations ─────────────────────────────────────────────────────

  calcStats(filtered: DashboardData): DashboardStats {
    const totalProduction = filtered.productions.reduce((s, p) => s + (p.produced || 0), 0);
    const totalMixes      = filtered.materials.reduce((s, m) => s + (m.mixCount || 0), 0);
    const qualitySamples  = filtered.qualityTests.length;
    const passCount       = filtered.qualityTests.filter(q => q.result === 'PASS').length;
    const passRate        = qualitySamples > 0 ? (passCount / qualitySamples) * 100 : 0;
    const totalCost       = filtered.materials.reduce((s, m) => s + (m.totalCost || 0), 0);

    return { totalProduction, totalMixes, qualitySamples, passRate, totalCost };
  }

  // ─── Chart Data Builders ──────────────────────────────────────────────────

  buildProductionTrend(productions: Production[], range: DateRange): ProductionTrendPoint[] {
    const map = new Map<string, number>();

    // Pre-populate all dates in range so gaps show as 0
    let cur = new Date(range.startDate);
    const end = new Date(range.endDate);
    while (cur <= end) {
      map.set(this.localDateStr(cur), 0);
      cur.setDate(cur.getDate() + 1);
    }

    productions.forEach(p => {
      const d = this.extractDateStr(p.date);
      map.set(d, (map.get(d) ?? 0) + (p.produced || 0));
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label: this.formatDateLabel(label), value }));
  }

  buildProductionByProduct(productions: Production[], products: Product[]): ProductBreakdown[] {
    const productMap = new Map<string, string>(products.map(p => [p.id, p.name]));
    const map = new Map<string, number>();

    productions.forEach(p => {
      const name = productMap.get(p.productId) ?? `Product ${p.productId.substring(0, 8)}`;
      map.set(name, (map.get(name) ?? 0) + (p.produced || 0));
    });

    return Array.from(map.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([productName, produced]) => ({ productName, produced }));
  }

  buildMaterialAggregates(materials: MaterialRecord[]): MaterialAggregate[] {
    const map = new Map<string, MaterialAggregate>();

    materials.forEach(record => {
      (record.materials || []).forEach((item: MaterialTransactionItem) => {
        const key = item.materialName;
        const existing = map.get(key);
        if (existing) {
          existing.theoreticalQuantity += item.theoreticalQuantity || 0;
          existing.actualQuantity      += item.actualQuantity || 0;
          existing.variance            += item.variance || 0;
          existing.totalCost           += item.totalCost || 0;
        } else {
          map.set(key, {
            material:            item.materialName,
            unit:                item.unit,
            theoreticalQuantity: item.theoreticalQuantity || 0,
            actualQuantity:      item.actualQuantity || 0,
            variance:            item.variance || 0,
            totalCost:           item.totalCost || 0
          });
        }
      });
    });

    return Array.from(map.values());
  }

  buildQualityTrend(qualityTests: QualityTest[], range: DateRange): QualityTrendPoint[] {
    const map = new Map<string, { total: number; count: number }>();

    let cur = new Date(range.startDate);
    const end = new Date(range.endDate);
    while (cur <= end) {
      map.set(this.localDateStr(cur), { total: 0, count: 0 });
      cur.setDate(cur.getDate() + 1);
    }

    qualityTests.forEach(q => {
      const d = this.extractDateStr(q.date);
      const entry = map.get(d) ?? { total: 0, count: 0 };
      entry.total += q.strength || 0;
      entry.count += 1;
      map.set(d, entry);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, { total, count }]) => ({
        label: this.formatDateLabel(label),
        avgStrength: count > 0 ? total / count : 0,
        count
      }));
  }

  // ─── Recent Activities ────────────────────────────────────────────────────

  buildRecentActivities(
    productions: Production[],
    materials: MaterialRecord[],
    qualityTests: QualityTest[],
    products: Product[]
  ): RecentActivity[] {
    const productMap = new Map<string, string>(products.map(p => [p.id, p.name]));
    const activities: RecentActivity[] = [];

    productions.forEach(p => {
      activities.push({
        type: 'production',
        icon: 'precision_manufacturing',
        title: 'Production',
        description: `${(p.produced || 0).toLocaleString()} pieces — ${productMap.get(p.productId) ?? 'Unknown Product'}`,
        timestamp: new Date(p.createdAt),
        relativeTime: this.getRelativeTime(new Date(p.createdAt))
      });
    });

    materials.forEach(m => {
      activities.push({
        type: 'materials',
        icon: 'science',
        title: 'Materials',
        description: `${m.mixCount} mixes — ${productMap.get(m.productId) ?? 'Unknown Product'}`,
        timestamp: new Date(m.createdAt),
        relativeTime: this.getRelativeTime(new Date(m.createdAt))
      });
    });

    qualityTests.forEach(q => {
      activities.push({
        type: 'quality',
        icon: q.result === 'PASS' ? 'verified' : 'cancel',
        title: 'Quality',
        description: `Sample ${q.sample} ${q.result === 'PASS' ? 'passed' : 'failed'} — ${q.strength} MPa (${q.productName})`,
        timestamp: new Date(q.createdAt),
        relativeTime: this.getRelativeTime(new Date(q.createdAt))
      });
    });

    return activities
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, 15);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private formatDateLabel(dateStr: string): string {
    const [, m, d] = dateStr.split('-');
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${monthNames[parseInt(m, 10) - 1]} ${parseInt(d, 10)}`;
  }

  getRelativeTime(date: Date): string {
    const now = new Date();
    const diffMs   = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays  = Math.floor(diffMs / 86400000);

    if (diffMins < 1)  return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7)  return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }
}
