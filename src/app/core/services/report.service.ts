import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

import { Production } from '../models/production.model';
import { ProductionSession } from '../models/production-session.model';
import { MaterialRecord } from '../models/material-record.model';
import { QualityTest } from '../models/quality-test.model';
import { Product } from '../models/product.model';
import { Shift } from '../models/shift.model';
import { Line } from '../models/line.model';
import { DateRange } from './dashboard.service';

export type ReportType = 'production' | 'materials' | 'quality' | 'complete';
export type ReportFormat = 'xlsx' | 'pdf';

export interface ReportParams {
  type: ReportType;
  format: ReportFormat;
  range: DateRange;
  productions: Production[];
  sessions: ProductionSession[];
  materials: MaterialRecord[];
  qualityTests: QualityTest[];
  products: Product[];
  shifts: Shift[];
  lines: Line[];
}

@Injectable({ providedIn: 'root' })
export class ReportService {

  private readonly BRAND_DARK: [number, number, number] = [43, 33, 24];
  private readonly BRAND_GOLD: [number, number, number] = [176, 141, 87];
  private readonly TEXT_DARK: [number, number, number] = [30, 30, 30];
  private readonly TEXT_MED: [number, number, number] = [100, 100, 100];
  private readonly TEXT_LIGHT: [number, number, number] = [150, 150, 150];
  private readonly WHITE: [number, number, number] = [255, 255, 255];
  private readonly TABLE_HEADER_BG: [number, number, number] = [43, 33, 24];
  private readonly TABLE_ALT_ROW: [number, number, number] = [250, 248, 245];
  private readonly TABLE_BORDER: [number, number, number] = [220, 220, 220];
  private readonly SUCCESS: [number, number, number] = [34, 139, 34];
  private readonly ERROR: [number, number, number] = [185, 74, 72];
  private readonly LIGHT_BG: [number, number, number] = [248, 246, 243];

  // ─── Public Entry Point ──────────────────────────────────────────────────

