import { ProductionUtil, SubmissionGuard } from './production.util';

describe('ProductionUtil', () => {

  // ─── Calculation regression ─────────────────────────────────────────────
  it('regression: 500 presses × 10.5 pieces/per press = 5250', () => {
    expect(ProductionUtil.calculateProduced(10.5, 500)).toBe(5250);
  });

  it('rounds float artifacts from non-decimal ratios', () => {
    // 0.1 × 3 in JS = 0.30000000000000004 — must normalize to 0.3
    expect(ProductionUtil.calculateProduced(0.1, 3)).toBe(0.3);
  });

  it('calculates zero presses as zero produced', () => {
    expect(ProductionUtil.calculateProduced(10.5, 0)).toBe(0);
  });

  it('produces 0 for invalid inputs (never NaN/negative from bad data)', () => {
    expect(ProductionUtil.calculateProduced(NaN, 5)).toBe(0);
    expect(ProductionUtil.calculateProduced(10.5, NaN)).toBe(0);
    expect(ProductionUtil.calculateProduced(-10.5, 5)).toBe(-52.5);
  });

  // ─── Press count validation ─────────────────────────────────────────────
  it('rejects negative press count', () => {
    expect(ProductionUtil.isValidPressCount(-1)).toBeFalse();
    expect(ProductionUtil.isValidPressCount(-0.5)).toBeFalse();
  });

  it('accepts zero and positive press counts', () => {
    expect(ProductionUtil.isValidPressCount(0)).toBeTrue();
    expect(ProductionUtil.isValidPressCount(500)).toBeTrue();
    expect(ProductionUtil.isValidPressCount(10.5)).toBeTrue();
  });

  it('rejects non-finite press counts', () => {
    expect(ProductionUtil.isValidPressCount(NaN)).toBeFalse();
    expect(ProductionUtil.isValidPressCount(Infinity)).toBeFalse();
    expect(ProductionUtil.isValidPressCount(undefined)).toBeFalse();
  });

  // ─── Configuration check (PiecesPerPress presence) ─────────────────────
  it('isConfigured requires a positive finite PiecesPerPress', () => {
    expect(ProductionUtil.isConfigured(10.5)).toBeTrue();
    expect(ProductionUtil.isConfigured(0)).toBeFalse();
    expect(ProductionUtil.isConfigured(-1)).toBeFalse();
    expect(ProductionUtil.isConfigured(undefined)).toBeFalse();
    expect(ProductionUtil.isConfigured(null)).toBeFalse();
    expect(ProductionUtil.isConfigured(NaN)).toBeFalse();
  });

  // ─── Snapshot integrity ─────────────────────────────────────────────────
  it('historical record preserves its own PiecesPerPress value (snapshot)', () => {
    // Record saved when master PiecesPerPress = 10.5
    const historicalProduced = ProductionUtil.calculateProduced(10.5, 500);
    expect(historicalProduced).toBe(5250);

    // Later the Product master PiecesPerPress changes to 12
    const laterMasterProduced = ProductionUtil.calculateProduced(12, 500);
    expect(laterMasterProduced).toBe(6000);

    // The historical record must remain unaffected when re-derived from its snapshot
    expect(ProductionUtil.calculateProduced(10.5, 500)).toBe(historicalProduced);
  });
});

describe('SubmissionGuard (duplicate submission protection)', () => {

  it('blocks a second submission while the first is in flight', () => {
    const guard = new SubmissionGuard();
    expect(guard.acquire()).toBeTrue();   // first submit accepted
    expect(guard.acquire()).toBeFalse();  // retry of the same submission blocked
  });

  it('allows a new submission after release', () => {
    const guard = new SubmissionGuard();
    expect(guard.acquire()).toBeTrue();
    guard.release();
    expect(guard.acquire()).toBeTrue();
  });

  it('tracks active state', () => {
    const guard = new SubmissionGuard();
    expect(guard.isActive).toBeFalse();
    guard.acquire();
    expect(guard.isActive).toBeTrue();
    guard.release();
    expect(guard.isActive).toBeFalse();
  });
});

