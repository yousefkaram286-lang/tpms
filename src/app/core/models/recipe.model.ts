export interface RecipeItem {
  materialId: string;
  quantity: number;
}

export interface Recipe {
  id: string;
  productId: string;
  items: RecipeItem[];
  createdAt: string;
  updatedAt?: string;
}
