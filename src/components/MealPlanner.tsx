import { useMemo, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Copy, Dices, Eraser, Flame, Minus, Plus, Share2, ShoppingCart, Target, Undo2, X,
} from 'lucide-react';
import type { Dish } from '../types';
import {
  MEALS, MEAL_KEYS, addDays, addItem, autofill, clearDays, dayCalories, dayItems, dayLabel, dayName, slotCalories,
  todayIso, updateItem, weekDays, weekRangeLabel, weekStart, type MealSlot, type Plan,
} from '../plan';
import { DishPicker } from './DishPicker';
import { ZERO, addMacros, g, macroGoals, macrosOf, type Macros } from '../nutrition';
import { shareText } from '../share';
import { ShoppingList } from './ShoppingList';
import { Photo } from './Photo';
import { WeekRandomizer } from './WeekRandomizer';

interface Props {
  dishes: Dish[];
  plan: Plan;
  setPlan: (p: Plan | ((prev: Plan) => Plan)) => void;
  goal: number;
  setGoal: (n: number) => void;
  onOpenDish: (id: string) => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString('uk-UA');

export function MealPlanner({ dishes, plan, setPlan, goal, setGoal, onOpenDish }: Props) {
  const today = todayIso();
  const [start, setStart] = useState(() => weekStart(today));
  const [picker, setPicker] = useState<{ day: string; slot: MealSlot } | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [editGoal, setEditGoal] = useState(false);
  const [randOpen, setRandOpen] = useState(false);
  const [undo, setUndo] = useState<Plan | null>(null);

  const byId = useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const days = useMemo(() => weekDays(start), [start]);
  const totals = days.map((d) => dayCalories(plan[d], byId));
  const planned = days.filter((_, i) => totals[i] > 0);
  const weekTotal = totals.reduce((a, b) => a + b, 0);
  const avg = planned.length ? weekTotal / planned.length : 0;
  const dayMacros = days.map((d) =>
    dayItems(plan[d]).reduce<Macros>((acc, { item }) => {
      const dish = byId.get(item.dishId);
      const m = dish && macrosOf(dish);
      return m ? addMacros(acc, m, item.servings) : acc;
    }, ZERO),
  );
  const mGoal = macroGoals(goal);
  const div = planned.length || 1;
  const avgM = dayMacros.filter((_, i) => totals[i] > 0).reduce((a, b) => addMacros(a, b), ZERO);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const shareWeek = async () => {
    const lines = [`🗓 Меню на тиждень (${weekRangeLabel(start)})`];
    days.forEach((d, i) => {
      const items = dayItems(plan[d]).filter(({ item }) => byId.has(item.dishId));
      if (!items.length) return;
      lines.push('', `${dayName(d)}, ${dayLabel(d)} — ${fmt(totals[i])} ккал`);
      for (const slot of MEAL_KEYS) {
        const names = items
          .filter((x) => x.slot === slot)
          .map(({ item }) => byId.get(item.dishId)!.name + (item.servings !== 1 ? ` ×${String(item.servings).replace('.', ',')}` : ''));
        if (names.length) lines.push(`  ${MEALS[slot]}: ${names.join(', ')}`);
      }
    });
    if (lines.length === 1) lines.push('', 'Поки порожньо.');
    const r = await shareText('Меню на тиждень', lines.join('\n'));
    if (r !== 'shared') {
      setShareMsg(r === 'copied' ? 'Скопійовано' : 'Не вдалося');
      setTimeout(() => setShareMsg(null), 2000);
    }
  };
  const meals = days.reduce((s, d) => s + dayItems(plan[d]).filter(({ item }) => byId.has(item.dishId)).length, 0);
  const isThisWeek = start === weekStart(today);

  const copyPrevWeek = () => {
    const prev = weekDays(addDays(start, -7));
    if (!prev.some((d) => dayItems(plan[d]).length)) {
      alert('Минулого тижня меню порожнє.');
      return;
    }
    if (meals && !confirm('Замінити меню цього тижня копією минулого?')) return;
    const next = { ...plan };
    prev.forEach((d, i) => {
      if (plan[d]) next[days[i]] = structuredClone(plan[d]);
      else delete next[days[i]];
    });
    setPlan(next);
  };

  return (
    <div className="planner">
      <section className="planner-top">
        <div className="tile planner-head">
          <div className="planner-title">
            <span className="planner-icon"><CalendarDays size={22} /></span>
            <div>
              <h1>Меню на тиждень</h1>
              <p className="muted">{weekRangeLabel(start)}{isThisWeek && ' · цей тиждень'}</p>
            </div>
          </div>
          <div className="week-nav">
            <button className="icon-round" onClick={() => setStart(addDays(start, -7))} aria-label="Попередній тиждень"><ChevronLeft size={18} /></button>
            {!isThisWeek && <button className="btn small" onClick={() => setStart(weekStart(today))}>Сьогодні</button>}
            <button className="icon-round" onClick={() => setStart(addDays(start, 7))} aria-label="Наступний тиждень"><ChevronRight size={18} /></button>
          </div>
        </div>

        <div className="tile planner-stats">
          <div>
            <b>{fmt(weekTotal)}</b><span>ккал за тиждень</span>
          </div>
          <div>
            <b>{fmt(avg)}</b><span>у середньому на день</span>
            {planned.length > 0 && (
              <span className="macro-mini">Б {g(avgM.protein / div)} · Ж {g(avgM.fat / div)} · В {g(avgM.carbs / div)} г</span>
            )}
          </div>
          <div className="goal-cell">
            {editGoal ? (
              <input
                className="goal-input"
                type="number"
                inputMode="numeric"
                autoFocus
                defaultValue={goal}
                onBlur={(e) => { const n = Number(e.target.value); if (n > 0) setGoal(Math.round(n)); setEditGoal(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditGoal(false); }}
              />
            ) : (
              <button className="goal-btn" onClick={() => setEditGoal(true)} title="Змінити ціль">
                <b>{fmt(goal)}</b>
              </button>
            )}
            <span><Target size={12} /> ціль на день</span>
          </div>
          <div>
            <b>{meals}</b><span>страв у меню</span>
          </div>
        </div>
      </section>

      <div className="planner-actions">
        <button className="btn primary" onClick={() => setRandOpen(true)}>
          <Dices size={16} /> Скласти меню
        </button>
        {undo && (
          <button className="btn" onClick={() => { setPlan(undo); setUndo(null); }}>
            <Undo2 size={16} /> Скасувати
          </button>
        )}
        <button className="btn" onClick={() => setShopOpen(true)}>
          <ShoppingCart size={16} /> Список покупок
        </button>
        <button className="btn quiet" onClick={shareWeek}>
          <Share2 size={16} /> {shareMsg ?? 'Поділитися меню'}
        </button>
        <button className="btn quiet" onClick={copyPrevWeek}>
          <Copy size={16} /> Як минулого тижня
        </button>
        {meals > 0 && (
          <button className="btn quiet danger" onClick={() => confirm('Очистити меню цього тижня?') && setPlan(clearDays(plan, days))}>
            <Eraser size={16} /> Очистити
          </button>
        )}
      </div>

      <div className="week">
        {days.map((day, i) => {
          const total = totals[i];
          const pct = goal ? total / goal : 0;
          const state = 's-' + (total === 0 ? 'empty' : pct > 1.1 ? 'over' : pct >= 0.85 ? 'ok' : 'under');
          return (
            <article key={day} className={'tile day' + (day === today ? ' today' : '') + (day < today ? ' past' : '')}>
              <header className="day-head">
                <div>
                  <h3>{dayName(day)}</h3>
                  <span className="muted small">{day === today ? 'сьогодні' : dayLabel(day)}</span>
                </div>
                <div className={'day-kcal ' + state}>
                  <b>{fmt(total)}</b>
                  <span>/ {fmt(goal)} ккал</span>
                </div>
                {total > 0 && (
                  <button className="day-clear" onClick={() => setPlan(clearDays(plan, [day]))} aria-label="Очистити день" title="Очистити день">
                    <Eraser size={14} />
                  </button>
                )}
              </header>
              <div className={'day-bar ' + state}><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
              {total > 0 && (
                <div className="day-macros" title={`Рекомендовано на день: Б ${g(mGoal.protein)} · Ж ${g(mGoal.fat)} · В ${g(mGoal.carbs)} г`}>
                  <span className="p">Б <b>{g(dayMacros[i].protein)}</b>/{g(mGoal.protein)}</span>
                  <span className="f">Ж <b>{g(dayMacros[i].fat)}</b>/{g(mGoal.fat)}</span>
                  <span className="c">В <b>{g(dayMacros[i].carbs)}</b>/{g(mGoal.carbs)} г</span>
                </div>
              )}

              {MEAL_KEYS.map((slot) => {
                const items = (plan[day]?.[slot] ?? []).filter((it) => byId.has(it.dishId));
                const kcal = slotCalories(items, byId);
                return (
                  <section key={slot} className="meal">
                    <div className="meal-head">
                      <span>{MEALS[slot]}</span>
                      {kcal > 0 && <span className="meal-kcal">{fmt(kcal)} ккал</span>}
                    </div>
                    {items.map((it) => {
                      const d = byId.get(it.dishId)!;
                      return (
                        <div key={it.id} className="meal-item">
                          <button className="meal-thumb" onClick={() => onOpenDish(d.id)}>
                            <Photo photo={d.photo} category={d.category} alt="" />
                          </button>
                          <div className="meal-info">
                            <button className="meal-name" onClick={() => onOpenDish(d.id)}>{d.name}</button>
                            <span className="meal-meta">
                              <Flame size={11} /> {fmt(d.calories * it.servings)} ккал
                            </span>
                          </div>
                          <div className="mini-stepper">
                            <button
                              onClick={() =>
                                setPlan(updateItem(plan, day, slot, it.id, it.servings <= 0.5 ? null : { servings: it.servings - 0.5 }))
                              }
                              aria-label="Менше"
                            >
                              <Minus size={11} />
                            </button>
                            <span>{String(it.servings).replace('.', ',')}</span>
                            <button onClick={() => setPlan(updateItem(plan, day, slot, it.id, { servings: it.servings + 0.5 }))} aria-label="Більше">
                              <Plus size={11} />
                            </button>
                          </div>
                          <button className="meal-remove" onClick={() => setPlan(updateItem(plan, day, slot, it.id, null))} aria-label="Прибрати">
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                    <button className="meal-add" onClick={() => setPicker({ day, slot })}>
                      <Plus size={14} /> Додати
                    </button>
                  </section>
                );
              })}
            </article>
          );
        })}
      </div>

      {picker && (
        <DishPicker
          dishes={dishes}
          day={picker.day}
          slot={picker.slot}
          onPick={(id) => setPlan((p) => addItem(p, picker.day, picker.slot, id))}
          onClose={() => setPicker(null)}
        />
      )}
      {randOpen && (
        <WeekRandomizer
          dishes={dishes}
          goal={goal}
          hasMeals={meals > 0}
          onClose={() => setRandOpen(false)}
          onRun={(opts) => {
            setUndo(plan);
            setPlan(autofill(plan, days, dishes, opts));
            setRandOpen(false);
          }}
        />
      )}
      {shopOpen && <ShoppingList plan={plan} days={days} byId={byId} onClose={() => setShopOpen(false)} />}
    </div>
  );
}

