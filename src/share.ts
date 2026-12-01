import type { Dish } from './types';
import { fmtQty } from './util';
import { macrosOf } from './nutrition';

/** Копіює текст у буфер. Працює і без HTTPS (через запасний спосіб). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* спробуємо інакше */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/**
 * Поділитися: системне вікно «Поділитися» (телефон — у месенджер, пошту тощо),
 * а якщо його немає — копіювання в буфер. Повертає, що саме сталося.
 */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share && window.isSecureContext) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export function recipeText(d: Dish, servings = d.servings): string {
  const k = servings / d.servings;
  const m = macrosOf(d);
  const lines = [
    `🍽 ${d.name}`,
    `⏱ ${d.time} хв · 🔥 ${d.calories} ккал/порція${m ? ` (Б ${Math.round(m.protein)} · Ж ${Math.round(m.fat)} · В ${Math.round(m.carbs)} г)` : ''} · 👥 ${servings} ${servings === 1 ? 'порція' : 'порції'}`,
    '',
    'Продукти:',
    ...d.ingredients.map((i) => `• ${i.name}${i.qty != null ? ` — ${fmtQty(i.qty * k)} ${i.unit ?? ''}`.trimEnd() : i.unit ? ` — ${i.unit}` : ''}`),
    '',
    'Приготування:',
    ...d.steps.map((s, i) => `${i + 1}. ${s}`),
  ];
  if (d.notes) lines.push('', `Примітки: ${d.notes}`);
  return lines.join('\n');
}
