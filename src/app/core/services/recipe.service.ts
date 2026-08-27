import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { StorageService } from './storage.service';
import { STORE_NAMES } from '../constants/storage.constants';
import { Recipe } from '../models/recipe.model';

@Injectable({
  providedIn: 'root'
})
export class RecipeService {
  private storageService = inject(StorageService);
  private storeName = STORE_NAMES.RECIPES;

  getAll(): Observable<Recipe[]> {
    return this.storageService.getAll<Recipe>(this.storeName);
  }

  getById(id: string): Observable<Recipe | undefined> {
    return this.storageService.getById<Recipe>(this.storeName, id);
  }

  getByProduct(productId: string): Observable<Recipe[]> {
    return this.getAll().pipe(
      map(recipes => recipes.filter(r => r.productId === productId))
    );
  }

  create(recipe: Recipe): Observable<Recipe> {
    return this.storageService.add<Recipe>(this.storeName, recipe);
  }

  update(recipe: Recipe): Observable<Recipe> {
    return this.storageService.update<Recipe>(this.storeName, recipe);
  }

  delete(id: string): Observable<void> {
    return this.storageService.delete(this.storeName, id);
  }
}
