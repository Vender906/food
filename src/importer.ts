import type { Category, Ingredient } from './types';
import { norm } from './util';

/**
 * Імпорт рецепта за посиланням. Сторінку завантажує сервер застосунку (/api/fetch), бо браузер
 * не може читати чужі сайти. Розбираємо розмітку schema.org/Recipe (JSON-LD), яку мають
 * більшість кулінарних сайтів, а якщо її немає — беремо назву й фото зі сторінки.
 */

export interface ImportedRecipe {
  name: string;
  category: Category;
  calories?: number;
  time?: number;
  servings?: number;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  notes?: string;
  imageUrl?: string;
  source: string;
  /** чи знайдено повноцінний рецепт (а не лише назву) */
  complete: boolean;
}

/**
 * Браузер не може напряму читати чужі сайти (CORS), тому сторінку беремо через посередника:
 * під час розробки — локальний сервер Vite, на опублікованому сайті — публічні CORS-проксі
 * (їм передається лише адреса сторінки з рецептом). Пробуємо по черзі, доки один не спрацює.
 */
const timeout = () => AbortSignal.timeout(25000);

/** Markdown (від Jina Reader) → простий HTML, щоб розбирати тим самим кодом, що й сторінки. */
export function mdToHtml(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // посилання → текст; пробіл перед ним, якщо злипається з числом/одиницею («170 г[сахара](…)»)
  const inline = (s: string) =>
    esc(
      s
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/([^\s(])\[([^\]]*)\]\([^)]*\)/g, '$1 $2')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\*\*|__/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  const title = md.match(/^Title:\s*(.+)$/m)?.[1] ?? '';
  // перше справжнє фото (не логотип, аватарка чи іконка)
  const image = [...md.matchAll(/!\[[^\]]*\]\((https?:[^)\s]+)\)/g)]
    .map((m) => m[1])
    .find((u) => !/logo|avatar|icon|guest_user|sprite|badge|emoji|\.svg/i.test(u));
  const body = md.split(/^Markdown Content:\s*$/m)[1] ?? md;
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of body.split('\n')) {
    const l = raw.trim();
    const ul = l.match(/^[*+-]\s+(.*)$/);
    const ol = l.match(/^\d+\.\s+(?:\d+\s+)?(.*)$/);
    if (ul || ol) {
      const kind = ul ? 'ul' : 'ol';
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
    } else if (!l) {
      close();
    } else if (list === 'ol') {
      // продовження кроку на наступному рядку
      out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ' ' + inline(l) + '</li>');
    } else {
      close();
      const h = l.match(/^#{1,6}\s+(.*)$/) ?? l.match(/^\*\*(.+?)\*\*:?$/);
      out.push(h ? `<h3>${inline(h[1])}</h3>` : `<p>${inline(l)}</p>`);
    }
  }
  close();
  return `<html><head><title>${esc(title)}</title>${image ? `<meta property="og:image" content="${esc(image)}">` : ''}</head><body>${out.join('\n')}</body></html>`;
}

