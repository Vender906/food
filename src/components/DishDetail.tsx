import { useState } from 'react';
import {
  CalendarPlus, Check, ChefHat, Clock, Copy, EyeOff, Flame, Globe, Heart, Lock, Minus, NotebookPen, Pencil, Plus, Share2, Star, Trash2, Users,
} from 'lucide-react';
import { CATEGORIES, CUISINES, type Dish } from '../types';
import { fmtQty } from '../util';
import { macrosOf } from '../nutrition';
import { recipeText, shareText } from '../share';
import { Modal } from './Modal';
import { Photo } from './Photo';
import { AuthorFace, Difficulty } from './DishCard';
import { CookMode } from './CookMode';

interface Props {
  dish: Dish;
  onClose: () => void;
  onUpdate: (d: Dish) => void;
  onEdit: () => void;
  onAddToPlan: () => void;
  onDelete: () => void;
  /** власна страва й людина увійшла — можна показати всім */
  canShare?: boolean;
  /** зробити власну копію чужого рецепта */
  onCopy?: () => void;
}

export function DishDetail({ dish, onClose, onUpdate, onEdit, onAddToPlan, onDelete, canShare, onCopy }: Props) {
  const [servings, setServings] = useState(dish.servings);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [justCooked, setJustCooked] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [notes, setNotes] = useState(dish.myNotes ?? '');
  const [shared, setShared] = useState<string | null>(null);
  const factor = servings / dish.servings;
  const m = macrosOf(dish);

  const flip = (s: Set<number>, i: number) => {
    const n = new Set(s);
    n.has(i) ? n.delete(i) : n.add(i);
    return n;
  };

  const markCooked = () => {
    onUpdate({ ...dish, cookedCount: dish.cookedCount + 1, lastCooked: Date.now(), myNotes: notes || undefined });
    setJustCooked(true);
  };

  const share = async () => {
    const r = await shareText(dish.name, recipeText(dish, servings));
    setShared(r === 'copied' ? 'Рецепт скопійовано' : r === 'failed' ? 'Не вдалося' : null);
    if (r !== 'shared') setTimeout(() => setShared(null), 2000);
  };

  return (
    <Modal onClose={onClose} size="lg" bare>
      <div className="detail-hero">
        <Photo photo={dish.photo} category={dish.category} alt={dish.name} />
        <div className="detail-hero-text">
          <div className="eyebrow light">{CATEGORIES[dish.category].label}{dish.cuisine && dish.cuisine !== 'international' && <> · {CUISINES[dish.cuisine]}</>}</div>
          <h2>{dish.name}</h2>
          {dish.author && (
            <div className="detail-author"><AuthorFace author={dish.author} size={22} /> Автор: <b>{dish.author.name}</b></div>
          )}
        </div>
      </div>

      <div className="detail-body">
        <div className="facts">
          <div><Flame size={18} /><b>{dish.calories}</b><span>ккал / порція</span></div>
          <div><Clock size={18} /><b>{dish.time} хв</b><span>час</span></div>
          <div><Difficulty level={dish.difficulty} /><span>складність</span></div>
          <div className="cooked-fact">
            <Check size={18} />
            <b>{dish.cookedCount}×</b>
            <span>готував</span>
            {dish.cookedCount > 0 && (
              <button className="cooked-minus" onClick={() => onUpdate({ ...dish, cookedCount: dish.cookedCount - 1 })} aria-label="Зменшити лічильник" title="Зменшити лічильник">
                <Minus size={12} />
              </button>
            )}
          </div>
        </div>

        {m && (
          <div className="macros" title="Розраховано за продуктами рецепта, приблизно">
            <div className="macro p"><span>Білки</span><b>{Math.round(m.protein)} г</b><i style={{ width: `${Math.min(100, ((m.protein * 4) / m.kcal) * 100 * 2)}%` }} /></div>
            <div className="macro f"><span>Жири</span><b>{Math.round(m.fat)} г</b><i style={{ width: `${Math.min(100, ((m.fat * 9) / m.kcal) * 100 * 2)}%` }} /></div>
            <div className="macro c"><span>Вуглеводи</span><b>{Math.round(m.carbs)} г</b><i style={{ width: `${Math.min(100, ((m.carbs * 4) / m.kcal) * 100 * 2)}%` }} /></div>
            <small>на порцію, ≈</small>
          </div>
        )}

        <div className="rating-row">
          <span className="rating-label"><Star size={15} /> Моя оцінка</span>
          <div className="rating">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                className={dish.rating && n <= dish.rating ? 'on' : ''}
                onClick={() => onUpdate({ ...dish, rating: dish.rating === n ? undefined : n })}
                aria-label={`Оцінка ${n}`}
              >
                {n}
              </button>
            ))}
          </div>
          {dish.rating && <b className="rating-value">{dish.rating}/10</b>}
        </div>

        {dish.tags.length > 0 && (
          <div className="tags">
            {dish.tags.map((t) => <span key={t} className="tag">{t}</span>)}
          </div>
        )}

        <div className="detail-grid">
          <section>
            <div className="section-head">
              <h3>Продукти</h3>
              <div className="stepper" aria-label="Порції">
                <button onClick={() => setServings(Math.max(1, servings - 1))} aria-label="Менше"><Minus size={14} /></button>
                <span><Users size={14} /> {servings}</span>
                <button onClick={() => setServings(servings + 1)} aria-label="Більше"><Plus size={14} /></button>
              </div>
            </div>
            <ul className="ing-list">
              {dish.ingredients.map((ing, i) => (
                <li key={i} className={checked.has(i) ? 'done' : ''} onClick={() => setChecked(flip(checked, i))}>
                  <span className="check">{checked.has(i) && <Check size={12} strokeWidth={3} />}</span>
                  <span className="ing-name">{ing.name}</span>
                  <span className="ing-qty">
                    {ing.qty != null ? fmtQty(ing.qty * factor) : ''} {ing.unit ?? ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <div className="section-head">
              <h3>Приготування</h3>
              {dish.steps.length > 0 && (
                <button className="btn small primary" onClick={() => setCooking(true)}>
                  <ChefHat size={15} /> Готувати
                </button>
              )}
            </div>
            <ol className="steps">
              {dish.steps.map((s, i) => (
                <li key={i} className={doneSteps.has(i) ? 'done' : ''} onClick={() => setDoneSteps(flip(doneSteps, i))}>
                  <span className="step-num">{doneSteps.has(i) ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                  <p>{s}</p>
                </li>
              ))}
            </ol>
            {dish.notes && <p className="notes">{dish.notes}</p>}
          </section>
        </div>

        <label className="my-notes">
          <span><NotebookPen size={15} /> Мої нотатки</span>
          <textarea
            rows={2}
            placeholder="Що змінили, що вдалося, що наступного разу інакше…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => (notes || undefined) !== dish.myNotes && onUpdate({ ...dish, myNotes: notes.trim() || undefined })}
          />
        </label>

        <div className="detail-actions">
          <button className={'btn primary' + (justCooked ? ' success' : '')} onClick={markCooked}>
            <Check size={16} /> {justCooked ? 'Смачного!' : 'Приготував'}
          </button>
          <button className={'btn' + (dish.favorite ? ' fav-on' : '')} onClick={() => onUpdate({ ...dish, favorite: !dish.favorite })}>
            <Heart size={16} fill={dish.favorite ? 'currentColor' : 'none'} /> {dish.favorite ? 'В улюблених' : 'В улюблені'}
          </button>
          <button className="btn" onClick={onAddToPlan}>
            <CalendarPlus size={16} /> У меню
          </button>
          <button className="btn" onClick={share}>
            {shared ? <><Check size={16} /> {shared}</> : <><Share2 size={16} /> Поділитися</>}
          </button>
          {canShare && (
            <button
              className={"btn" + (dish.shared ? " share-on" : "")}
              onClick={() => onUpdate({ ...dish, shared: !dish.shared })}
              title={dish.shared ? "Рецепт бачать усі. Натисніть, щоб залишити лише собі" : "Показати рецепт усім, хто користується книгою"}
            >
              {dish.shared ? <><Globe size={16} /> Бачать усі</> : <><Lock size={16} /> Лише мені</>}
            </button>
          )}
          <span className="spacer" />
          {dish.author ? (
            <>
              <button className="btn quiet" onClick={onCopy} title="Власна копія, яку можна змінювати"><Copy size={16} /> Копія собі</button>
              <button
                className="btn quiet danger"
                onClick={() => confirm(`Сховати «${dish.name}» з вашої книги? В автора (${dish.author!.name}) рецепт залишиться.`) && onDelete()}
                title="Сховати з моєї книги"
              >
                <EyeOff size={16} />
              </button>
            </>
          ) : (
            <>
              <button className="btn quiet" onClick={onEdit}><Pencil size={16} /> Редагувати</button>
              <button
                className="btn quiet danger"
                onClick={() => confirm(dish.shared ? `Видалити «${dish.name}»? Рецепт зникне й у всіх, з ким ви ним поділилися.` : `Видалити «${dish.name}»?`) && onDelete()}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
        {dish.lastCooked && (
          <p className="muted small">Востаннє готував {new Date(dish.lastCooked).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}</p>
        )}
      </div>

      {cooking && <CookMode dish={dish} servings={servings} onClose={() => setCooking(false)} onCooked={markCooked} />}
    </Modal>
  );
}
