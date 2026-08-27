export interface MaterialTransactionItem {
  materialId: string;
  materialName: string;
  unit: string;
  recipePerMix: number;
  theoreticalQuantity: number;
  actualQuantity: number;
  variance: number;
  unitCost: number;
  totalCost: number;
}

export interface MaterialRecord {
  id: string;
  date: string;
  shiftId: string;
  lineId: string;
  productId: string;
  mixCount: number;

  materials: MaterialTransactionItem[];
  totalCost: number;

  operator: string;
  notes?: string;

  createdAt: string;
  updatedAt?: string;
}
