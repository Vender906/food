import { useMemo, useState } from 'react';
import { Dices, Flame, Infinity as InfinityIcon } from 'lucide-react';
import { CUISINES, CUISINE_FLAGS, type Cuisine, type Dish } from '../types';
import type { AutofillOptions } from '../plan';
import { Modal } from './Modal';

const KEY = 'food.weekRandom';
const PRESETS = [1500, 1800, 2000, 2500];
const MEAL_CATS = new Set(['breakfast', 'soup', 'main', 'salad', 'snack', 'dessert']);

interface Saved {
  limit: boolean;
  kcal: number;
  cuisines: Cuisine[];
  snack: boolean;
  replace: boolean;
}

function load(goal: number): Saved {
  const def: Saved = { limit: true, kcal: goal, cuisines: [], snack: false, replace: true };
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...def, ...JSON.parse(raw) } : def;
  } catch {
    return def;
  }
}

interface Props {
  dishes: Dish[];
  goal: number;
  hasMeals: boolean;
  onClose: () => void;
  onRun: (opts: AutofillOptions) => void;
}

export function WeekRandomizer({ dishes, goal, hasMeals, onClose, onRun }: Props) {
  const [s, setS] = useState<Saved>(() => load(goal));
  const set = (patch: Partial<Saved>) => setS((prev) => ({ ...prev, ...patch }));

  // кухні, в яких є страви для меню (без соусів і напоїв), — від найбільших
  const counts = useMemo(() => {
    const c: Partial<Record<Cuisine, number>> = {};
    for (const d of dishes) if (d.cuisine && MEAL_CATS.has(d.category)) c[d.cuisine] = (c[d.cuisine] ?? 0) + 1;
    return c;
  }, [dishes]);
  const list = (Object.keys(counts) as Cuisine[]).sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
  const toggle = (c: Cuisine) =>
    set({ cuisines: s.cuisines.includes(c) ? s.cuisines.filter((x) => x !== c) : [...s.cuisines, c] });
  const selected = s.cuisines.filter((c) => counts[c]);
  const few = selected.length > 0 && selected.reduce((a, c) => a + (counts[c] ?? 0), 0) < 25;

  const run = () => {
    const kcal = Math.min(6000, Math.max(800, Math.round(s.kcal) || goal));
    const saved = { ...s, kcal, cuisines: selected };
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      /* без збереження налаштувань */
    }
    onRun({ goal: saved.limit ? kcal : null, cuisines: selected, snack: s.snack, replace: s.replace });
  };

  return (
    <Modal onClose={onClose} size="md">
      <div className="wr">
        <div className="random-head">
          <h2 className="modal-title">Меню на тиждень одним кліком</h2>
          <p className="muted">Сніданок, обід (суп і друга страва) та вечеря на кожен день. Улюблені й високо оцінені страви випадають частіше.</p>
        </div>

        <section className="wr-block">
          <div className="wr-label">Калорії на день</div>
          <div className="wr-seg">
            <button className={s.limit ? 'on' : ''} onClick={() => set({ limit: true })}>
              <Flame size={15} /> Під ціль
            </button>
            <button className={!s.limit ? 'on' : ''} onClick={() => set({ limit: false })}>
              <InfinityIcon size={15} /> Без обмежень
            </button>
          </div>
          {s.limit && (
            <div className="wr-kcal">
              <input
                type="number"
                inputMode="numeric"
                min={800}
                max={6000}
                step={50}
                value={s.kcal || ''}
                onChange={(e) => set({ kcal: Number(e.target.value) })}
              />
              <span>ккал</span>
              <div className="cuisine-pick">
                {PRESETS.map((p) => (
                  <button key={p} className={s.kcal === p ? 'on' : ''} onClick={() => set({ kcal: p })}>{p}</button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="wr-block">
          <div className="wr-label">
            Кухні <small>{selected.length ? `обрано ${selected.length}` : 'усі'}</small>
          </div>
          <div className="cuisine-pick">
            <button className={!selected.length ? 'on' : ''} onClick={() => set({ cuisines: [] })}>Усі кухні</button>
            {list.map((c) => (
              <button key={c} className={selected.includes(c) ? 'on' : ''} onClick={() => toggle(c)}>
                <span className="flag">{CUISINE_FLAGS[c]}</span> {CUISINES[c]} <small>{counts[c]}</small>
              </button>
            ))}
          </div>
          {few && <p className="wr-hint">Страв у цих кухнях небагато — чого забракне (наприклад, сніданків), доберемо з інших кухонь.</p>}
        </section>

        <section className="wr-block">
          <label className="frow clickable">
            <span>Додавати перекус</span>
            <input type="checkbox" className="switch" checked={s.snack} onChange={(e) => set({ snack: e.target.checked })} />
          </label>
          {hasMeals && (
            <label className="frow clickable">
              <span>Лише заповнити порожні місця</span>
              <input type="checkbox" className="switch" checked={!s.replace} onChange={(e) => set({ replace: !e.target.checked })} />
            </label>
          )}
        </section>

        <div className="random-actions">
          <button className="btn primary lg" onClick={run}>
            <Dices size={18} /> Скласти меню
          </button>
        </div>
      </div>
    </Modal>
  );
}
