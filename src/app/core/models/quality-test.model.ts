export interface QualityTest {
  id: string;
  date: string;
  productId: string;
  productName: string;
  lineId?: string;
  lineName?: string;
  sample: string;
  testDate: string;
  strength: number;
  standardStrength: number;
  result: 'PASS' | 'FAIL';
  createdAt: string;
  updatedAt?: string;
}
