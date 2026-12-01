import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, Dices, Flame } from 'lucide-react';
import { CATEGORIES, CATEGORY_KEYS, type Category, type Dish } from '../types';
import { pickRandom } from '../logic';
import { Modal } from './Modal';
import { CATEGORY_ICONS, Photo } from './Photo';

interface Props {
  all: Dish[];
  filtered: Dish[];
  hasFilters: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
}

export function Randomizer({ all, filtered, hasFilters, onClose, onOpen }: Props) {
  const [useFilters, setUseFilters] = useState(hasFilters);
  const [cat, setCat] = useState<Category | null>(null);
  const [current, setCurrent] = useState<Dish | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number>();

  const base = useFilters ? filtered : all;
  const pool = cat ? base.filter((d) => d.category === cat) : base;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const spin = () => {
    if (spinning || !pool.length) return;
    const target = pickRandom(pool, current?.id);
    if (!target) return;
    setSpinning(true);
    let step = 0;
    let delay = 60;
    const total = 16;
    const tick = () => {
      step++;
      if (step >= total) {
        setCurrent(target);
        setSpinning(false);
        return;
      }
      setCurrent(pool[Math.floor(Math.random() * pool.length)]);
      delay *= 1.15;
      timer.current = window.setTimeout(tick, delay);
    };
    tick();
  };

  return (
    <Modal onClose={onClose} size="md">
      <div className="random">
        <div className="random-head">
          <h2 className="modal-title">Не знаєте, що приготувати?</h2>
          <p className="muted">Довіртеся випадку. Улюблені страви випадають частіше, нещодавно приготовані — рідше.</p>
        </div>

        <div className="cats inline">
          <button className={'cat' + (cat == null ? ' on' : '')} onClick={() => setCat(null)}>Будь-що</button>
          {CATEGORY_KEYS.map((c) => {
            const Icon = CATEGORY_ICONS[c];
            return (
              <button key={c} className={'cat' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>
                <Icon size={15} /> {CATEGORIES[c].plural}
              </button>
            );
          })}
        </div>

        <div className={'slot' + (spinning ? ' spinning' : '') + (current && !spinning ? ' landed' : '')}>
          {current ? (
            <>
              <Photo photo={current.photo} category={current.category} alt={current.name} />
              <div className="slot-caption">
                <div className="eyebrow light">{CATEGORIES[current.category].label}</div>
                <div className="slot-name">{current.name}</div>
                {!spinning && (
                  <div className="slot-meta">
                    <span><Flame size={14} /> {current.calories} ккал</span>
                    <span><Clock size={14} /> {current.time} хв</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="slot-empty">
              <Dices size={40} strokeWidth={1.3} />
              <span>{pool.length ? `${pool.length} страв у барабані` : 'Немає страв під ці умови'}</span>
            </div>
          )}
        </div>

        {hasFilters && (
          <label className="frow clickable">
            <span>Враховувати поточні фільтри</span>
            <input type="checkbox" className="switch" checked={useFilters} onChange={(e) => setUseFilters(e.target.checked)} />
          </label>
        )}

        <div className="random-actions">
          <button className="btn primary lg" onClick={spin} disabled={spinning || !pool.length}>
            <Dices size={18} /> {current ? 'Ще раз' : 'Крутити'}
          </button>
          {current && !spinning && (
            <button className="btn lg" onClick={() => onOpen(current.id)}>
              До рецепта <ArrowRight size={17} />
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
