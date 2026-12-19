import { CUISINES, type Category, type Cuisine, type Difficulty, type Dish } from './types';
import { SEED } from './seed';
import { CUISINE_FIX } from './recipes/cuisines';
import { norm, uid } from './util';
import { subsOf } from './subcategories';
import { IDB_PREFIX, resolvePhoto, savePhoto } from './photos';

export { norm, uid, fmtQty } from './util';

/** Продукти, які вважаються «завжди є вдома» в режимі «що є в холодильнику». */
export const BASICS = new Set(['сіль', 'перець чорний', 'вода', 'олія', 'цукор']);

/* ---------- storage ---------- */

const KEY = 'food.dishes.v1';

/** id прикладів, які вже колись пропонувалися користувачу (щоб видалені не поверталися). */
const SEEN_KEY = 'food.seenSeeds';

/** Приклади, які перенесли в іншу категорію. */
const MOVED_SEEDS = new Set(['r-tzatziki']);

/** Приклади, прибрані з бази: видаляються і зі збережених страв (якщо користувач їх не змінював). */
const REMOVED_SEEDS = new Set([
  'r-buckwheat-salad', 'r-capercaillie-nest-salad', 'r-sour-cream-gravy',
  'r-chicken-hearts-sour-cream', 'r-buckwheat-salo', 'r-baked-syrnyky',
  'r-cottage-casserole-raisins', 'r-cottage-casserole-flourless', 'r-cottage-casserole-classic',
  'seed-3', 'r-chicken-buckwheat',
]);

/** Перейменовані приклади: стара назва → нова (якщо людина сама назву не міняла). */
const RENAMED: Record<string, [string, string]> = {
  'r-english-scones': ['Англійські сконі', 'Англійські скони'],
};

/** Прибирає з даних (напр. отриманих з іншого пристрою) приклади, які вже видалено з бази. */
export function dropRemovedSeeds(list: Dish[]): Dish[] {
  return list.filter((d) => !(REMOVED_SEEDS.has(d.id) && !d.favorite && !d.cookedCount));
}

function markSeedsSeen() {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(SEED.map((d) => d.id)));
  } catch {
    /* ignore */
  }
}

export function loadDishes(): Dish[] {
  let result: Dish[] | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as Dish[];
      if (Array.isArray(data)) {
        // приклади, збережені до появи фото/кухні, отримують їх з бази прикладів
        const seedById = new Map(SEED.map((d) => [d.id, d]));
        const kept = data.filter((d) => !(REMOVED_SEEDS.has(d.id) && !d.favorite && !d.cookedCount));
        let changed = kept.length !== data.length;
        // одноразове уточнення кухонь для вже збережених прикладів
        const fixCuisine = localStorage.getItem('food.cuisineFix') !== '4';
        if (fixCuisine) localStorage.setItem('food.cuisineFix', '4');
        const migrated = kept.map((d) => {
          const s = seedById.get(d.id);
          const fixed = fixCuisine ? CUISINE_FIX.get(d.id) : undefined;
          if (fixed && fixed !== d.cuisine) {
            changed = true;
            d = { ...d, cuisine: fixed };
          }
          // приклади, перенесені в іншу категорію (напр. цацикі → соуси), якщо користувач їх не змінював
          if (s && MOVED_SEEDS.has(d.id) && d.category !== s.category && JSON.stringify(d.ingredients) === JSON.stringify(s.ingredients)) {
            changed = true;
            d = { ...d, category: s.category, tags: s.tags };
          }
          const rn = RENAMED[d.id];
          if (rn && d.name === rn[0]) {
            changed = true;
            d = { ...d, name: rn[1] };
          }
          if (!s || (d.photo !== undefined && d.cuisine)) return d;
          changed = true;
          return { ...d, photo: d.photo === undefined ? s.photo : d.photo, cuisine: d.cuisine ?? s.cuisine };
        });
        // нові приклади з оновлень додаються, але ті, що користувач видалив, — ні
        let seen: string[] | null = null;
        try {
          seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
        } catch {
          /* ignore */
        }
        if (!Array.isArray(seen)) seen = SEED.filter((d) => /^seed-\d+$/.test(d.id)).map((d) => d.id);
        const have = new Set(migrated.map((d) => d.id));
        const seenSet = new Set(seen);
        const added = SEED.filter((d) => !have.has(d.id) && !seenSet.has(d.id));
        result = [...migrated, ...structuredClone(added)];
        if (added.length || changed) saveDishes(result);
      }
    }
  } catch {
    /* ignore */
  }
  markSeedsSeen();
  return result ?? structuredClone(SEED);
}