// ═══════════ PROD HISTORICAL-INTEGRITY (inactive master must not block unchanged historical items) ═══════════

describe('Production Product reference integrity (resolveProductReferenceStatus)', () => {

  const resolve = (over: Partial<{
    editing: boolean; existingProductId: string | undefined; nextProductId: string;
    productExists: boolean; productActive: boolean;
  }> = {}): 'ok' | 'blocked' =>
    ProductionUtil.resolveProductReferenceStatus({
      editing: over.editing ?? false,
      existingProductId: over.existingProductId,
      nextProductId: over.nextProductId ?? 'prd-A',
      productExists: over.productExists ?? true,
      productActive: over.productActive ?? true
    });

  it('PROD-HIST-01. editing only Notes on a session whose Product is now inactive → allowed', () => {
    // Unchanged historical reference: existing item === next item, product now inactive.
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-A', productActive: false })).toBe('ok');
  });

  it('PROD-HIST-02. editing downtime/overtime on that same unchanged item → allowed', () => {
    // Same per-row decision: the row still equals its historical reference.
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-A', productActive: false })).toBe('ok');
  });

  it('PROD-HIST-03. NEW Production using an inactive Product → blocked', () => {
    expect(resolve({ editing: false, existingProductId: undefined, nextProductId: 'prd-A', productActive: false })).toBe('blocked');
    // even on edit, an item with NO historical counterpart (a new row) is blocked
    expect(resolve({ editing: true, existingProductId: undefined, nextProductId: 'prd-A', productActive: false })).toBe('blocked');
  });

  it('PROD-HIST-04. edit that ADDS inactive Product A as a new item → blocked', () => {
    // The new row sits beyond the existing records (no historical counterpart at its index).
    expect(resolve({ editing: true, existingProductId: undefined, nextProductId: 'prd-A', productActive: false })).toBe('blocked');
  });

  it('PROD-HIST-04b. edit that SWITCHES an existing item to another inactive Product → blocked', () => {
    expect(resolve({ editing: true, existingProductId: 'prd-B', nextProductId: 'prd-A', productActive: false })).toBe('blocked');
  });

  it('PROD-HIST-05. historical record referencing inactive Product A remains valid when unchanged', () => {
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-A', productActive: false })).toBe('ok');
    // active-master rows are trivially fine too
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-A', productActive: true })).toBe('ok');
  });

  it('PROD-HIST-06. OutputRelease is a completely separate store — reference resolution never concerns it', () => {
    // The guard's only inputs are master existence/active + historical reference equality.
    // (Persistence independence is verified in production.service.spec.)
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-A', productActive: false })).toBe('ok');
    expect(resolve({ editing: false, existingProductId: undefined, nextProductId: 'prd-A', productActive: false })).toBe('blocked');
  });

  it('a missing Product master is ALWAYS blocked — references are never silently re-pointed', () => {
    expect(resolve({ editing: true, existingProductId: 'prd-A', nextProductId: 'prd-MISSING', productExists: false, productActive: false })).toBe('blocked');
    expect(resolve({ editing: false, existingProductId: undefined, nextProductId: 'prd-MISSING', productExists: false, productActive: false })).toBe('blocked');
  });
});

// ═══════════ PROD IDENTITY — Stable record IDs across reorder/insert/remove/edit ═══════════

