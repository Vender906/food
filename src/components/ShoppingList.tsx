import { useMemo, useState } from 'react';
import { Check, Share2, ShoppingCart } from 'lucide-react';
import { shareText } from '../share';
import type { Dish } from '../types';
import { fmtQty } from '../logic';
import { shopQty, shoppingList, weekRangeLabel, type Plan } from '../plan';
import { Modal } from './Modal';

interface Props {
  plan: Plan;
  days: string[];
  byId: Map<string, Dish>;
  onClose: () => void;
}

const checkedKey = (start: string) => `food.shop.${start}`;

function loadChecked(start: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(checkedKey(start)) ?? '[]'));
  } catch {
    return new Set();
  }
}

/** Список покупок на тиждень: продукти всіх запланованих страв, кількості перераховані на порції. */
export function ShoppingList({ plan, days, byId, onClose }: Props) {
  const lines = useMemo(() => shoppingList(plan, days, byId), [plan, days, byId]);
  const [checked, setChecked] = useState(() => loadChecked(days[0]));
  const [copied, setCopied] = useState(false);

  const toggle = (k: string) => {
    const n = new Set(checked);
    n.has(k) ? n.delete(k) : n.add(k);
    setChecked(n);
    try {
      localStorage.setItem(checkedKey(days[0]), JSON.stringify([...n]));
    } catch {
      /* ignore */
    }
  };

  const qty = (l: (typeof lines)[number]) => (l.qty != null ? `${fmtQty(shopQty(l.qty, l.unit))} ${l.unit ?? ''}`.trim() : 'за смаком');

  const copy = async () => {
    const text = lines.filter((l) => !checked.has(l.key)).map((l) => `• ${l.name} — ${qty(l)}`).join('\n');
    const r = await shareText('Список покупок', `🛒 Покупки (${weekRangeLabel(days[0])}):\n${text}`);
    if (r === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else if (r === 'failed') alert(text);
  };

  const left = lines.filter((l) => !checked.has(l.key)).length;

  return (
    <Modal onClose={onClose} size="md">
      <h2 className="modal-title">Список покупок</h2>
      <p className="muted picker-sub">{weekRangeLabel(days[0])} · {lines.length ? `залишилось ${left} з ${lines.length}` : 'меню порожнє'}</p>

      {lines.length === 0 ? (
        <div className="empty">
          <span className="empty-icon"><ShoppingCart size={24} /></span>
          <p>Додайте страви в меню, і тут з'являться всі потрібні продукти.</p>
        </div>
      ) : (
        <>
          <ul className="ing-list shop-list">
            {lines.map((l) => (
              <li key={l.key} className={checked.has(l.key) ? 'done' : ''} onClick={() => toggle(l.key)} title={l.dishes.join(', ')}>
                <span className="check">{checked.has(l.key) && <Check size={12} strokeWidth={3} />}</span>
                <span className="ing-name">
                  {l.name}
                  <small>{l.dishes.length > 2 ? `${l.dishes.slice(0, 2).join(', ')} +${l.dishes.length - 2}` : l.dishes.join(', ')}</small>
                </span>
                <span className="ing-qty">{qty(l)}</span>
              </li>
            ))}
          </ul>
          <div className="picker-foot">
            <span className="muted small">Кількості перераховані на заплановані порції.</span>
            <button className={'btn' + (copied ? ' primary success' : '')} onClick={copy}>
              {copied ? <><Check size={15} /> Скопійовано</> : <><Share2 size={15} /> Поділитися</>}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