/** Посередники, по черзі. Кожен повертає HTML сторінки. */
const PAGE_SOURCES: ((u: string) => Promise<string>)[] = [
  async (u) => {
    const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(u)}`, { signal: timeout() });
    if (!r.ok) throw new Error();
    const j = await r.json();
    if (!j.contents || (j.status?.http_code && j.status.http_code >= 400)) throw new Error();
    return j.contents;
  },
  async (u) => {
    const r = await fetch(`https://r.jina.ai/${u}`, { signal: timeout(), headers: { 'X-Return-Format': 'markdown' } });
    if (!r.ok) throw new Error();
    return mdToHtml(await r.text());
  },
  async (u) => {
    const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`, { signal: timeout() });
    if (!r.ok) throw new Error();
    return r.text();
  },
];

async function fetchPage(url: string): Promise<{ html: string; url: string }> {
  if (!/^https?:\/\//i.test(url)) throw new Error('Вставте повне посилання, що починається з https://');
  if (import.meta.env.DEV) {
    const r = await fetch(`./api/fetch?url=${encodeURIComponent(url)}`).catch(() => null);
    if (r?.ok) return r.json();
  }
  for (const src of PAGE_SOURCES) {
    try {
      const html = await src(url);
      if (html && html.length > 200) return { html, url };
    } catch {
      /* наступний посередник */
    }
  }
  throw new Error('Не вдалося завантажити сторінку. Перевірте посилання або спробуйте пізніше.');
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });

export async function fetchImage(url: string): Promise<string | undefined> {
  try {
    if (import.meta.env.DEV) {
      const r = await fetch(`./api/fetch?image=1&url=${encodeURIComponent(url)}`).catch(() => null);
      if (r?.ok) return (await r.json()).dataUrl;
    }
    // багато сайтів віддають картинки з дозволом CORS — пробуємо напряму, потім через посередника
    for (const u of [url, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`]) {
      try {
        const r = await fetch(u, { signal: timeout() });
        if (!r.ok) continue;
        const blob = await r.blob();
        if (blob.size < 1000) continue;
        return await toDataUrl(blob.type.startsWith('image/') ? blob : new Blob([blob], { type: 'image/jpeg' }));
      } catch {
        /* далі */
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/* ---------- розбір ---------- */

const decode = (s: string) => {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
};
const clean = (s: unknown) =>
  typeof s === 'string' ? decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';

/** ISO 8601 тривалість (PT1H30M) → хвилини. */
function isoMinutes(s?: unknown): number | undefined {
  if (typeof s !== 'string') return undefined;
  const m = s.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return undefined;
  const v = (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
  return v || undefined;
}

function firstNumber(s: unknown): number | undefined {
  const m = String(s ?? '').match(/\d+(?:[.,]\d+)?/);
  return m ? Math.round(parseFloat(m[0].replace(',', '.'))) : undefined;
}

function findRecipe(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n);
      if (r) return r;
    }
    return null;
  }
  const o = node as Record<string, unknown>;
  const type = o['@type'];
  if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) return o;
  for (const k of ['@graph', 'mainEntity', 'itemListElement']) {
    const r = findRecipe(o[k]);
    if (r) return r;
  }
  return null;
}

function steps(raw: unknown): string[] {
  if (!raw) return [];
  if (typeof raw === 'string') {
    return clean(raw.replace(/<\/(p|li)>|<br\s*\/?>/gi, '\n'))
      ? raw.split(/<\/(?:p|li)>|<br\s*\/?>|\n/i).map(clean).filter(Boolean)
      : [];
  }
  if (Array.isArray(raw)) return raw.flatMap(steps);
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if (o.itemListElement) return steps(o.itemListElement);
    const t = clean(o.text ?? o.name);
    return t ? [t] : [];
  }
  return [];
}

const UNIT_RE: [RegExp, string][] = [
  [/^(кг|кілограм\S*|килограм\S*)$/i, 'кг'],
  [/^(г|гр|грам\S*)\.?$/i, 'г'],
  [/^(мл|мілілітр\S*|миллилитр\S*)$/i, 'мл'],
  [/^(л|літр\S*|литр\S*)\.?$/i, 'л'],
  [/^(шт|штук\S*|штуки)\.?$/i, 'шт'],
  [/^(ст\.?\s?л\.?|столов\S*)$/i, 'ст.л.'],
  [/^(ч\.?\s?л\.?|чайн\S*)$/i, 'ч.л.'],
  [/^(зубч\S*|зубок)$/i, 'зубч.'],
  [/^(пуч\S*)$/i, 'пучок'],
  [/^(склян\S*|стакан\S*)$/i, 'склянка'],
  [/^(щіп\S*|щеп\S*|дрібк\S*)$/i, 'дрібка'],
  [/^(банк\S*)$/i, 'банка'],
  [/^(пакет\S*|упаков\S*|пачк\S*)$/i, 'пакетик'],
];

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.33, '⅔': 0.67 };