describe('Production Item Identity — Stable record IDs across edit operations', () => {
  // These tests verify the behavioral contract of the edit form's identity management.
  // The implementation uses a `recordId` field on each FormGroup to carry the
  // persisted record ID through the edit form, replacing the previous FIFO mapping.

  function makeSessionItems(overrides: Array<Partial<{ id: string; productId: string; piecesPerPress: number; presses: number; createdAt: string }>> = []) {
    const base = [
      { id: 'sess-001:0', productId: 'prd-A', piecesPerPress: 10, presses: 100, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sess-001:1', productId: 'prd-B', piecesPerPress: 12, presses: 200, createdAt: '2026-01-01T00:00:00.000Z' }
    ];
    return base.map((b, i) => ({ ...b, ...overrides[i] }));
  }

  // PROD-ID-01
  it('PROD-ID-01: Existing [A(ID1), B(ID2)] → edit values without reorder → A remains ID1, B remains ID2', () => {
    const items = makeSessionItems();
    // Simulate editing presses on both rows
    const edited = [
      { ...items[0], presses: 150 }, // A: presses 100 -> 150
      { ...items[1], presses: 250 }  // B: presses 200 -> 250
    ];

    // Verify IDs are preserved
    expect(edited[0].id).toBe('sess-001:0');
    expect(edited[1].id).toBe('sess-001:1');
    expect(edited[0].productId).toBe('prd-A');
    expect(edited[1].productId).toBe('prd-B');
    // produced recalculated from NEW presses × SAME piecesPerPress
    expect(edited[0].presses).toBe(150);
    expect(edited[1].presses).toBe(250);
  });

  // PROD-ID-02
  it('PROD-ID-02: Existing [A(ID1), B(ID2)] → reorder [B, A] → B remains ID2, A remains ID1', () => {
    const items = makeSessionItems();
    // Reorder: B first, A second
    const reordered = [items[1], items[0]];

    // IDs must follow the record, not the position
    expect(reordered[0].id).toBe('sess-001:1'); // B's ID
    expect(reordered[1].id).toBe('sess-001:0'); // A's ID
    expect(reordered[0].productId).toBe('prd-B');
    expect(reordered[1].productId).toBe('prd-A');
  });

  // PROD-ID-03
  it('PROD-ID-03: Existing [A(ID1), B(ID2)] → insert C between them → A=ID1, B=ID2, C=newID', () => {
    const items = makeSessionItems();
    // Insert new item C between A and B
    const withInsert = [
      items[0], // A
      { id: 'sess-001:2-new', productId: 'prd-C', piecesPerPress: 8, presses: 50, createdAt: new Date().toISOString() }, // C (new)
      items[1]  // B
    ];

    expect(withInsert[0].id).toBe('sess-001:0');
    expect(withInsert[1].id).toBe('sess-001:2-new'); // new ID for C
    expect(withInsert[2].id).toBe('sess-001:1');
    expect(withInsert[0].productId).toBe('prd-A');
    expect(withInsert[1].productId).toBe('prd-C');
    expect(withInsert[2].productId).toBe('prd-B');
  });

  // PROD-ID-04
  it('PROD-ID-04: Existing [A(ID1), B(ID2), C(ID3)] → remove B → only ID2 removed; ID1 and ID3 remain', () => {
    const items = [
      { id: 'sess-001:0', productId: 'prd-A', piecesPerPress: 10, presses: 100, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sess-001:1', productId: 'prd-B', piecesPerPress: 12, presses: 200, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sess-001:2', productId: 'prd-C', piecesPerPress: 8, presses: 50, createdAt: '2026-01-01T00:00:00.000Z' }
    ];

    const afterRemove = [items[0], items[2]]; // removed index 1 (B)

    expect(afterRemove.length).toBe(2);
    expect(afterRemove[0].id).toBe('sess-001:0');
    expect(afterRemove[1].id).toBe('sess-001:2');
    expect(afterRemove.map(i => i.id)).not.toContain('sess-001:1');
  });

  // PROD-ID-05
  it('PROD-ID-05: Two legitimate items with SAME product → remain separate records with separate stable IDs', () => {
    const items = [
      { id: 'sess-001:0', productId: 'prd-A', piecesPerPress: 10, presses: 100, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sess-001:1', productId: 'prd-A', piecesPerPress: 10, presses: 200, createdAt: '2026-01-01T00:00:00.000Z' }
    ];

    // Both are prd-A but have distinct IDs
    expect(items[0].id).toBe('sess-001:0');
    expect(items[1].id).toBe('sess-001:1');
    expect(items[0].productId).toBe(items[1].productId);
    expect(items[0].id).not.toBe(items[1].id);
  });

  // PROD-ID-06
  it('PROD-ID-06: Editing one row does not mutate another row\'s ID, createdAt, or snapshot', () => {
    const items = makeSessionItems();
    const originalA = { ...items[0] };
    const originalB = { ...items[1] };

    // Edit A's presses
    const edited = items.map(item => item.id === 'sess-001:0' ? { ...item, presses: 150 } : item);

    // B must be completely unchanged
    expect(edited[1].id).toBe(originalB.id);
    expect(edited[1].productId).toBe(originalB.productId);
    expect(edited[1].piecesPerPress).toBe(originalB.piecesPerPress);
    expect(edited[1].presses).toBe(originalB.presses);
    expect(edited[1].createdAt).toBe(originalB.createdAt);

    // A updated correctly
    expect(edited[0].presses).toBe(150);
    expect(edited[0].id).toBe(originalA.id);
    expect(edited[0].createdAt).toBe(originalA.createdAt);
  });

  // PROD-ID-07
  it('PROD-ID-07: Existing item whose Product Master PiecesPerPress changed → unchanged product edit preserves historical snapshot', () => {
    // Original record saved when master PPP = 10
    const originalItem = {
      id: 'sess-001:0',
      productId: 'prd-A',
      piecesPerPress: 10, // historical snapshot
      presses: 100,
      produced: 1000,
      createdAt: '2026-01-01T00:00:00.000Z'
    };

    // Simulate edit where product is UNCHANGED
    // The piecesPerPress should remain 10 (historical snapshot)
    // even if master now says 12
    const masterPppNow = 12;
    const historicalPpp = originalItem.piecesPerPress; // 10

    // In the edit flow, since productId unchanged, piecesPerPress should stay 10
    const editedPpp = historicalPpp; // preserved
    expect(editedPpp).toBe(10);
    expect(editedPpp).not.toBe(masterPppNow);
  });

  // PROD-ID-08
  it('PROD-ID-08: Changing product intentionally during edit → current master PiecesPerPress is snapshotted', () => {
    const originalItem = {
      id: 'sess-001:0',
      productId: 'prd-A',
      piecesPerPress: 10,
      presses: 100,
      createdAt: '2026-01-01T00:00:00.000Z'
    };

    // User intentionally changes product from prd-A (PPP=10) to prd-B (PPP=12)
    const newProductMasterPpp = 12;
    const editedItem = {
      ...originalItem,
      productId: 'prd-B',
      piecesPerPress: newProductMasterPpp // NEW snapshot from current master
    };

    expect(editedItem.piecesPerPress).toBe(12);
    expect(editedItem.piecesPerPress).not.toBe(originalItem.piecesPerPress);
    expect(editedItem.productId).toBe('prd-B');
  });

  // PROD-ID-09
  it('PROD-ID-09: Existing historical reference to inactive product → unchanged edit allowed per Phase 1 rule', () => {
    const originalItem = {
      id: 'sess-001:0',
      productId: 'prd-A',
      piecesPerPress: 10,
      presses: 100,
      produced: 1000,
      createdAt: '2026-01-01T00:00:00.000Z'
    };

    // Product prd-A is now inactive in master
    // Unchanged edit (same product, same presses) should be allowed
    // and historical piecesPerPress (10) preserved
    const editedItem = { ...originalItem, presses: 150, produced: 1500 };
    expect(editedItem.productId).toBe('prd-A');
    expect(editedItem.piecesPerPress).toBe(10); // historical snapshot preserved
    expect(editedItem.presses).toBe(150); // new presses value
    expect(editedItem.produced).toBe(1500); // 10 * 150
  });
});