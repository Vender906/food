import type { Category, Dish } from './types';
import { BASICS, norm, uid } from './logic';

/* ---------- модель ---------- */

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEALS: Record<MealSlot, string> = {
  breakfast: 'Сніданок',
  lunch: 'Обід',
  dinner: 'Вечеря',
  snack: 'Перекус',
};
export const MEAL_KEYS = Object.keys(MEALS) as MealSlot[];

export interface PlanItem {
  id: string;
  dishId: string;
  /** скільки порцій з'їсти */
  servings: number;
}

export type DayPlan = Partial<Record<MealSlot, PlanItem[]>>;
/** ключ — дата у форматі YYYY-MM-DD */
export type Plan = Record<string, DayPlan>;

/** Яка категорія страв найкраще пасує до прийому їжі (для підказок і автопідбору). */
export const SLOT_CATEGORIES: Record<MealSlot, Category[]> = {
  breakfast: ['breakfast'],
  lunch: ['soup', 'main'],
  dinner: ['main', 'salad'],
  snack: ['snack', 'dessert', 'drink'],
};

export function slotFor(c: Category): MealSlot {
  if (c === 'breakfast') return 'breakfast';
  if (c === 'soup') return 'lunch';
  if (c === 'main' || c === 'salad' || c === 'sauce') return 'dinner';
  return 'snack';
}

/* ---------- збереження ---------- */

const PLAN_KEY = 'food.plan.v1';
const GOAL_KEY = 'food.calGoal';

export function loadPlan(): Plan {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN_KEY) ?? '{}');
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