/** Російські назви з чужих сайтів → наші (за початком слова). Перевіряються від довших до коротших. */
const RU: [string, string][] = ([
  ['ванильн', 'ваніль'], ['сахарн пудр', 'цукрова пудра'], ['сахар', 'цукор'], ['мук', 'борошно'], ['яйц', 'яйця'], ['яиц', 'яйця'],
  ['сливочн', 'вершкове масло'], ['растительн', 'олія'], ['подсолнечн', 'олія'], ['оливков', 'оливкова олія'], ['масл', 'вершкове масло'],
  ['разрыхлит', 'розпушувач'], ['сол', 'сіль'], ['перец черн', 'перець чорний'], ['болгарск', 'болгарський перець'], ['творог', 'кисломолочний сир'],
  ['сметан', 'сметана'], ['сливк', 'вершки'], ['молок', 'молоко'], ['кефир', 'кефір'], ['сыр', 'твердий сир'], ['лук', 'цибуля'],
  ['чеснок', 'часник'], ['чесно', 'часник'], ['картоф', 'картопля'], ['картош', 'картопля'], ['морков', 'морква'], ['свекл', 'буряк'], ['капуст', 'капуста'],
  ['куриное филе', 'куряче філе'], ['куриного филе', 'куряче філе'], ['филе кур', 'куряче філе'], ['куриц', 'курка'], ['свинин', 'свинина'], ['говядин', 'яловичина'],
  ['фарш', 'фарш'], ['укроп', 'кріп'], ['петрушк', 'петрушка'], ['помидор', 'помідори'], ['томатн паст', 'томатна паста'], ['огурц', 'огірки'], ['огурец', 'огірки'],
  ['гречк', 'гречка'], ['рис', 'рис'], ['мед', 'мед'], ['вод', 'вода'], ['крахмал', 'крохмаль'], ['дрожж', 'дріжджі'], ['желатин', 'желатин'],
  ['грибы', 'печериці'], ['шампиньон', 'печериці'], ['лимон', 'лимон'], ['какао', 'какао'], ['корица', 'кориця'], ['лавров', 'лавровий лист'],
  ['майонез', 'майонез'], ['горчиц', 'гірчиця'], ['уксус', 'оцет'], ['соев', 'соєвий соус'], ['зелен', 'зелень'], ['банан', 'банан'], ['яблок', 'яблука'],
] as [string, string][]).sort((a, b) => b[0].length - a[0].length);

function fromRussian(name: string): string | null {
  for (const [stem, uk] of RU) {
    const parts = stem.split(' ');
    const words = name.split(' ');
    if (parts.every((p) => words.some((w) => w.startsWith(p)))) return uk;
  }
  return null;
}