  generate(params: ReportParams): void {
    if (params.format === 'xlsx') {
      this.generateExcel(params);
    } else {
      this.generatePdf(params);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EXCEL GENERATION — Premium Professional Business Report
  // ═══════════════════════════════════════════════════════════════════════════

  private readonly EX_BRAND = '2B2118';
  private readonly EX_GOLD = 'B08D57';
  private readonly EX_DARK = '1E1E1E';
  private readonly EX_MED = '646464';
  private readonly EX_LIGHT = '969696';
  private readonly EX_WHITE = 'FFFFFF';
  private readonly EX_ALT = 'FAF8F5';
  private readonly EX_BORDER = 'DCDCDC';
  private readonly EX_SUCCESS = '1B7A3D';
  private readonly EX_ERROR = 'B94A48';
  private readonly EX_LIGHT_BG = 'F8F6F3';
  private readonly EX_KPI_BG = 'F0EDE8';
  private readonly EX_HEADER_BORDER = 'B08D57';

  private generateExcel(p: ReportParams): void {
    const wb = XLSX.utils.book_new();

    wb.Props = {
      Title: `TPMS ${p.type.charAt(0).toUpperCase() + p.type.slice(1)} Report`,
      Author: 'TPMS - Production Management System',
      CreatedDate: new Date()
    };

    if (p.type === 'complete') {
      this.exAddExecutiveSummary(wb, p);
      this.exAddProductionSheet(wb, p);
      this.exAddMaterialsSheet(wb, p);
      this.exAddQualitySheet(wb, p);
    } else if (p.type === 'production') {
      this.exAddProductionSheet(wb, p);
    } else if (p.type === 'materials') {
      this.exAddMaterialsSheet(wb, p);
    } else if (p.type === 'quality') {
      this.exAddQualitySheet(wb, p);
    }

    const filename = this.buildFilename(p, 'xlsx');
    XLSX.writeFile(wb, filename, { cellStyles: true } as any);
  }

  // ─── Excel Style Helpers ──────────────────────────────────────────────────

  private exStyle(ws: XLSX.WorkSheet, ref: string, style: Record<string, any>): void {
    const cell = ws[ref];
    if (cell) { cell.s = { ...(cell.s || {}), ...style }; }
  }

  private exRangeStyle(ws: XLSX.WorkSheet, range: string, style: Record<string, any>): void {
    const dec = XLSX.utils.decode_range(range);
    for (let r = dec.s.r; r <= dec.e.r; r++) {
      for (let c = dec.s.c; c <= dec.e.c; c++) {
        this.exStyle(ws, XLSX.utils.encode_cell({ r, c }), style);
      }
    }
  }

  private exHeaderStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 20, color: { rgb: this.EX_BRAND }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_LIGHT_BG } },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exSubtitleStyle(): Record<string, any> {
    return {
      font: { sz: 10, italic: true, color: { rgb: this.EX_MED }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_LIGHT_BG } },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exReportTitleStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 14, color: { rgb: this.EX_BRAND }, name: 'Calibri' },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exMetaLabelStyle(): Record<string, any> {
    return {
      font: { sz: 9, color: { rgb: this.EX_MED }, name: 'Calibri' },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exMetaValueStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 9, color: { rgb: this.EX_DARK }, name: 'Calibri' },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exSectionTitleStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 11, color: { rgb: this.EX_BRAND }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_LIGHT_BG } },
      border: { bottom: { style: 'medium', color: { rgb: this.EX_GOLD } } },
      alignment: { horizontal: 'left', vertical: 'center' }
    };
  }

  private exKpiLabelStyle(): Record<string, any> {
    return {
      font: { sz: 8, color: { rgb: this.EX_MED }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_KPI_BG } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: this.EX_BORDER } },
        bottom: { style: 'thin', color: { rgb: this.EX_BORDER } },
        left: { style: 'thin', color: { rgb: this.EX_BORDER } },
        right: { style: 'thin', color: { rgb: this.EX_BORDER } }
      }
    };
  }

  private exKpiValueStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 14, color: { rgb: this.EX_DARK }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_KPI_BG } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: {
        top: { style: 'thin', color: { rgb: this.EX_BORDER } },
        bottom: { style: 'medium', color: { rgb: this.EX_GOLD } },
        left: { style: 'thin', color: { rgb: this.EX_BORDER } },
        right: { style: 'thin', color: { rgb: this.EX_BORDER } }
      }
    };
  }

  private exTableHeaderStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 9, color: { rgb: this.EX_WHITE }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_BRAND } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: this.EX_BRAND } },
        bottom: { style: 'medium', color: { rgb: this.EX_GOLD } },
        left: { style: 'thin', color: { rgb: '3D3228' } },
        right: { style: 'thin', color: { rgb: '3D3228' } }
      }
    };
  }

  private exTableDataStyle(alt: boolean): Record<string, any> {
    return {
      font: { sz: 9, color: { rgb: this.EX_DARK }, name: 'Calibri' },
      fill: alt ? { patternType: 'solid', fgColor: { rgb: this.EX_ALT } } : undefined,
      border: {
        bottom: { style: 'hair', color: { rgb: this.EX_BORDER } }
      },
      alignment: { vertical: 'center' }
    };
  }

  private exTableNumericStyle(alt: boolean): Record<string, any> {
    return {
      ...this.exTableDataStyle(alt),
      alignment: { horizontal: 'right', vertical: 'center' },
      numFmt: '#,##0'
    };
  }

  private exTableDecimalStyle(alt: boolean): Record<string, any> {
    return {
      ...this.exTableDataStyle(alt),
      alignment: { horizontal: 'right', vertical: 'center' },
      numFmt: '#,##0.0'
    };
  }

  private exTableCurrencyStyle(alt: boolean): Record<string, any> {
    return {
      ...this.exTableDataStyle(alt),
      alignment: { horizontal: 'right', vertical: 'center' },
      numFmt: '#,##0.00'
    };
  }

  private exTotalsStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 9, color: { rgb: this.EX_BRAND }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: this.EX_KPI_BG } },
      border: {
        top: { style: 'medium', color: { rgb: this.EX_GOLD } },
        bottom: { style: 'double', color: { rgb: this.EX_GOLD } }
      }
    };
  }

  private exPassStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 9, color: { rgb: this.EX_SUCCESS }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: 'E8F5E9' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { bottom: { style: 'hair', color: { rgb: this.EX_BORDER } } }
    };
  }

  private exFailStyle(): Record<string, any> {
    return {
      font: { bold: true, sz: 9, color: { rgb: this.EX_ERROR }, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: 'FFEBEE' } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { bottom: { style: 'hair', color: { rgb: this.EX_BORDER } } }
    };
  }

  // ─── Sheet Layout Helpers ─────────────────────────────────────────────────

  private exWriteReportHeader(ws: XLSX.WorkSheet, title: string, p: ReportParams, colCount: number): number {
    const lastCol = XLSX.utils.encode_col(colCount - 1);
    const merges: XLSX.Range[] = [];

    ws['A1'] = { v: 'TPMS', t: 's' };
    this.exStyle(ws, 'A1', this.exHeaderStyle());
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } });

    ws['A2'] = { v: 'Production Management System', t: 's' };
    this.exStyle(ws, 'A2', this.exSubtitleStyle());
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } });

    ws['A4'] = { v: title.toUpperCase(), t: 's' };
    this.exStyle(ws, 'A4', this.exReportTitleStyle());
    merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: colCount - 1 } });

    const period = `Report Period:  ${this.fmtDate(p.range.startDate)}  –  ${this.fmtDate(p.range.endDate)}`;
    ws['A5'] = { v: period, t: 's' };
    this.exStyle(ws, 'A5', this.exMetaLabelStyle());
    merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: colCount - 1 } });

    const gen = `Generated:  ${this.fmtDate(new Date().toISOString().substring(0, 10))}    |    Report Type:  ${title}`;
    ws['A6'] = { v: gen, t: 's' };
    this.exStyle(ws, 'A6', this.exMetaLabelStyle());
    merges.push({ s: { r: 5, c: 0 }, e: { r: 5, c: colCount - 1 } });

    ws['!merges'] = (ws['!merges'] || []).concat(merges);

    ws['!rows'] = ws['!rows'] || [];
    ws['!rows'][0] = { hpt: 36 };
    ws['!rows'][1] = { hpt: 18 };
    ws['!rows'][3] = { hpt: 26 };
    ws['!rows'][4] = { hpt: 16 };
    ws['!rows'][5] = { hpt: 16 };

    return 7;
  }

  private exWriteKpiRow(ws: XLSX.WorkSheet, labels: string[], values: (string | number)[], startRow: number): number {
    const merges: XLSX.Range[] = [];
    labels.forEach((label, i) => {
      const col = XLSX.utils.encode_col(i);
      const labelRef = `${col}${startRow + 1}`;
      const valueRef = `${col}${startRow + 2}`;

      ws[labelRef] = { v: label, t: 's' };
      this.exStyle(ws, labelRef, this.exKpiLabelStyle());

      const val = values[i];
      ws[valueRef] = { v: val, t: typeof val === 'number' ? 'n' : 's' };
      this.exStyle(ws, valueRef, this.exKpiValueStyle());
      if (typeof val === 'number') {
        (ws[valueRef] as any).z = '#,##0';
      }
    });

    ws['!rows'] = ws['!rows'] || [];
    ws['!rows'][startRow] = { hpt: 16 };
    ws['!rows'][startRow + 1] = { hpt: 28 };

    return startRow + 3;
  }

  private exWriteTableHeader(ws: XLSX.WorkSheet, headers: string[], row: number): void {
    headers.forEach((h, i) => {
      const ref = XLSX.utils.encode_cell({ r: row, c: i });
      ws[ref] = { v: h, t: 's' };
      this.exStyle(ws, ref, this.exTableHeaderStyle());
    });
    ws['!rows'] = ws['!rows'] || [];
    ws['!rows'][row] = { hpt: 22 };
  }

  private exWriteTableRow(ws: XLSX.WorkSheet, values: (string | number)[], row: number, numericCols?: Set<number>, decimalCols?: Set<number>, currencyCols?: Set<number>): void {
    const alt = row % 2 === 0;
    values.forEach((val, i) => {
      const ref = XLSX.utils.encode_cell({ r: row, c: i });
      const isNum = typeof val === 'number';
      ws[ref] = { v: val, t: isNum ? 'n' : 's' };

      if (currencyCols?.has(i)) {
        this.exStyle(ws, ref, this.exTableCurrencyStyle(alt));
      } else if (decimalCols?.has(i)) {
        this.exStyle(ws, ref, this.exTableDecimalStyle(alt));
      } else if (numericCols?.has(i) || isNum) {
        this.exStyle(ws, ref, this.exTableNumericStyle(alt));
      } else {
        this.exStyle(ws, ref, this.exTableDataStyle(alt));
      }
    });
    ws['!rows'] = ws['!rows'] || [];
    ws['!rows'][row] = { hpt: 18 };
  }

  private exWriteTotalsRow(ws: XLSX.WorkSheet, values: (string | number)[], row: number, numericCols?: Set<number>): void {
    values.forEach((val, i) => {
      const ref = XLSX.utils.encode_cell({ r: row, c: i });
      const isNum = typeof val === 'number';
      ws[ref] = { v: val, t: isNum ? 'n' : 's' };

      const style: any = this.exTotalsStyle();
      if (numericCols?.has(i) || isNum) {
        style['alignment'] = { horizontal: 'right', vertical: 'center' };
        style['numFmt'] = '#,##0';
      }
      this.exStyle(ws, ref, style);
    });
    ws['!rows'] = ws['!rows'] || [];
    ws['!rows'][row] = { hpt: 22 };
  }

  private exWriteNoData(ws: XLSX.WorkSheet, row: number, colCount: number): number {
    const ref = `A${row}`;
    ws[ref] = { v: 'No data available for this report type in the selected date range.', t: 's' };
    this.exStyle(ws, ref, {
      font: { italic: true, sz: 10, color: { rgb: this.EX_LIGHT }, name: 'Calibri' },
      alignment: { horizontal: 'center', vertical: 'center' }
    });
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: colCount - 1 } }]);
    return row + 1;
  }

  private exFinalizeSheet(ws: XLSX.WorkSheet, colWidths: number[], freezeRow: number, filterRange?: XLSX.Range): void {
    // Compute !ref from all populated cells so Excel actually sees the data
    let maxR = 0;
    let maxC = 0;
    Object.keys(ws).forEach(key => {
      if (key.startsWith('!')) return;
      const addr = XLSX.utils.decode_cell(key);
      if (addr.r > maxR) maxR = addr.r;
      if (addr.c > maxC) maxC = addr.c;
    });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });

    ws['!cols'] = colWidths.map(w => ({ wch: w }));
    if (freezeRow > 0) {
      ws['!freeze'] = { xSplit: 0, ySplit: freezeRow, topLeftCell: XLSX.utils.encode_cell({ r: freezeRow, c: 0 }), state: 'frozen' } as any;
    }
    if (filterRange) {
      ws['!autofilter'] = { ref: XLSX.utils.encode_range(filterRange) };
    }
    ws['!pageSetup'] = { paper: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 } as any;
    ws['!pageMargins'] = { left: 0.5, right: 0.5, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } as any;
  }

  // ─── Executive Summary Sheet ──────────────────────────────────────────────

  private exAddExecutiveSummary(wb: XLSX.WorkBook, p: ReportParams): void {
    const stats = this.computeStats(p);
    const ws = XLSX.utils.aoa_to_sheet([]);
    const COLS = 10;

    let row = this.exWriteReportHeader(ws, 'Executive Summary', p, COLS);
    row++;

    // ── Production KPIs ──
    const secRef = `A${row}`;
    ws[secRef] = { v: 'KEY PERFORMANCE INDICATORS', t: 's' };
    this.exStyle(ws, secRef, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    row = this.exWriteKpiRow(ws,
      ['Total Production', 'Total Presses', 'Total Products', 'Total Lines', 'Total Overtime', 'Total Downtime'],
      [stats.totalProduced, stats.totalPresses, this.countUnique(p.productions, 'productId'), this.countUnique(p.productions, 'lineId'), stats.totalOvertime, stats.totalDowntime],
      row
    );
    row = this.exWriteKpiRow(ws,
      ['Total Mixes', 'Material Records', 'Total Cost', 'Quality Samples', 'Passed', 'Pass Rate'],
      [stats.totalMixes, p.materials.length, stats.totalCost, stats.totalSamples, stats.passed, `${stats.passRate}%`],
      row
    );
    row++;

    // ── Production by Product (with bar chart) ──
    const productMap = this.buildMap(p.products);
    const productProduction = new Map<string, number>();
    p.productions.forEach(prod => {
      const name = productMap.get(prod.productId) ?? 'Unknown';
      productProduction.set(name, (productProduction.get(name) ?? 0) + (prod.produced || 0));
    });
    const prodEntries = Array.from(productProduction.entries()).sort(([, a], [, b]) => b - a);

    const sec2Ref = `A${row}`;
    ws[sec2Ref] = { v: 'PRODUCTION BY PRODUCT', t: 's' };
    this.exStyle(ws, sec2Ref, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    this.exWriteTableHeader(ws, ['Product', 'Produced', 'Bar', '% of Total'], row - 1);
    row++;
    const maxProd = prodEntries.length > 0 ? Math.max(...prodEntries.map(([, v]) => v)) : 1;
    prodEntries.forEach(([name, produced]) => {
      const pct = stats.totalProduced > 0 ? (produced / stats.totalProduced * 100) : 0;
      const barLen = maxProd > 0 ? Math.round((produced / maxProd) * 20) : 0;
      const bar = '\u2588'.repeat(barLen);
      this.exWriteTableRow(ws, [name, produced, bar, `${pct.toFixed(1)}%`], row - 1);
      row++;
    });
    row++;

    // ── Quality Summary ──
    const sec3Ref = `A${row}`;
    ws[sec3Ref] = { v: 'QUALITY SUMMARY', t: 's' };
    this.exStyle(ws, sec3Ref, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    this.exWriteTableHeader(ws, ['Total Samples', 'Passed', 'Failed', 'Pass Rate'], row - 1);
    row++;
    this.exWriteTableRow(ws, [stats.totalSamples, stats.passed, stats.failed, `${stats.passRate}%`], row - 1);
    row++;

    // ── Production by Day ──
    const sec4Ref = `A${row}`;
    ws[sec4Ref] = { v: 'PRODUCTION BY DAY', t: 's' };
    this.exStyle(ws, sec4Ref, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    const dayMap = new Map<string, number>();
    p.productions.forEach(prod => {
      dayMap.set(prod.date, (dayMap.get(prod.date) ?? 0) + (prod.produced || 0));
    });
    const dayEntries = Array.from(dayMap.entries()).sort(([a], [b]) => a.localeCompare(b));

    this.exWriteTableHeader(ws, ['Date', 'Produced'], row - 1);
    row++;
    dayEntries.forEach(([date, produced]) => {
      this.exWriteTableRow(ws, [date, produced], row - 1, new Set([1]));
      row++;
    });
    row++;

    // ── Materials Summary ──
    const sec5Ref = `A${row}`;
    ws[sec5Ref] = { v: 'MATERIALS OVERVIEW', t: 's' };
    this.exStyle(ws, sec5Ref, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    const matAgg = this.buildMaterialAggregates(p);
    this.exWriteTableHeader(ws, ['Material', 'Unit', 'Theoretical', 'Actual', 'Variance', 'Total Cost'], row - 1);
    row++;
    matAgg.forEach(m => {
      this.exWriteTableRow(ws, [m.material, m.unit, m.theoreticalQuantity, m.actualQuantity, m.variance, m.totalCost], row - 1, new Set([2, 3, 4]), undefined, new Set([5]));
      row++;
    });

    this.exFinalizeSheet(ws, [22, 14, 14, 12, 12, 14, 14, 14, 14, 14], 7);

    const summaryIdx = wb.SheetNames.indexOf('Executive Summary');
    if (summaryIdx > 0) {
      wb.SheetNames.splice(summaryIdx, 1);
      wb.SheetNames.unshift('Executive Summary');
      const sheet = wb.Sheets['Executive Summary'];
      delete wb.Sheets['Executive Summary'];
      wb.Sheets['Executive Summary'] = sheet;
    }
  }

  private buildMaterialAggregates(p: ReportParams): { material: string; unit: string; theoreticalQuantity: number; actualQuantity: number; variance: number; totalCost: number }[] {
    const map = new Map<string, { material: string; unit: string; theoreticalQuantity: number; actualQuantity: number; variance: number; totalCost: number }>();
    p.materials.forEach(rec => {
      (rec.materials || []).forEach(item => {
        const existing = map.get(item.materialName);
        if (existing) {
          existing.theoreticalQuantity += item.theoreticalQuantity || 0;
          existing.actualQuantity += item.actualQuantity || 0;
          existing.variance += item.variance || 0;
          existing.totalCost += item.totalCost || 0;
        } else {
          map.set(item.materialName, {
            material: item.materialName, unit: item.unit,
            theoreticalQuantity: item.theoreticalQuantity || 0, actualQuantity: item.actualQuantity || 0,
            variance: item.variance || 0, totalCost: item.totalCost || 0
          });
        }
      });
    });
    return Array.from(map.values());
  }

  // ─── Production Sheet ──────────────────────────────────────────────────────

  private exAddProductionSheet(wb: XLSX.WorkBook, p: ReportParams): void {
    const productMap = this.buildMap(p.products);
    const shiftMap = this.buildMap(p.shifts);
    const lineMap = this.buildMap(p.lines);
    const sessionMap = this.buildSessionMap(p.sessions);
    const COLS = 13;

    const ws = XLSX.utils.aoa_to_sheet([]);
    let row = this.exWriteReportHeader(ws, 'Production Report', p, COLS);
    row++;

    // KPIs
    let totalPresses = 0, totalProduced = 0, totalReleased = 0, totalOvertime = 0, totalDowntime = 0;
    p.productions.forEach(prod => {
      const session = this.findSession(prod, sessionMap);
      const lineEntry = session?.dailyLineTime?.find(d => d.lineId === prod.lineId);
      totalPresses += prod.presses || 0;
      totalProduced += prod.produced || 0;
      totalReleased += prod.releasedOutput || 0;
      totalOvertime += lineEntry?.overtimeHours || 0;
      totalDowntime += lineEntry?.downtimeMinutes || 0;
    });

    row = this.exWriteKpiRow(ws,
      ['Total Production', 'Total Presses', 'Total Products', 'Total Lines', 'Total Overtime (hrs)', 'Total Downtime (min)'],
      [totalProduced, totalPresses, this.countUnique(p.productions, 'productId'), this.countUnique(p.productions, 'lineId'), totalOvertime, totalDowntime],
      row
    );
    row++;

    // Section title
    const secRef = `A${row}`;
    ws[secRef] = { v: 'PRODUCTION DETAILS', t: 's' };
    this.exStyle(ws, secRef, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    const headers = ['Date', 'Line', 'Product', 'Shift', 'Supervisor', 'Pieces/Press', 'Presses', 'Produced', 'Released Output', 'Overtime (hrs)', 'Downtime (min)', 'Downtime Reason', 'Notes'];
    this.exWriteTableHeader(ws, headers, row - 1);
    const tableStartRow = row;
    row++;

    const numCols = new Set([5, 6, 7, 8, 9, 10]);
    p.productions.forEach(prod => {
      const session = this.findSession(prod, sessionMap);
      const lineEntry = session?.dailyLineTime?.find(d => d.lineId === prod.lineId);
      this.exWriteTableRow(ws, [
        prod.date,
        lineMap.get(prod.lineId) ?? prod.lineId,
        productMap.get(prod.productId) ?? prod.productId,
        shiftMap.get(prod.shiftId) ?? prod.shiftId,
        prod.supervisor ?? '',
        prod.piecesPerPress ?? 0,
        prod.presses ?? 0,
        prod.produced ?? 0,
        prod.releasedOutput ?? 0,
        lineEntry?.overtimeHours ?? 0,
        lineEntry?.downtimeMinutes ?? 0,
        lineEntry?.downtimeReason ?? '',
        session?.notes ?? ''
      ], row - 1, numCols);
      row++;
    });

    // Totals row
    if (p.productions.length > 0) {
      this.exWriteTotalsRow(ws, [
        'TOTAL', '', '', '', '', '',
        totalPresses, totalProduced, totalReleased,
        totalOvertime, totalDowntime, '', ''
      ], row - 1, numCols);
      row++;
    } else {
      row = this.exWriteNoData(ws, row, COLS);
    }

    this.exFinalizeSheet(ws, [12, 14, 18, 12, 14, 12, 10, 10, 16, 14, 14, 20, 25], 7, {
      s: { r: tableStartRow - 1, c: 0 },
      e: { r: row - 2, c: COLS - 1 }
    });

    XLSX.utils.book_append_sheet(wb, ws, 'Production');
  }

  // ─── Materials Sheet ───────────────────────────────────────────────────────

  private exAddMaterialsSheet(wb: XLSX.WorkBook, p: ReportParams): void {
    const productMap = this.buildMap(p.products);
    const COLS = 10;

    const ws = XLSX.utils.aoa_to_sheet([]);
    let row = this.exWriteReportHeader(ws, 'Materials Report', p, COLS);
    row++;

    let grandTotalCost = 0;
    let totalMixes = 0;
    p.materials.forEach(m => {
      grandTotalCost += m.totalCost || 0;
      totalMixes += m.mixCount || 0;
    });

    row = this.exWriteKpiRow(ws,
      ['Total Records', 'Total Mixes', 'Grand Total Cost', 'Material Types', '', ''],
      [p.materials.length, totalMixes, grandTotalCost, new Set(p.materials.flatMap(m => (m.materials || []).map(mi => mi.materialName))).size, '', ''],
      row
    );
    row++;

    const secRef = `A${row}`;
    ws[secRef] = { v: 'MATERIALS DETAILS', t: 's' };
    this.exStyle(ws, secRef, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    const headers = ['Date', 'Product', 'Mix Count', 'Material', 'Unit', 'Theoretical Qty', 'Actual Qty', 'Variance', 'Unit Cost', 'Total Cost'];
    this.exWriteTableHeader(ws, headers, row - 1);
    const tableStartRow = row;
    row++;

    const numCols = new Set([2, 5, 6, 7]);
    const currencyCols = new Set([8, 9]);

    p.materials.forEach(rec => {
      const product = productMap.get(rec.productId) ?? rec.productId;
      if (rec.materials?.length) {
        rec.materials.forEach(item => {
          this.exWriteTableRow(ws, [
            rec.date, product, rec.mixCount, item.materialName, item.unit,
            item.theoreticalQuantity ?? 0, item.actualQuantity ?? 0,
            item.variance ?? 0, item.unitCost ?? 0, item.totalCost ?? 0
          ], row - 1, numCols, undefined, currencyCols);
          row++;
        });
      } else {
        this.exWriteTableRow(ws, [
          rec.date, product, rec.mixCount, '–', '–', 0, 0, 0, 0, rec.totalCost ?? 0
        ], row - 1, numCols, undefined, currencyCols);
        row++;
      }
    });

    if (p.materials.length > 0) {
      this.exWriteTotalsRow(ws, [
        'TOTAL', '', '', '', '', '', '', '', 'TOTAL COST', grandTotalCost
      ], row - 1, new Set([9]));
      row++;
    } else {
      row = this.exWriteNoData(ws, row, COLS);
    }

    this.exFinalizeSheet(ws, [12, 18, 11, 16, 8, 15, 12, 10, 11, 12], 7, {
      s: { r: tableStartRow - 1, c: 0 },
      e: { r: row - 2, c: COLS - 1 }
    });

    XLSX.utils.book_append_sheet(wb, ws, 'Materials');
  }

  // ─── Quality Sheet ─────────────────────────────────────────────────────────

  private exAddQualitySheet(wb: XLSX.WorkBook, p: ReportParams): void {
    const lineMap = this.buildMap(p.lines);
    const COLS = 8;

    const total = p.qualityTests.length;
    const passed = p.qualityTests.filter(q => q.result === 'PASS').length;
    const failed = total - passed;
    const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

    const ws = XLSX.utils.aoa_to_sheet([]);
    let row = this.exWriteReportHeader(ws, 'Quality Report', p, COLS);
    row++;

    row = this.exWriteKpiRow(ws,
      ['Total Samples', 'Passed', 'Failed', 'Pass Rate', '', ''],
      [total, passed, failed, `${passRate}%`, '', ''],
      row
    );
    row++;

    const secRef = `A${row}`;
    ws[secRef] = { v: 'QUALITY TEST RESULTS', t: 's' };
    this.exStyle(ws, secRef, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    const headers = ['Date', 'Product', 'Line', 'Sample', 'Test Date', 'Strength (MPa)', 'Standard (MPa)', 'Result'];
    this.exWriteTableHeader(ws, headers, row - 1);
    const tableStartRow = row;
    row++;

    p.qualityTests.forEach(q => {
      const lineName = q.lineName ?? lineMap.get(q.lineId ?? '') ?? 'Not specified';
      const values: (string | number)[] = [
        q.date, q.productName ?? '', lineName, q.sample, q.testDate,
        q.strength ?? 0, q.standardStrength ?? 0, q.result
      ];

      const alt = (row - 1) % 2 === 0;
      values.forEach((val, i) => {
        const ref = XLSX.utils.encode_cell({ r: row - 1, c: i });
        const isNum = typeof val === 'number';
        ws[ref] = { v: val, t: isNum ? 'n' : 's' };

        if (i === 7) {
          this.exStyle(ws, ref, val === 'PASS' ? this.exPassStyle() : this.exFailStyle());
        } else if (i === 5 || i === 6) {
          this.exStyle(ws, ref, this.exTableDecimalStyle(alt));
        } else if (isNum) {
          this.exStyle(ws, ref, this.exTableNumericStyle(alt));
        } else {
          this.exStyle(ws, ref, this.exTableDataStyle(alt));
        }
      });
      ws['!rows'] = ws['!rows'] || [];
      ws['!rows'][row - 1] = { hpt: 18 };
      row++;
    });

    if (p.qualityTests.length === 0) {
      row = this.exWriteNoData(ws, row, COLS);
    }

    // Summary at bottom
    row++;
    const sumRef = `A${row}`;
    ws[sumRef] = { v: 'QUALITY SUMMARY', t: 's' };
    this.exStyle(ws, sumRef, this.exSectionTitleStyle());
    ws['!merges'] = (ws['!merges'] || []).concat([{ s: { r: row - 1, c: 0 }, e: { r: row - 1, c: COLS - 1 } }]);
    row++;

    this.exWriteTableHeader(ws, ['Total Samples', 'Passed', 'Failed', 'Pass Rate'], row - 1);
    row++;
    this.exWriteTableRow(ws, [total, passed, failed, `${passRate}%`], row - 1, new Set([0, 1, 2]));
    row++;

    this.exFinalizeSheet(ws, [12, 18, 14, 14, 12, 16, 18, 10], 7, {
      s: { r: tableStartRow - 1, c: 0 },
      e: { r: tableStartRow + p.qualityTests.length - 1, c: COLS - 1 }
    });

    XLSX.utils.book_append_sheet(wb, ws, 'Quality');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PDF GENERATION
  // ═══════════════════════════════════════════════════════════════════════════

  private generatePdf(p: ReportParams): void {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    switch (p.type) {
      case 'production': this.buildPdfProduction(doc, p); break;
      case 'materials':  this.buildPdfMaterials(doc, p); break;
      case 'quality':    this.buildPdfQuality(doc, p); break;
      case 'complete':   this.buildPdfComplete(doc, p); break;
    }

    const filename = this.buildFilename(p, 'pdf');
    doc.save(filename);
  }

  // ─── PDF Header ────────────────────────────────────────────────────────────

  private drawHeader(doc: jsPDF, title: string): void {
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(...this.BRAND_DARK);
    doc.rect(0, 0, pageW, 32, 'F');

    doc.setFillColor(...this.BRAND_GOLD);
    doc.rect(0, 32, pageW, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(...this.WHITE);
    doc.text('TPMS', 14, 16);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 170, 155);
    doc.text('Production Management System', 14, 23);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...this.WHITE);
    doc.text(title.toUpperCase(), pageW - 14, 16, { align: 'right' });

    const refNo = `RPT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 170, 155);
    doc.text(`Ref: ${refNo}`, pageW - 14, 23, { align: 'right' });
  }

  // ─── PDF Metadata ──────────────────────────────────────────────────────────

  private drawMetadata(doc: jsPDF, p: ReportParams, title: string, startY: number): number {
    const pageW = doc.internal.pageSize.getWidth();
    const x = 14;
    let y = startY;

    doc.setFillColor(...this.LIGHT_BG);
    doc.roundedRect(x, y, pageW - 28, 18, 2, 2, 'F');
    doc.setDrawColor(...this.TABLE_BORDER);
    doc.roundedRect(x, y, pageW - 28, 18, 2, 2, 'S');

    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...this.TEXT_MED);
    doc.text('Report Period:', x + 4, y);
    doc.setTextColor(...this.TEXT_DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(`${this.fmtDate(p.range.startDate)} – ${this.fmtDate(p.range.endDate)}`, x + 30, y);

    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...this.TEXT_MED);
    doc.text('Generated:', x + 4, y);
    doc.setTextColor(...this.TEXT_DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(this.fmtDate(new Date().toISOString().substring(0, 10)), x + 30, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...this.TEXT_MED);
    doc.text('Report Type:', pageW / 2 + 5, y - 7);
    doc.setTextColor(...this.BRAND_DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(title, pageW / 2 + 28, y - 7);

    return y + 10;
  }

  // ─── PDF Summary Cards ─────────────────────────────────────────────────────

  private drawSummaryCards(doc: jsPDF, cards: { label: string; value: string; color: [number, number, number] }[], startY: number): number {
    const pageW = doc.internal.pageSize.getWidth();
    const x = 14;
    const availableW = pageW - 28;
    const cols = cards.length <= 3 ? cards.length : Math.min(cards.length, 3);
    const gap = 4;
    const cardW = (availableW - (cols - 1) * gap) / cols;
    const cardH = 22;

    let y = startY;
    cards.forEach((card, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = x + col * (cardW + gap);
      const cy = y + row * (cardH + gap);

      doc.setFillColor(...this.WHITE);
      doc.setDrawColor(...this.TABLE_BORDER);
      doc.roundedRect(cx, cy, cardW, cardH, 2, 2, 'FD');

      doc.setFillColor(...card.color);
      doc.rect(cx, cy, 3, cardH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...this.TEXT_DARK);
      doc.text(card.value, cx + 8, cy + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...this.TEXT_MED);
      doc.text(card.label, cx + 8, cy + 16);
    });

    const totalRows = Math.ceil(cards.length / cols);
    return y + totalRows * (cardH + gap) + 4;
  }

  // ─── PDF Table Helper ──────────────────────────────────────────────────────

  private drawTable(doc: jsPDF, head: string[][], body: string[][], startY: number): number {
    autoTable(doc, {
      head,
      body,
      startY,
      margin: { left: 14, right: 14 },
      styles: {
        fontSize: 7.5,
        cellPadding: 2.5,
        textColor: this.TEXT_DARK,
        lineColor: this.TABLE_BORDER,
        lineWidth: 0.2,
        font: 'helvetica'
      },
      headStyles: {
        fillColor: this.TABLE_HEADER_BG,
        textColor: this.WHITE,
        fontStyle: 'bold',
        fontSize: 7.5,
        cellPadding: 3,
        halign: 'center'
      },
      alternateRowStyles: {
        fillColor: this.TABLE_ALT_ROW
      },
      bodyStyles: {
        halign: 'left',
        valign: 'middle'
      },
      columnStyles: this.buildColumnStyles(head[0]?.length ?? 0),
      didDrawPage: (data) => this.addPageFooter(doc, data.pageNumber)
    });

    return (doc as any).lastAutoTable?.finalY ?? startY;
  }

  private buildColumnStyles(colCount: number): Record<number, object> {
    const styles: Record<number, object> = {};
    const numericCols = new Set([4, 5, 6, 7, 8]);
    for (let i = 0; i < colCount; i++) {
      if (numericCols.has(i)) {
        styles[i] = { halign: 'right' as const };
      }
    }
    return styles;
  }

  // ─── PDF Section Title ─────────────────────────────────────────────────────

  private drawSectionTitle(doc: jsPDF, title: string, y: number): number {
    doc.setFillColor(...this.BRAND_GOLD);
    doc.rect(14, y, 3, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...this.BRAND_DARK);
    doc.text(title, 21, y + 5.5);

    return y + 13;
  }

  // ─── PDF Footer ────────────────────────────────────────────────────────────

  private addPageFooter(doc: jsPDF, pageNumber: number): void {
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    doc.setDrawColor(...this.TABLE_BORDER);
    doc.line(14, pageH - 14, pageW - 14, pageH - 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...this.TEXT_LIGHT);
    doc.text('Generated by TPMS', 14, pageH - 8);
    doc.text(`Page ${pageNumber}`, pageW - 14, pageH - 8, { align: 'right' });

    doc.setFillColor(...this.BRAND_GOLD);
    doc.rect(0, pageH - 3, pageW, 3, 'F');
  }

  // ─── Check Page Space ──────────────────────────────────────────────────────

  private checkPageBreak(doc: jsPDF, currentY: number, neededHeight: number, p: ReportParams): number {
    const pageH = doc.internal.pageSize.getHeight();
    if (currentY + neededHeight > pageH - 25) {
      doc.addPage();
      return 25;
    }
    return currentY;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PDF: PRODUCTION
  // ═══════════════════════════════════════════════════════════════════════════

  private buildPdfProduction(doc: jsPDF, p: ReportParams): void {
    this.drawHeader(doc, 'Production Report');
    let y = this.drawMetadata(doc, p, 'Production', 40);

    const stats = this.computeStats(p);

    y = this.drawSummaryCards(doc, [
      { label: 'Total Production', value: this.fmtNum(stats.totalProduced), color: this.BRAND_DARK },
      { label: 'Total Presses', value: this.fmtNum(stats.totalPresses), color: this.BRAND_GOLD },
      { label: 'Total Products', value: String(this.countUnique(p.productions, 'productId')), color: [63, 125, 90] },
      { label: 'Total Lines', value: String(this.countUnique(p.productions, 'lineId')), color: [70, 130, 180] },
      { label: 'Total Overtime', value: `${stats.totalOvertime}h`, color: [180, 130, 50] },
      { label: 'Total Downtime', value: `${stats.totalDowntime}m`, color: [160, 82, 45] }
    ], y);

    if (p.productions.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      y = this.drawSectionTitle(doc, 'Production Details', y);
      const head = [['Date', 'Line', 'Product', 'Shift', 'Supervisor', 'PP', 'Press', 'Produced', 'Released', 'OT(h)', 'DT(m)', 'DT Reason']];
      const body = this.buildProductionBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 20, p);
      y = this.drawSectionTitle(doc, 'Production Totals', y);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Presses', this.fmtNum(stats.totalPresses)],
        ['Total Produced', this.fmtNum(stats.totalProduced)],
        ['Total Released Output', this.fmtNum(stats.totalReleased)],
        ['Total Overtime', `${stats.totalOvertime} hrs`],
        ['Total Downtime', `${stats.totalDowntime} min`]
      ], y);
    }
  }

  private buildProductionBody(p: ReportParams): string[][] {
    const productMap = this.buildMap(p.products);
    const shiftMap = this.buildMap(p.shifts);
    const lineMap = this.buildMap(p.lines);
    const sessionMap = this.buildSessionMap(p.sessions);

    return p.productions.map(prod => {
      const session = this.findSession(prod, sessionMap);
      const lineEntry = session?.dailyLineTime?.find(d => d.lineId === prod.lineId);
      return [
        prod.date,
        lineMap.get(prod.lineId) ?? prod.lineId,
        productMap.get(prod.productId) ?? prod.productId,
        shiftMap.get(prod.shiftId) ?? prod.shiftId,
        prod.supervisor ?? '',
        String(prod.piecesPerPress ?? ''),
        String(prod.presses ?? ''),
        String(prod.produced ?? 0),
        String(prod.releasedOutput ?? ''),
        lineEntry ? String(lineEntry.overtimeHours || 0) : '',
        lineEntry ? String(lineEntry.downtimeMinutes || 0) : '',
        lineEntry?.downtimeReason ?? ''
      ];
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PDF: MATERIALS
  // ═══════════════════════════════════════════════════════════════════════════

  private buildPdfMaterials(doc: jsPDF, p: ReportParams): void {
    this.drawHeader(doc, 'Materials Report');
    let y = this.drawMetadata(doc, p, 'Materials', 40);

    const totalMixes = p.materials.reduce((s, m) => s + (m.mixCount || 0), 0);
    const totalCost = p.materials.reduce((s, m) => s + (m.totalCost || 0), 0);
    const materialTypes = new Set<string>();
    p.materials.forEach(m => m.materials?.forEach(mi => materialTypes.add(mi.materialName)));

    y = this.drawSummaryCards(doc, [
      { label: 'Total Mixes', value: this.fmtNum(totalMixes), color: this.BRAND_DARK },
      { label: 'Total Cost', value: this.fmtCurrency(totalCost), color: this.BRAND_GOLD },
      { label: 'Material Types', value: String(materialTypes.size), color: [63, 125, 90] },
      { label: 'Batch Records', value: String(p.materials.length), color: [70, 130, 180] }
    ], y);

    if (p.materials.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      y = this.drawSectionTitle(doc, 'Materials Details', y);
      const head = [['Date', 'Product', 'Mixes', 'Material', 'Unit', 'Theoretical', 'Actual', 'Variance', 'Unit Cost', 'Total Cost']];
      const body = this.buildMaterialsBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 16, p);
      y = this.drawSectionTitle(doc, 'Materials Totals', y);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Records', String(p.materials.length)],
        ['Total Mixes', this.fmtNum(totalMixes)],
        ['Grand Total Cost', this.fmtCurrency(totalCost)]
      ], y);
    }
  }

  private buildMaterialsBody(p: ReportParams): string[][] {
    const productMap = this.buildMap(p.products);
    const rows: string[][] = [];

    p.materials.forEach(rec => {
      const product = productMap.get(rec.productId) ?? rec.productId;
      if (rec.materials?.length) {
        rec.materials.forEach(item => {
          rows.push([
            rec.date, product, String(rec.mixCount), item.materialName, item.unit,
            this.fmtNum(item.theoreticalQuantity), this.fmtNum(item.actualQuantity),
            this.fmtNum(item.variance), this.fmtCurrency(item.unitCost), this.fmtCurrency(item.totalCost)
          ]);
        });
      } else {
        rows.push([rec.date, product, String(rec.mixCount), '–', '–', '–', '–', '–', '–', this.fmtCurrency(rec.totalCost)]);
      }
    });

    return rows;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PDF: QUALITY
  // ═══════════════════════════════════════════════════════════════════════════

  private buildPdfQuality(doc: jsPDF, p: ReportParams): void {
    this.drawHeader(doc, 'Quality Report');
    let y = this.drawMetadata(doc, p, 'Quality', 40);

    const total = p.qualityTests.length;
    const passed = p.qualityTests.filter(q => q.result === 'PASS').length;
    const failed = total - passed;
    const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

    y = this.drawSummaryCards(doc, [
      { label: 'Total Samples', value: String(total), color: this.BRAND_DARK },
      { label: 'Passed', value: String(passed), color: this.SUCCESS },
      { label: 'Failed', value: String(failed), color: this.ERROR },
      { label: 'Pass Rate', value: `${passRate}%`, color: this.BRAND_GOLD }
    ], y);

    if (p.qualityTests.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      y = this.drawSectionTitle(doc, 'Quality Test Results', y);
      const head = [['Date', 'Product', 'Line', 'Sample', 'Test Date', 'Strength', 'Standard', 'Result']];
      const body = this.buildQualityBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 24, p);
      y = this.drawSectionTitle(doc, 'Quality Summary', y);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Samples', String(total)],
        ['Passed', String(passed)],
        ['Failed', String(failed)],
        ['Pass Rate', `${passRate}%`]
      ], y);
    }
  }

  private buildQualityBody(p: ReportParams): string[][] {
    const lineMap = this.buildMap(p.lines);

    return p.qualityTests.map(q => [
      q.date,
      q.productName ?? '',
      q.lineName ?? lineMap.get(q.lineId ?? '') ?? 'Not specified',
      q.sample,
      q.testDate,
      `${q.strength ?? ''} MPa`,
      `${q.standardStrength ?? ''} MPa`,
      q.result === 'PASS' ? 'PASS' : 'FAIL'
    ]);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PDF: COMPLETE REPORT
  // ═══════════════════════════════════════════════════════════════════════════

  private buildPdfComplete(doc: jsPDF, p: ReportParams): void {
    this.drawHeader(doc, 'Complete Report');
    let y = this.drawMetadata(doc, p, 'Complete', 40);

    const stats = this.computeStats(p);

    y = this.drawSummaryCards(doc, [
      { label: 'Total Production', value: this.fmtNum(stats.totalProduced), color: this.BRAND_DARK },
      { label: 'Total Mixes', value: this.fmtNum(stats.totalMixes), color: this.BRAND_GOLD },
      { label: 'Quality Samples', value: String(stats.totalSamples), color: [63, 125, 90] },
      { label: 'Pass Rate', value: `${stats.passRate}%`, color: [70, 130, 180] },
      { label: 'Total Cost', value: this.fmtCurrency(stats.totalCost), color: [180, 130, 50] },
      { label: 'Total Overtime', value: `${stats.totalOvertime}h`, color: [160, 82, 45] }
    ], y);

    // ── Section 1: Executive Summary ─────────────────────────────────────────
    y = this.drawSectionTitle(doc, 'Executive Summary', y);
    const summaryBody = [
      ['Total Production', this.fmtNum(stats.totalProduced), 'pieces'],
      ['Total Presses', this.fmtNum(stats.totalPresses), 'presses'],
      ['Total Mixes', this.fmtNum(stats.totalMixes), 'mixes'],
      ['Total Material Cost', this.fmtCurrency(stats.totalCost), ''],
      ['Quality Samples', String(stats.totalSamples), 'samples'],
      ['Pass Rate', `${stats.passRate}%`, ''],
      ['Total Overtime', `${stats.totalOvertime}`, 'hours'],
      ['Total Downtime', `${stats.totalDowntime}`, 'minutes']
    ];
    y = this.drawTable(doc, [['Metric', 'Value', 'Unit']], summaryBody, y);

    // ── Section 2: Production ────────────────────────────────────────────────
    doc.addPage();
    y = 25;
    y = this.drawSectionTitle(doc, 'Production', y);

    if (p.productions.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      const head = [['Date', 'Line', 'Product', 'Shift', 'Supervisor', 'PP', 'Press', 'Produced', 'Released', 'OT(h)', 'DT(m)', 'DT Reason']];
      const body = this.buildProductionBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 20, p);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Presses', this.fmtNum(stats.totalPresses)],
        ['Total Produced', this.fmtNum(stats.totalProduced)],
        ['Total Released Output', this.fmtNum(stats.totalReleased)],
        ['Total Overtime', `${stats.totalOvertime} hrs`],
        ['Total Downtime', `${stats.totalDowntime} min`]
      ], y);
    }

    // ── Section 3: Materials ─────────────────────────────────────────────────
    doc.addPage();
    y = 25;
    y = this.drawSectionTitle(doc, 'Materials', y);

    if (p.materials.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      const head = [['Date', 'Product', 'Mixes', 'Material', 'Unit', 'Theoretical', 'Actual', 'Variance', 'Unit Cost', 'Total Cost']];
      const body = this.buildMaterialsBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 16, p);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Records', String(p.materials.length)],
        ['Total Mixes', this.fmtNum(stats.totalMixes)],
        ['Grand Total Cost', this.fmtCurrency(stats.totalCost)]
      ], y);
    }

    // ── Section 4: Quality ───────────────────────────────────────────────────
    doc.addPage();
    y = 25;
    y = this.drawSectionTitle(doc, 'Quality', y);

    if (p.qualityTests.length === 0) {
      y = this.drawNoData(doc, y);
    } else {
      const head = [['Date', 'Product', 'Line', 'Sample', 'Test Date', 'Strength', 'Standard', 'Result']];
      const body = this.buildQualityBody(p);
      y = this.drawTable(doc, head, body, y);

      y += 3;
      y = this.checkPageBreak(doc, y, 24, p);
      y = this.drawTable(doc, [['Metric', 'Value']], [
        ['Total Samples', String(stats.totalSamples)],
        ['Passed', String(stats.passed)],
        ['Failed', String(stats.failed)],
        ['Pass Rate', `${stats.passRate}%`]
      ], y);
    }

    // ── Section 5: Performance Summary ───────────────────────────────────────
    doc.addPage();
    y = 25;
    y = this.drawSectionTitle(doc, 'Performance Summary', y);

    const productMap = this.buildMap(p.products);
    const productProduction = new Map<string, number>();
    p.productions.forEach(prod => {
      const name = productMap.get(prod.productId) ?? 'Unknown';
      productProduction.set(name, (productProduction.get(name) ?? 0) + (prod.produced || 0));
    });

    const perfBody: string[][] = [];
    productProduction.forEach((produced, name) => {
      perfBody.push([name, this.fmtNum(produced), 'pieces']);
    });

    if (perfBody.length > 0) {
      y = this.drawTable(doc, [['Product', 'Produced', 'Unit']], perfBody, y);
    } else {
      y = this.drawNoData(doc, y);
    }

    y += 5;
    y = this.checkPageBreak(doc, y, 20, p);
    y = this.drawSectionTitle(doc, 'Overall KPIs', y);
    y = this.drawTable(doc, [['KPI', 'Value']], [
      ['Production Efficiency', stats.totalPresses > 0 ? `${this.fmtNum(stats.totalProduced)} pieces / ${this.fmtNum(stats.totalPresses)} presses` : 'No data'],
      ['Quality Performance', `${stats.passRate}% pass rate (${stats.passed}/${stats.totalSamples})`],
      ['Material Cost', this.fmtCurrency(stats.totalCost)],
      ['Operational Time', `${stats.totalOvertime}h overtime, ${stats.totalDowntime}m downtime`]
    ], y);
  }

  // ─── No Data Message ───────────────────────────────────────────────────────

  private drawNoData(doc: jsPDF, y: number): number {
    const pageW = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...this.TEXT_LIGHT);
    doc.text('No data available for this report type in the selected date range.', pageW / 2, y + 5, { align: 'center' });
    return y + 15;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  private buildMap<T extends { id: string; name: string }>(items: T[]): Map<string, string> {
    return new Map(items.map(item => [item.id, item.name]));
  }

  private buildSessionMap(sessions: ProductionSession[]): Map<string, ProductionSession> {
    const map = new Map<string, ProductionSession>();
    sessions.forEach(s => {
      map.set(s.id, s);
      map.set(`${s.date}_${s.shiftId}_${s.lineId}`, s);
    });
    return map;
  }

  private findSession(prod: Production, sessionMap: Map<string, ProductionSession>): ProductionSession | undefined {
    if (prod.sessionId) {
      const byId = sessionMap.get(prod.sessionId);
      if (byId) return byId;
    }
    return sessionMap.get(`${prod.date}_${prod.shiftId}_${prod.lineId}`);
  }

  private computeStats(p: ReportParams): {
    totalPresses: number; totalProduced: number; totalReleased: number;
    totalOvertime: number; totalDowntime: number; totalMixes: number;
    totalCost: number; totalSamples: number; passed: number; failed: number; passRate: string;
  } {
    let totalPresses = 0, totalProduced = 0, totalReleased = 0;
    let totalOvertime = 0, totalDowntime = 0;

    const sessionMap = this.buildSessionMap(p.sessions);

    p.productions.forEach(prod => {
      totalPresses += prod.presses || 0;
      totalProduced += prod.produced || 0;
      totalReleased += prod.releasedOutput || 0;
      const session = this.findSession(prod, sessionMap);
      const lineEntry = session?.dailyLineTime?.find(d => d.lineId === prod.lineId);
      totalOvertime += lineEntry?.overtimeHours || 0;
      totalDowntime += lineEntry?.downtimeMinutes || 0;
    });

    const totalMixes = p.materials.reduce((s, m) => s + (m.mixCount || 0), 0);
    const totalCost = p.materials.reduce((s, m) => s + (m.totalCost || 0), 0);
    const totalSamples = p.qualityTests.length;
    const passed = p.qualityTests.filter(q => q.result === 'PASS').length;
    const failed = totalSamples - passed;
    const passRate = totalSamples > 0 ? ((passed / totalSamples) * 100).toFixed(1) : '0.0';

    return { totalPresses, totalProduced, totalReleased, totalOvertime, totalDowntime, totalMixes, totalCost, totalSamples, passed, failed, passRate };
  }

  private countUnique<T>(items: T[], key: keyof T): number {
    return new Set(items.map(i => i[key])).size;
  }

  private fmtDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  private fmtNum(n: number): string {
    return n.toLocaleString('en-US');
  }

  private fmtCurrency(n: number): string {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private buildFilename(p: ReportParams, ext: string): string {
    const type = p.type.charAt(0).toUpperCase() + p.type.slice(1);
    const today = p.range.endDate;
    return p.range.startDate === p.range.endDate
      ? `TPMS_${type}_Report_${today}.${ext}`
      : `TPMS_${type}_Report_${p.range.startDate}_to_${p.range.endDate}.${ext}`;
  }
}
