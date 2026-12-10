import type { Cuisine } from './types';
import { uid } from './logic';

/* Дегустації: що скуштували (страва, вино, напій, десерт, продукт), де і чи сподобалось. */

export type TasteKind = 'dish' | 'wine' | 'drink' | 'dessert' | 'product';
export type Verdict = 'love' | 'ok' | 'no';

export interface Tasting {
  id: string;
  name: string;
  kind: TasteKind;
  verdict: Verdict;
  /** заклад, магазин або «вдома в мами» */
  place?: string;
  cuisine?: Cuisine;
  price?: string;
  note?: string;
  /** idb:<id> або url */
  photo?: string;
  /** YYYY-MM-DD */
  date: string;
  createdAt: number;
  updatedAt: number;
}

export const KINDS: Record<TasteKind, { label: string; plural: string }> = {
  dish: { label: 'Страва', plural: 'Страви' },
  wine: { label: 'Вино', plural: 'Вино' },
  drink: { label: 'Напій', plural: 'Напої' },
  dessert: { label: 'Десерт', plural: 'Десерти' },
  product: { label: 'Продукт', plural: 'Продукти' },
};
export const KIND_KEYS = Object.keys(KINDS) as TasteKind[];

export const VERDICTS: Record<Verdict, { label: string; emoji: string }> = {
  love: { label: 'Смакота', emoji: '😍' },
  ok: { label: 'Нормально', emoji: '🙂' },
  no: { label: 'Не моє', emoji: '👎' },
};
export const VERDICT_KEYS = Object.keys(VERDICTS) as Verdict[];

const KEY = 'food.tastings.v1';

export function loadTastings(): Tasting[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveTastings(list: Tasting[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* переповнене сховище — лишається в пам'яті */
  }
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function newTasting(patch: Partial<Tasting>): Tasting {
  const now = Date.now();
  return {
    id: 't-' + uid(),
    name: '',
    kind: 'dish',
    verdict: 'love',
    date: todayIso(),
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

/* ---------- швидке додавання: «Піца з грушею @ Челентано» ---------- */

const KIND_WORDS: [TasteKind, RegExp][] = [
  ['wine', /(^|[^а-яіїєґ])(вин|каберне|мерло|шардоне|рислінг|совіньйон|піно|ркацител|сапераві|просекко|шампан|ігрист|брют|пет-нат|портвейн|херес|кагор|wine)/i],
  ['drink', /(^|[^а-яіїєґ])(кав|капучин|лате|еспресо|американо|флет|раф|чай|матча|пив|ель|лагер|стаут|сидр|коктейл|негрон|апероль|спритц|лимонад|сік|смузі|какао|компот|узвар|настоянк|віскі|ром\b|джин|горілк|текіл|коньяк|вермут|квас)/i],
  ['dessert', /(^|[^а-яіїєґ])(торт|тірамісу|чізкейк|еклер|макарон|морозив|джелато|пиріжн|тістечк|круасан|синабон|брауні|панакот|штрудел|наполеон|медовик|пончик|донат|крем-брюле|фондан|мус\b|сорбет|вафл|млинц[іи]? з|сирник)/i],
  ['product', /(^|[^а-яіїєґ])(сир\b|сири\b|бри\b|камамбер|пармезан|горгонзол|ковбас|хамон|прошуто|салям|шоколад|йогурт|масло|олія|мед\b|соус з магазин|чипс|хліб|багет|оливк|паштет|кефір|молоко)/i],
];

export function guessKind(name: string): TasteKind {
  for (const [kind, re] of KIND_WORDS) if (re.test(name)) return kind;
  return 'dish';
}

/** «назва @ заклад» → { name, place } */
export function parseQuick(text: string): { name: string; place?: string } {
  const [name, ...rest] = text.split('@');
  const place = rest.join('@').trim();
  return { name: name.trim().replace(/\s+/g, ' '), place: place || undefined };
}

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = y === new Date().getFullYear();
  return date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
};
