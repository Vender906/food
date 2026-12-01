import { useMemo, useState } from 'react';
import { Clock, Flame, Heart, Plus, Search } from 'lucide-react';
import { CATEGORIES, CATEGORY_KEYS, type Category, type Dish } from '../types';
import { norm } from '../logic';
import { MEALS, SLOT_CATEGORIES, dayLabel, dayName, type MealSlot } from '../plan';
import { Modal } from './Modal';
import { Photo } from './Photo';

interface Props {
  dishes: Dish[];
  day: string;
  slot: MealSlot;
  onPick: (dishId: string) => void;
  onClose: () => void;
}

const LIMIT = 80;

/** Вибір страви для прийому їжі: пошук, категорії, підказані категорії зверху. */
export function DishPicker({ dishes, day, slot, onPick, onClose }: Props) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'suggested' | 'fav' | null>('suggested');
  const [added, setAdded] = useState<string[]>([]);

  const list = useMemo(() => {
    const s = norm(q);
    return dishes
      .filter((d) => {
        if (s && !norm(d.name).includes(s) && !d.ingredients.some((i) => norm(i.name).includes(s))) return false;
        if (cat === 'suggested') return SLOT_CATEGORIES[slot].includes(d.category);
        if (cat === 'fav') return d.favorite;
        if (cat) return d.category === cat;
        return true;
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.cookedCount - a.cookedCount || a.name.localeCompare(b.name, 'uk'));
  }, [dishes, q, cat, slot]);

  return (
    <Modal onClose={onClose} size="md">
      <h2 className="modal-title">Додати: {MEALS[slot].toLowerCase()}</h2>
      <p className="muted picker-sub">{dayName(day)}, {dayLabel(day)}</p>

      <div className="search-wrap picker-search">
        <Search size={18} className="search-icon" />
        <input
          className="search"
          type="search"
          autoFocus
          placeholder="Назва страви або продукт"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value && cat === 'suggested') setCat(null);
          }}
        />
      </div>

      <div className="picker-cats">
        <button className={cat === 'suggested' ? 'on' : ''} onClick={() => setCat('suggested')}>Підходить для «{MEALS[slot]}»</button>
        <button className={cat === null ? 'on' : ''} onClick={() => setCat(null)}>Усі</button>
        <button className={cat === 'fav' ? 'on' : ''} onClick={() => setCat('fav')}><Heart size={13} /> Улюблені</button>
        {CATEGORY_KEYS.map((c) => (
          <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{CATEGORIES[c].plural}</button>
        ))}
      </div>

      <ul className="picker-list">
        {list.slice(0, LIMIT).map((d) => {
          const n = added.filter((x) => x === d.id).length;
          return (
            <li key={d.id}>
              <button
                onClick={() => {
                  onPick(d.id);
                  setAdded([...added, d.id]);
                }}
              >
                <span className="picker-thumb"><Photo photo={d.photo} category={d.category} alt="" /></span>
                <span className="picker-info">
                  <b>{d.name}</b>
                  <span>
                    <Flame size={12} /> {d.calories} ккал · <Clock size={12} /> {d.time} хв
                    {d.favorite && <Heart size={12} className="picker-fav" fill="currentColor" />}
                  </span>
                </span>
                <span className={'picker-add' + (n ? ' done' : '')}>{n ? `+${n}` : <Plus size={16} />}</span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="picker-empty">Нічого не знайшлося</li>}
        {list.length > LIMIT && <li className="picker-empty">…і ще {list.length - LIMIT}. Уточніть пошук.</li>}
      </ul>

      <div className="picker-foot">
        <span className="muted small">{added.length ? `Додано: ${added.length}` : 'Натисніть на страву, щоб додати. Можна кілька.'}</span>
        <button className="btn primary" onClick={onClose}>Готово</button>
      </div>
    </Modal>
  );
}
