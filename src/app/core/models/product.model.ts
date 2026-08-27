export interface Product {
  id: string;
  name: string;
  piecesPerPress?: number;
  standardStrength: number;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}
