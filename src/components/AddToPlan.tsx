import { useState } from 'react';
import { CalendarPlus, Check, Minus, Plus } from 'lucide-react';
import type { Dish } from '../types';
import { MEALS, MEAL_KEYS, addDays, dayLabel, dayName, slotFor, todayIso, type MealSlot } from '../plan';
import { Modal } from './Modal';

interface Props {
  dish: Dish;
  onAdd: (day: string, slot: MealSlot, servings: number) => void;
  onClose: () => void;
}

/** Додавання страви в меню з картки рецепта: день (найближчі 2 тижні), прийом їжі, порції. */
export function AddToPlan({ dish, onAdd, onClose }: Props) {
  const today = todayIso();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const [day, setDay] = useState(today);
  const [slot, setSlot] = useState<MealSlot>(slotFor(dish.category));
  const [servings, setServings] = useState(1);
  const [done, setDone] = useState(false);

  return (
    <Modal onClose={onClose} size="sm">
      <h2 className="modal-title">У меню</h2>
      <p className="muted picker-sub">{dish.name}</p>

      <div className="atp-label">День</div>
      <div className="atp-days">
        {days.map((d, i) => (
          <button key={d} className={d === day ? 'on' : ''} onClick={() => { setDay(d); setDone(false); }}>
            <small>{i === 0 ? 'Сьогодні' : i === 1 ? 'Завтра' : dayName(d, true)}</small>
            <b>{dayLabel(d).split(' ')[0]}</b>
          </button>
        ))}
      </div>

      <div className="atp-label">Прийом їжі</div>
      <div className="seg">
        {MEAL_KEYS.map((m) => (
          <button key={m} className={m === slot ? 'on' : ''} onClick={() => { setSlot(m); setDone(false); }}>{MEALS[m]}</button>
        ))}
      </div>

      <div className="atp-row">
        <div>
          <div className="atp-label">Порцій</div>
          <div className="stepper">
            <button onClick={() => setServings(Math.max(0.5, servings - 0.5))} aria-label="Менше"><Minus size={14} /></button>
            <span>{String(servings).replace('.', ',')}</span>
            <button onClick={() => setServings(servings + 0.5)} aria-label="Більше"><Plus size={14} /></button>
          </div>
        </div>
        <div className="atp-kcal"><b>{Math.round(dish.calories * servings)}</b> ккал</div>
      </div>

      <button
        className={'btn primary full' + (done ? ' success' : '')}
        onClick={() => {
          onAdd(day, slot, servings);
          setDone(true);
        }}
      >
        {done ? <><Check size={16} /> Додано: {dayName(day).toLowerCase()}, {MEALS[slot].toLowerCase()}</> : <><CalendarPlus size={16} /> Додати</>}
      </button>
    </Modal>
  );
}
