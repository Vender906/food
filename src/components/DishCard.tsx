import { Clock, Flame, Heart, Star } from 'lucide-react';
import { CATEGORIES, CUISINES, DIFFICULTY, type Dish, type DishAuthor } from '../types';
import { Photo } from './Photo';

interface Props {
  dish: Dish;
  missing: string[];
  showMissing: boolean;
  onOpen: () => void;
  onToggleFav: () => void;
}

export function Difficulty({ level }: { level: number }) {
  return (
    <span className="diff" title={DIFFICULTY[level as 1 | 2 | 3]}>
      <span className="diff-bars">
        {[1, 2, 3].map((n) => <i key={n} className={n <= level ? 'on' : ''} />)}
      </span>
      {DIFFICULTY[level as 1 | 2 | 3]}
    </span>
  );
}

/** маленький аватар автора спільного рецепта */
export function AuthorFace({ author, size = 20 }: { author: DishAuthor; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.62) };
  if (author.emoji) return <span className="author-face" style={style}>{author.emoji}</span>;
  if (author.photo) return <img className="author-face" style={style} src={author.photo} alt="" referrerPolicy="no-referrer" />;
  return <span className="author-face letter" style={style}>{author.name.slice(0, 1).toUpperCase()}</span>;
}

export function DishCard({ dish, missing, showMissing, onOpen, onToggleFav }: Props) {
  return (
    <article className="card" onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="card-media">
        <Photo photo={dish.photo} category={dish.category} alt={dish.name} />
        <button
          className={'fav-btn' + (dish.favorite ? ' on' : '')}
          onClick={(e) => { e.stopPropagation(); onToggleFav(); }}
          aria-label={dish.favorite ? 'Прибрати з улюблених' : 'В улюблені'}
        >
          <Heart size={17} fill={dish.favorite ? 'currentColor' : 'none'} />
        </button>
        <span className="glass-badge">
          <Clock size={13} /> {dish.time} хв
        </span>
        {dish.rating ? (
          <span className="glass-badge rating-badge" title="Моя оцінка">
            <Star size={12} fill="currentColor" /> {dish.rating}
          </span>
        ) : null}
      </div>
      <div className="card-body">
        <div className="eyebrow">{CATEGORIES[dish.category].label}{dish.cuisine && dish.cuisine !== 'international' && <> · {CUISINES[dish.cuisine]}</>}</div>
        <h3>{dish.name}</h3>
        <div className="card-meta">
          <span><Flame size={14} /> {dish.calories} ккал</span>
          <Difficulty level={dish.difficulty} />
        </div>
        {dish.author && (
          <div className="card-author" title={`Рецепт від ${dish.author.name}`}>
            <AuthorFace author={dish.author} size={18} /> {dish.author.name}
          </div>
        )}
        {showMissing && (
          <div className={'missing' + (missing.length ? '' : ' ok')}>
            {missing.length ? `Докупити: ${missing.join(', ')}` : 'Усе є вдома'}
          </div>
        )}
      </div>
    </article>
  );
}
