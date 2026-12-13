import type { Dish } from '../types';
import type { RecipeDef } from './types';
import { PART1 } from './part1';
import { PART2 } from './part2';
import { PART3 } from './part3';
import { PART4 } from './part4';
import { PART5 } from './part5';
import { PART6 } from './part6';
import { PART7 } from './part7';
import { PART8 } from './part8';
import { PART9 } from './part9';
import { PART10 } from './part10';
import { PART11 } from './part11';
import { PART12 } from './part12';
import { PART13 } from './part13';
import { PART14 } from './part14';
import { PART15 } from './part15';
import { PART16 } from './part16';
import { PART17 } from './part17';
import { PART18 } from './part18';
import { PART19 } from './part19';
import { PART20 } from './part20';
import { PART21 } from './part21';
import { PART22 } from './part22';
import { PART23 } from './part23';
import { PART24 } from './part24';
import { PART25 } from './part25';
import { PART26 } from './part26';
import { PART27 } from './part27';
import { PART28 } from './part28';
import { PART29 } from './part29';
import { PART30 } from './part30';

function fromDef(d: RecipeDef, i: number): Dish {
  return {
    id: `r-${d.key}`,
    name: d.name,
    category: d.category,
    cuisine: d.cuisine,
    calories: d.calories,
    time: d.time,
    difficulty: d.difficulty,
    servings: d.servings,
    ingredients: d.ingredients.map(([name, qty, unit]) =>
      qty == null && unit == null ? { name, unit: 'за смаком' } : { name, qty, unit },
    ),
    steps: d.steps,
    tags: d.tags ?? [],
    notes: d.notes,
    photo: `photos/${d.key}.jpg`,
    favorite: false,
    cookedCount: 0,
    createdAt: 1700000100000 + i,
  };
}

export const EXTRA_RECIPES: Dish[] = [...PART1, ...PART2, ...PART3, ...PART4, ...PART5, ...PART6, ...PART7, ...PART8, ...PART9, ...PART10, ...PART11, ...PART12, ...PART13, ...PART14, ...PART15, ...PART16, ...PART17, ...PART18, ...PART19, ...PART20, ...PART21, ...PART22, ...PART23, ...PART24, ...PART25, ...PART26, ...PART27, ...PART28, ...PART29, ...PART30].map(fromDef);