/** Підбирає наявну назву продукту (щоб працювали фільтри): «сиру» → «кисломолочний сир» тощо. */
function matchKnown(raw: string, known: string[], ru = false): string {
  const name = norm(raw);
  if (!name) return name;
  if (known.includes(name)) return name;
  // рецепт російською — перекладаємо найчастіші продукти
  if (ru) {
    const uk = fromRussian(name);
    if (uk) return uk;
  }
  // порівнюємо за спільним початком слів (відмінки: «цукру» ≈ «цукор», «сиру» ≈ «сир»);
  // головне — перше слово рядка; known відсортовано за частотою, тож за рівності перемагає поширеніший продукт
  const words = name.split(' ').filter((w) => w.length > 2);
  if (!words.length) return name;
  const sim = (w: string, x: string) => {
    let p = 0;
    while (p < w.length && p < x.length && w[p] === x[p]) p++;
    const shorter = Math.min(w.length, x.length);
    return p >= 3 && p / shorter >= 0.6 ? p / Math.max(w.length, x.length) + 0.4 : 0;
  };
  let best = '';
  let bestScore = 0;
  for (const k of known) {
    const kw = k.split(' ');
    const head = Math.max(...kw.map((x) => sim(words[0], x)));
    if (!head) continue;
    let score = head;
    for (const w of words.slice(1)) score += Math.max(0, ...kw.map((x) => sim(w, x))) * 0.5;
    // штраф за зайві слова в назві продукту (щоб «сир» не ставав «сир з пліснявою»)
    score -= Math.max(0, kw.length - words.length) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return bestScore >= 0.85 ? best : name;
}

/** «500 г сиру», «Борошно — 2 склянки», «2-3 яйця», «сіль за смаком» → продукт. */
export function parseIngredient(line: string, known: string[], ru = false): Ingredient | null {
  let s = clean(line).replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/[\s;,.]+$/, '').trim();
  if (!s) return null;
  for (const [f, v] of Object.entries(FRACTIONS)) s = s.replace(f, ` ${v}`);
  const TASTE = /за смаком|по смаку|до смаку|по вкусу|опціонально|за бажанням|по желанию/gi;
  const toTaste = TASTE.test(s);
  s = s.replace(TASTE, ' ').replace(/\s+/g, ' ').trim();

  // «назва — кількість» або «назва: кількість»: кількість шукаємо праворуч (щоб «сметана 20 % — 500 мл» дала 500)
  let namePart = '';
  let qtyPart = s;
  const sep = s.match(/\s[—–-]\s|:\s/);
  if (sep && /\d/.test(s.slice(sep.index! + sep[0].length))) {
    namePart = s.slice(0, sep.index);
    qtyPart = s.slice(sep.index! + sep[0].length);
  }

  let qty: number | undefined;
  const num = qtyPart.match(/(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?(?:\s*[–—-]\s*(\d+(?:[.,]\d+)?))?/);
  let rest = qtyPart;
  if (num) {
    const a = parseFloat(num[1].replace(',', '.'));
    qty = num[2] ? a / parseFloat(num[2]) : a;
    if (num[3]) qty = (qty + parseFloat(num[3].replace(',', '.'))) / 2;
    rest = (qtyPart.slice(0, num.index) + ' ' + qtyPart.slice(num.index! + num[0].length)).trim();
  }
  if (namePart) rest = namePart + ' ' + rest;

  let unit: string | undefined;
  const tokens = rest.split(/\s+/).map((t) => t.replace(/[;,]+$/, '')).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    // «ст. л.» буває двома словами
    const pair = i + 1 < tokens.length && /^(ст|ч)\.?$/i.test(tokens[i]) ? tokens[i] + tokens[i + 1] : '';
    const hitPair = pair && UNIT_RE.find(([re]) => re.test(pair));
    const hit = hitPair || UNIT_RE.find(([re]) => re.test(tokens[i]));
    if (hit) {
      unit = hit[1];
      tokens.splice(i, hitPair ? 2 : 1);
      break;
    }
  }
  let name = tokens.join(' ').replace(/^[\s,.:;–—-]+|[\s,.:;–—-]+$/g, '').replace(/\s*[–—:-]\s*$/, '');
  name = name.replace(/\s+[–—-]\s+.*$/, '') || name;
  // уточнення в назві, що не потрібні для пошуку: «жирністю 20 %», «з маком» лишаємо, а відсотки прибираємо
  name = name.replace(/\s*(жирністю|жирностью)?\s*(близько|около)?\s*\d*\s*%.*$/i, '').trim();
  if (!name) return null;
  name = matchKnown(name, known, ru);
  if (qty == null || toTaste) return { name, unit: 'за смаком' };
  return { name, qty: Math.round(qty * 100) / 100, unit: unit ?? 'шт' };
}

function guessCategory(text: string): Category {
  const t = text.toLowerCase();
  if (/суп|борщ|юшк|бульйон|бульон|солянк|капусняк|розсольник|рассольник|харчо|окрошк|(?<![а-яіїєґ])уха(?![а-яіїєґ])/.test(t)) return 'soup';
  if (/салат/.test(t)) return 'salad';
  if (/соус|підлив|подлив|заправк|кетчуп|майонез/.test(t)) return 'sauce';
  if (/торт|пиріг|пирог|пляц|десерт|печиво|печенье|кекс|чізкейк|чизкейк|шарлотк|тістечк|пирожн|пудинг|морозив|мороженое|цукерк|конфет|млинц|блин|булочк|выпечк|випічк/.test(t)) return 'dessert';
  if (/напій|напої|напиток|компот|смузі|смузи|коктейль|лимонад|чай|кава|кофе|узвар|морс/.test(t)) return 'drink';
  if (/сніданок|завтрак|каша|омлет|сирник|сырник|оладк|оладь|яєчн|яичниц/.test(t)) return 'breakfast';
  if (/закуск|бутерброд|сендвіч|сэндвич|намазк|паштет/.test(t)) return 'snack';
  return 'main';
}

