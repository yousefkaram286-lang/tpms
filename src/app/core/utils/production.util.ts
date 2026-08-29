export class ProductionUtil {
  static calculateProduced(piecesPerPress: number, presses: number): number {
    const pieces = Number(piecesPerPress) || 0;
    const count = Number(presses) || 0;
    if (!Number.isFinite(pieces) || !Number.isFinite(count)) return 0;
    return Math.round(pieces * count * 1e6) / 1e6;
  }

  static isConfigured(piecesPerPress: number | undefined | null): boolean {
    return (
      typeof piecesPerPress === 'number' &&
      Number.isFinite(piecesPerPress) &&
      piecesPerPress > 0
    );
  }

  static isValidPressCount(presses: number | undefined | null): boolean {
    return (
      typeof presses === 'number' &&
      Number.isFinite(presses) &&
      presses >= 0
    );
  }
}

export class SubmissionGuard {
  private active = false;

  acquire(): boolean {
    if (this.active) return false;
    this.active = true;
    return true;
  }

  release(): void {
    this.active = false;
  }

  get isActive(): boolean {
    return this.active;
  }
}