export function savePlan(p: Plan) {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function loadGoal(): number {
  const n = Number(localStorage.getItem(GOAL_KEY));
  return n > 0 ? n : 2000;
}

export function saveGoal(n: number) {
  try {
    localStorage.setItem(GOAL_KEY, String(n));
  } catch {
    /* ignore */
  }
}

/* ---------- дати ---------- */

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/** Понеділок тижня, до якого належить дата. */
export function weekStart(iso: string): string {
  const d = parseIso(iso);
  const dow = (d.getDay() + 6) % 7; // 0 = понеділок
  d.setDate(d.getDate() - dow);
  return isoDate(d);
}

export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export const todayIso = () => isoDate(new Date());

const WEEKDAYS = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', "П'ятниця", 'Субота'];
const WEEKDAYS_SHORT = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export function dayName(iso: string, short = false) {
  return (short ? WEEKDAYS_SHORT : WEEKDAYS)[parseIso(iso).getDay()];
}

export function dayLabel(iso: string) {
  return parseIso(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
}

export function weekRangeLabel(start: string) {
  const a = parseIso(start);
  const b = parseIso(addDays(start, 6));
  const sameMonth = a.getMonth() === b.getMonth();
  const left = a.toLocaleDateString('uk-UA', sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' });
  const right = b.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
  return `${left} – ${right}`;
}

/* ---------- операції з планом ---------- */

export function addItem(plan: Plan, day: string, slot: MealSlot, dishId: string, servings = 1): Plan {
  const d = plan[day] ?? {};
  return { ...plan, [day]: { ...d, [slot]: [...(d[slot] ?? []), { id: uid(), dishId, servings }] } };
}

export function updateItem(plan: Plan, day: string, slot: MealSlot, id: string, patch: Partial<PlanItem> | null): Plan {
  const d = plan[day] ?? {};
  const list = d[slot] ?? [];
  const next = patch === null ? list.filter((x) => x.id !== id) : list.map((x) => (x.id === id ? { ...x, ...patch } : x));
  return { ...plan, [day]: { ...d, [slot]: next } };
}

export function clearDays(plan: Plan, days: string[]): Plan {
  const next = { ...plan };
  for (const d of days) delete next[d];
  return next;
}

export function dayItems(day: DayPlan | undefined): { slot: MealSlot; item: PlanItem }[] {
  if (!day) return [];
  return MEAL_KEYS.flatMap((slot) => (day[slot] ?? []).map((item) => ({ slot, item })));
}

export function slotCalories(items: PlanItem[] | undefined, byId: Map<string, Dish>): number {
  return (items ?? []).reduce((s, it) => s + (byId.get(it.dishId)?.calories ?? 0) * it.servings, 0);
}

export function dayCalories(day: DayPlan | undefined, byId: Map<string, Dish>): number {
  return MEAL_KEYS.reduce((s, slot) => s + slotCalories(day?.[slot], byId), 0);
}

/* ---------- автопідбір ---------- */

/** Заповнює порожні прийоми їжі випадковими стравами, намагаючись вкластися в денну ціль. */
export function autofill(plan: Plan, days: string[], dishes: Dish[], goal: number): Plan {
  const share: Record<MealSlot, number> = { breakfast: 0.25, lunch: 0.35, dinner: 0.3, snack: 0.1 };
  const used = new Set<string>();
  for (const d of days) for (const { item } of dayItems(plan[d])) used.add(item.dishId);
  // з кращих за калорійністю (з перевагою улюбленим і частим) беремо випадкову — так меню різноманітне
  const pickNear = (cats: Category[], target: number): Dish | null => {
    const pool = dishes.filter((d) => cats.includes(d.category) && d.calories > 0 && d.time <= 180 && !used.has(d.id));
    if (!pool.length) return null;
    const top = pool
      .map((d) => ({ d, s: Math.abs(d.calories - target) / target - (d.favorite ? 0.3 : 0) - Math.min(d.cookedCount, 5) * 0.03 }))
      .sort((a, b) => a.s - b.s)
      .slice(0, 8);
    const pick = top[Math.floor(Math.random() * top.length)].d;
    used.add(pick.id);
    return pick;
  };
  let next = plan;
  for (const day of days) {
    for (const slot of MEAL_KEYS) {
      if (slot === 'snack' || (next[day]?.[slot]?.length ?? 0) > 0) continue;
      const target = goal * share[slot];
      if (slot === 'lunch') {
        // обід по-домашньому: суп, а якщо калорій замало — ще друга страва
        const soup = pickNear(['soup'], target * 0.4);
        if (soup) next = addItem(next, day, slot, soup.id);
        const rest = target - (soup?.calories ?? 0);
        const second = rest > 200 ? pickNear(['main'], rest) : null;
        if (second) next = addItem(next, day, slot, second.id);
        continue;
      }
      const pick = pickNear(SLOT_CATEGORIES[slot], target);
      if (pick) next = addItem(next, day, slot, pick.id);
    }
  }
  return next;
}

/* ---------- список покупок ---------- */

export interface ShopLine {
  key: string;
  name: string;
  qty?: number;
  unit?: string;
  /** у яких стравах використовується */
  dishes: string[];
}

export function shoppingList(plan: Plan, days: string[], byId: Map<string, Dish>): ShopLine[] {
  const map = new Map<string, ShopLine>();
  for (const day of days) {
    for (const { item } of dayItems(plan[day])) {
      const dish = byId.get(item.dishId);
      if (!dish) continue;
      const factor = item.servings / (dish.servings || 1);
      for (const ing of dish.ingredients) {
        const name = norm(ing.name);
        if (name === 'вода') continue;
        const toTaste = ing.qty == null;
        const unit = toTaste ? '' : (ing.unit ?? '');
        const key = toTaste ? `${name}|?` : `${name}|${unit}`;
        const line = map.get(key) ?? { key, name, unit: toTaste ? undefined : unit, dishes: [] };
        if (!toTaste) line.qty = (line.qty ?? 0) + (ing.qty ?? 0) * factor;
        if (!line.dishes.includes(dish.name)) line.dishes.push(dish.name);
        map.set(key, line);
      }
    }
  }
  // якщо продукт є і з кількістю, і «за смаком» — лишаємо лише рядок з кількістю
  const withQty = new Set([...map.values()].filter((l) => l.qty != null).map((l) => l.name));
  return [...map.values()]
    .filter((l) => l.qty != null || !withQty.has(l.name))
    .sort((a, b) => Number(BASICS.has(a.name)) - Number(BASICS.has(b.name)) || a.name.localeCompare(b.name, 'uk'));
}

/** Кількість для покупки: штуки — цілими вгору, грами й мілілітри — до десятків, решта — до десятих. */
export function shopQty(qty: number, unit = ''): number {
  const u = unit.toLowerCase();
  if (['шт', 'зубч.', 'пучок', 'банка', 'пакетик', 'упаковка'].includes(u)) return Math.max(1, Math.ceil(qty - 0.05));
  if (u === 'г' || u === 'мл') return qty < 10 ? Math.max(1, Math.round(qty)) : Math.ceil(qty / 10) * 10;
  return Math.max(0.1, Math.round(qty * 10) / 10);
}