// \b у JS не працює з кирилицею, тому кінець слова перевіряємо явно
const ING_HEAD = /^(інгредієнти|ингредиенты|що потрібно|продукти|вам знадобиться|нам знадобиться|вам понадобится|склад|для тіста|для крему|для начинки|для соусу)(?![а-яіїєґё])/i;
const STEP_HEAD = /^(приготування|спосіб приготування|як приготувати|приготовление|способ приготовления)(?![а-яіїєґё])/i;

/** Розбір рецепта зі звичайного тексту статті: рядки після «Вам знадобиться», абзаци після «Приготування». */
function parseText(text: string): { ingredients: string[]; steps: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const ingredients: string[] = [];
  const steps: string[] = [];
  let mode: 'none' | 'ing' | 'step' = 'none';
  for (const raw of lines) {
    const l = raw.replace(/[;:]$/, '').trim();
    if (!l) continue;
    if (ING_HEAD.test(l) && l.length < 60) { mode = 'ing'; continue; }
    if (STEP_HEAD.test(l) && l.length < 60) { mode = 'step'; continue; }
    if (/фото:|^читайте також|^дивіться також|^раніше ми/i.test(l)) continue;
    if (mode === 'ing') {
      // продукт — короткий рядок, часто «назва — кількість»
      if (l.length <= 90 && !/[.!?]$/.test(l.replace(/(шт|г|мл|л|кг|ст|ч)\.$/, ''))) ingredients.push(l);
      else if (ingredients.length) mode = 'none';
    } else if (mode === 'step') {
      if (l.length > 25) steps.push(l);
      if (steps.length >= 20) break;
    }
  }
  return { ingredients, steps };
}

/** Запасний розбір: пункти списку після заголовка «Інгредієнти», кроки — після «Приготування». */
function scrapeLists(doc: Document): { ingredients: string[]; steps: string[] } {
  const heads = [...doc.querySelectorAll('h1,h2,h3,h4,h5,p,strong,b,div,span')].filter(
    (el) => el.children.length <= 2 && (el.textContent ?? '').trim().length < 60,
  );
  const after = (re: RegExp, takeParagraphs: boolean): string[] => {
    const h = heads.find((el) => re.test((el.textContent ?? '').trim()));
    if (!h) return [];
    // йдемо по документу після заголовка до першого списку (або абзаців для кроків)
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
    walker.currentNode = h;
    const paras: string[] = [];
    let node: Node | null;
    let guard = 0;
    while ((node = walker.nextNode()) && guard++ < 400) {
      const el = node as Element;
      if (el.contains(h)) continue;
      if (el.tagName === 'UL' || el.tagName === 'OL') {
        const items = [...el.querySelectorAll(':scope > li')].map((li) => clean(li.textContent)).filter(Boolean);
        if (items.length >= 2) return items;
      }
      if (/^H[1-4]$/.test(el.tagName) && paras.length) break;
      if (takeParagraphs && el.tagName === 'P') {
        const t = clean(el.textContent);
        // абзаци-посилання на інші статті («Читайте також…») — не кроки
        const linkText = [...el.querySelectorAll('a')].reduce((n, a) => n + (a.textContent ?? '').length, 0);
        if (linkText > t.length * 0.5 || /фото:/i.test(t)) continue;
        if (t.length > 25) paras.push(t);
        if (paras.length >= 15) break;
      }
    }
    return paras;
  };
  return {
    ingredients: after(ING_HEAD, false),
    steps: after(STEP_HEAD, true),
  };
}