export function saveDishes(dishes: Dish[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(dishes));
  } catch {
    /* ignore */
  }
}

export async function exportDishes(dishes: Dish[]) {
  // фото з браузера вбудовуємо у файл, щоб їх можна було перенести на інший пристрій
  const withPhotos = await Promise.all(
    dishes.map(async (d) =>
      d.photo?.startsWith(IDB_PREFIX) ? { ...d, photo: await resolvePhoto(d.photo).catch(() => undefined) } : d,
    ),
  );
  const blob = new Blob([JSON.stringify(withPhotos, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `stravy-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function parseImport(text: string): Promise<Dish[]> {
  const data = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error('Файл має містити масив страв');
  for (const d of data as Partial<Dish>[]) {
    if (!d.name || !Array.isArray(d.ingredients)) throw new Error('Неправильний формат страви');
  }
  return Promise.all(data.map(async (d: Partial<Dish>): Promise<Dish> => {
    let photo = d.photo;
    if (photo?.startsWith('data:')) photo = await savePhoto(photo);
    else if (photo?.startsWith(IDB_PREFIX)) photo = undefined;
    return {
      photo,
      id: d.id ?? uid(),
      name: d.name!,
      category: d.category ?? 'main',
      cuisine: d.cuisine,
      calories: Number(d.calories) || 0,
      time: Number(d.time) || 0,
      difficulty: (d.difficulty ?? 1) as Difficulty,
      servings: Number(d.servings) || 1,
      ingredients: d.ingredients!,
      steps: d.steps ?? [],
      tags: d.tags ?? [],
      notes: d.notes,
      favorite: !!d.favorite,
      cookedCount: d.cookedCount ?? 0,
      lastCooked: d.lastCooked,
      createdAt: d.createdAt ?? Date.now(),
    };
  }));
}

/* ---------- filters ---------- */

export type ProductMode = 'contains' | 'pantry';

export interface Filters {
  search: string;
  categories: Category[];
  /** підкатегорія (діє, коли обрано одну категорію) */
  sub: string | null;
  cuisines: Cuisine[];
  difficulties: Difficulty[];
  maxTime: number | null;
  calMin: number | null;
  calMax: number | null;
  include: string[];
  exclude: string[];
  productMode: ProductMode;
  maxMissing: number;
  favoritesOnly: boolean;
  /** лише рецепти від інших людей */
  fromFriends?: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  search: '',
  categories: [],
  sub: null,
  cuisines: [],
  difficulties: [],
  maxTime: null,
  calMin: null,
  calMax: null,
  include: [],
  exclude: [],
  productMode: 'contains',
  maxMissing: 0,
  favoritesOnly: false,
};

export function activeFilterCount(f: Filters): number {
  let c = 0;
  if (f.categories.length) c++;
  if (f.cuisines.length) c++;
  if (f.difficulties.length) c++;
  if (f.maxTime) c++;
  if (f.calMin != null || f.calMax != null) c++;
  if (f.include.length) c++;
  if (f.exclude.length) c++;
  if (f.favoritesOnly) c++;
  if (f.fromFriends) c++;
  return c;
}

export interface Match {
  dish: Dish;
  /** продукти, яких бракує (режим «що є в холодильнику») */
  missing: string[];
}

export function applyFilters(dishes: Dish[], f: Filters): Match[] {
  const q = norm(f.search);
  const include = new Set(f.include.map(norm));
  const exclude = new Set(f.exclude.map(norm));
  const out: Match[] = [];

  for (const d of dishes) {
    const ings = d.ingredients.map((x) => norm(x.name));

    if (q) {
      const hay = [d.name, ...d.tags, ...ings, d.cuisine ? CUISINES[d.cuisine] : ''].map(norm).join(' | ');
      if (!hay.includes(q)) continue;
    }
    if (f.categories.length && !f.categories.includes(d.category)) continue;
    if (f.sub && f.categories.length === 1 && !subsOf(d).has(f.sub)) continue;
    if (f.cuisines.length && !f.cuisines.includes(d.cuisine ?? 'international')) continue;
    if (f.difficulties.length && !f.difficulties.includes(d.difficulty)) continue;
    if (f.maxTime && d.time > f.maxTime) continue;
    if (f.calMin != null && d.calories < f.calMin) continue;
    if (f.calMax != null && d.calories > f.calMax) continue;
    if (f.favoritesOnly && !d.favorite) continue;
    if (f.fromFriends && !d.author) continue;
    if (exclude.size && ings.some((x) => exclude.has(x))) continue;

    let missing: string[] = [];
    if (include.size) {
      if (f.productMode === 'contains') {
        if (![...include].every((p) => ings.includes(p))) continue;
      } else {
        missing = ings.filter((x) => !BASICS.has(x) && !include.has(x));
        if (missing.length > f.maxMissing) continue;
      }
    }
    out.push({ dish: d, missing });
  }
  return out;
}

export type SortKey = 'rating' | 'name' | 'cal-asc' | 'cal-desc' | 'time' | 'difficulty' | 'popular' | 'new' | 'missing';

export const SORT_LABELS: Record<SortKey, string> = {
  name: 'За назвою',
  rating: 'Моя оцінка',
  'cal-asc': 'Калорії ↑',
  'cal-desc': 'Калорії ↓',
  time: 'Найшвидші',
  difficulty: 'Найлегші',
  popular: 'Найчастіше готую',
  new: 'Нові спочатку',
  missing: 'Менше докуповувати',
};

export function sortMatches(list: Match[], key: SortKey): Match[] {
  const arr = [...list];
  const byName = (a: Match, b: Match) => a.dish.name.localeCompare(b.dish.name, 'uk');
  const cmp: Record<SortKey, (a: Match, b: Match) => number> = {
    name: byName,
    rating: (a, b) => (b.dish.rating ?? 0) - (a.dish.rating ?? 0) || b.dish.cookedCount - a.dish.cookedCount || byName(a, b),
    'cal-asc': (a, b) => a.dish.calories - b.dish.calories,
    'cal-desc': (a, b) => b.dish.calories - a.dish.calories,
    time: (a, b) => a.dish.time - b.dish.time,
    difficulty: (a, b) => a.dish.difficulty - b.dish.difficulty || a.dish.time - b.dish.time,
    popular: (a, b) => b.dish.cookedCount - a.dish.cookedCount || byName(a, b),
    new: (a, b) => b.dish.createdAt - a.dish.createdAt,
    missing: (a, b) => a.missing.length - b.missing.length || byName(a, b),
  };
  return arr.sort(cmp[key]);
}

/** Усі продукти з бази, відсортовані за частотою використання. */
export function allIngredients(dishes: Dish[]): string[] {
  const freq = new Map<string, number>();
  for (const d of dishes) {
    for (const ing of d.ingredients) {
      const k = norm(ing.name);
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'uk')).map(([k]) => k);
}

/* ---------- randomizer ---------- */

function weight(d: Dish): number {
  let w = 1;
  if (d.favorite) w *= 1.6;
  if (d.rating) w *= d.rating >= 8 ? 1.5 : d.rating <= 4 ? 0.4 : 1;
  if (d.lastCooked) {
    const days = (Date.now() - d.lastCooked) / 864e5;
    if (days < 3) w *= 0.15;
    else if (days < 7) w *= 0.5;
  }
  return w;
}

/** Зважений рандом: улюблені випадають частіше, нещодавно приготовані — рідше. */
export function pickRandom(pool: Dish[], avoidId?: string): Dish | null {
  const list = pool.length > 1 && avoidId ? pool.filter((d) => d.id !== avoidId) : pool;
  if (!list.length) return null;
  const total = list.reduce((s, d) => s + weight(d), 0);
  let r = Math.random() * total;
  for (const d of list) {
    r -= weight(d);
    if (r <= 0) return d;
  }
  return list[list.length - 1];
}
