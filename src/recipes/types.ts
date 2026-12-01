import type { Category, Cuisine, Difficulty } from '../types';

/** [назва, кількість?, одиниця?]. Лише назва — означає «за смаком». */
export type Ing = [name: string, qty?: number, unit?: string];

export interface RecipeDef {
  /** стабільний ідентифікатор, він же ім'я фото: public/photos/<key>.jpg */
  key: string;
  name: string;
  category: Category;
  /** кухня світу */
  cuisine?: Cuisine;
  /** ккал на одну порцію */
  calories: number;
  /** хвилин */
  time: number;
  difficulty: Difficulty;
  servings: number;
  ingredients: Ing[];
  steps: string[];
  tags?: string[];
  /** поради й варіанти, показуються під рецептом */
  notes?: string;
}
