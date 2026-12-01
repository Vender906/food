import type { Dish } from './types';
import { norm } from './util';
import { NUTRITION, UNIT_WEIGHTS } from './nutrition-data';

export interface Macros {
  protein: number;
  fat: number;
  carbs: number;
  kcal: number;
}

/** Типова вага одиниці, якщо для продукту немає своєї. */
const DEFAULT_UNIT: Record<string, number> = {
  'г': 1, 'кг': 1000, 'мл': 1, 'л': 1000,
  'ст.л.': 15, 'ч.л.': 5, 'склянка': 200, 'зубч.': 5, 'пучок': 30, 'дрібка': 0.5,
  'банка': 400, 'пакетик': 10, 'скибочка': 25, 'скибки': 25, 'гілочка': 2, 'см': 5, 'шт': 100,
};

function grams(name: string, qty: number, unit = ''): number {
  const u = unit.trim();
  const own = UNIT_WEIGHTS[name]?.[u];
  if (own != null) return qty * own;
  const def = DEFAULT_UNIT[u];
  return def != null ? qty * def : 0;
}

const cache = new WeakMap<Dish, Macros | null>();

/**
 * БЖВ на одну порцію. Співвідношення рахуємо з продуктів рецепта, а абсолютні значення
 * підганяємо під калорійність страви (вона вказана в рецепті й узгоджена з рештою застосунку).
 * Повертає null, якщо продуктів з відомою поживністю замало для оцінки.
 */
export function macrosOf(d: Dish): Macros | null {
  if (cache.has(d)) return cache.get(d)!;
  let p = 0, f = 0, c = 0;
  for (const ing of d.ingredients) {
    if (ing.qty == null) continue;
    const name = norm(ing.name);
    const n = NUTRITION[name];
    if (!n) continue;
    const g = grams(name, ing.qty, ing.unit);
    p += (n[0] * g) / 100;
    f += (n[1] * g) / 100;
    c += (n[2] * g) / 100;
  }
  const raw = 4 * p + 9 * f + 4 * c;
  let res: Macros | null = null;
  if (raw > 20) {
    const servings = d.servings || 1;
    const perServing = raw / servings;
    // якщо калорійність у рецепті не вказана — беремо розраховану
    const kcal = d.calories > 0 ? d.calories : perServing;
    const k = kcal / perServing / servings;
    res = { protein: p * k, fat: f * k, carbs: c * k, kcal };
  }
  cache.set(d, res);
  return res;
}

export function addMacros(a: Macros, b: Macros, times = 1): Macros {
  return { protein: a.protein + b.protein * times, fat: a.fat + b.fat * times, carbs: a.carbs + b.carbs * times, kcal: a.kcal + b.kcal * times };
}

export const ZERO: Macros = { protein: 0, fat: 0, carbs: 0, kcal: 0 };

/** Рекомендований розподіл денної цілі: 25% білки, 30% жири, 45% вуглеводи. */
export function macroGoals(kcal: number): Macros {
  return { protein: (kcal * 0.25) / 4, fat: (kcal * 0.3) / 9, carbs: (kcal * 0.45) / 4, kcal };
}

export const g = (n: number) => Math.round(n);