export async function importRecipe(url: string, known: string[]): Promise<ImportedRecipe> {
  const page = await fetchPage(url.trim());
  const doc = new DOMParser().parseFromString(page.html, 'text/html');

  let recipe: Record<string, unknown> | null = null;
  let articleBody = '';
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const json = JSON.parse(s.textContent ?? '');
      recipe = findRecipe(json);
      // статті (новинні сайти) часто мають повний текст рецепта в articleBody
      const body = [json].flat().map((o: Record<string, unknown>) => o?.articleBody).find((b) => typeof b === 'string');
      if (typeof body === 'string' && body.length > articleBody.length) articleBody = body;
    } catch {
      /* бувають зламані блоки — пропускаємо */
    }
    if (recipe) break;
  }

  const meta = (p: string) => doc.querySelector(`meta[property="${p}"], meta[name="${p}"]`)?.getAttribute('content') ?? undefined;
  const pageTitle = clean(meta('og:title') ?? doc.title);
  const absolute = (u?: string) => {
    if (!u) return undefined;
    try { return new URL(u, page.url).href; } catch { return undefined; }
  };

  const bodyText = doc.body?.textContent ?? '';
  const ru = (doc.documentElement.lang || '').toLowerCase().startsWith('ru') || (bodyText.match(/[ыэъ]/g)?.length ?? 0) > 30;

  if (!recipe) {
    // без розмітки: шукаємо на сторінці списки після заголовків «Інгредієнти» і «Приготування»
    let fromLists = scrapeLists(doc);
    if (fromLists.ingredients.length < 2 && articleBody) {
      const t = parseText(decode(articleBody));
      if (t.ingredients.length >= 2) fromLists = t;
    }
    // без заголовків: перший список, де більшість пунктів має кількість, — продукти; нумерований з довгими пунктами — кроки
    const lists = [...doc.querySelectorAll('ul, ol')].map((el) => ({
      el,
      items: [...el.querySelectorAll(':scope > li')].map((li) => clean(li.textContent)).filter(Boolean),
    }));
    if (fromLists.ingredients.length < 2) {
      const ing = lists.find((l) => l.items.length >= 2 && l.items.filter((x) => /\d|смак|вкус/i.test(x)).length / l.items.length >= 0.6 && l.items.every((x) => x.length < 120));
      if (ing) fromLists = { ingredients: ing.items, steps: fromLists.steps };
    }
    if (!fromLists.steps.length) {
      const st = lists.find((l) => l.el.tagName === 'OL' && l.items.filter((x) => x.length > 40).length >= Math.min(2, l.items.length));
      if (st) fromLists = { ...fromLists, steps: st.items.filter((x) => !/^https?:|youtube|відео|видео/i.test(x)) };
    }
    const ingredients = fromLists.ingredients.map((x) => parseIngredient(x, known, ru)).filter((x): x is Ingredient => !!x);
    return {
      name: pageTitle.replace(/\s+[—–|-]\s+.*$/, ''),
      category: guessCategory(pageTitle),
      ingredients,
      steps: fromLists.steps,
      tags: [],
      notes: `Джерело: ${page.url}`,
      imageUrl: absolute(meta('og:image')),
      source: page.url,
      complete: ingredients.length > 0,
    };
  }

  const name = clean(recipe.name) || pageTitle;
  const img = recipe.image;
  const imageUrl = absolute(
    typeof img === 'string' ? img : Array.isArray(img) ? (typeof img[0] === 'string' ? img[0] : (img[0] as { url?: string })?.url) : (img as { url?: string })?.url,
  ) ?? absolute(meta('og:image'));
  const ingRaw = (recipe.recipeIngredient ?? recipe.ingredients) as unknown;
  const ingredients = (Array.isArray(ingRaw) ? ingRaw : typeof ingRaw === 'string' ? ingRaw.split('\n') : [])
    .map((x) => parseIngredient(String(x), known, ru))
    .filter((x): x is Ingredient => !!x);
  const total = isoMinutes(recipe.totalTime) ?? ((isoMinutes(recipe.prepTime) ?? 0) + (isoMinutes(recipe.cookTime) ?? 0) || undefined);
  const servings = firstNumber(Array.isArray(recipe.recipeYield) ? recipe.recipeYield[0] : recipe.recipeYield);
  const nutrition = recipe.nutrition as { calories?: string } | undefined;
  const kcal = firstNumber(nutrition?.calories);
  const cat = [recipe.recipeCategory, recipe.keywords, name].flat().map((x) => String(x ?? '')).join(' ');
  const kw = typeof recipe.keywords === 'string' ? recipe.keywords.split(',').map((x) => norm(x)).filter((x) => x && x.length < 25).slice(0, 4) : [];

  return {
    name,
    category: guessCategory(cat),
    calories: kcal && kcal < 3000 ? kcal : undefined,
    time: total,
    servings: servings && servings < 50 ? servings : undefined,
    ingredients,
    steps: steps(recipe.recipeInstructions),
    tags: kw,
    notes: `Джерело: ${page.url}`,
    imageUrl,
    source: page.url,
    complete: ingredients.length > 0,
  };
}
