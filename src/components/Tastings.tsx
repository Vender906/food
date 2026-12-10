import { useMemo, useRef, useState } from 'react';
import {
  CakeSlice, Coffee, LayoutList, MapPin, Search, ShoppingBasket, Store, UtensilsCrossed, Wine, X, type LucideIcon,
} from 'lucide-react';
import { CUISINES, CUISINE_FLAGS, type Cuisine } from '../types';
import { usePhoto } from '../photos';
import {
  KINDS, KIND_KEYS, VERDICTS, VERDICT_KEYS, fmtDate, guessKind, newTasting, parseQuick,
  type TasteKind, type Tasting, type Verdict,
} from '../tastings';

export const KIND_ICONS: Record<TasteKind, LucideIcon> = {
  dish: UtensilsCrossed,
  wine: Wine,
  drink: Coffee,
  dessert: CakeSlice,
  product: ShoppingBasket,
};

type Sort = 'new' | 'best' | 'name';
type Mode = 'feed' | 'places';

interface Props {
  items: Tasting[];
  onAdd: (t: Tasting) => void;
  onOpen: (t: Tasting | 'new', draft?: Partial<Tasting>) => void;
}

const NO_PLACE = '—';

export function TastingsView({ items, onAdd, onOpen }: Props) {
  const [quick, setQuick] = useState('');
  const [flash, setFlash] = useState<Tasting | null>(null);
  const [q, setQ] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [kind, setKind] = useState<TasteKind | null>(null);
  const [cuisine, setCuisine] = useState<Cuisine | null>(null);
  const [sort, setSort] = useState<Sort>('new');
  const [mode, setMode] = useState<Mode>('feed');
  const quickRef = useRef<HTMLInputElement>(null);

  const parsed = parseQuick(quick);
  const guessed = parsed.name ? guessKind(parsed.name) : null;

  const quickSave = (v: Verdict) => {
    if (!parsed.name) {
      quickRef.current?.focus();
      return;
    }
    const t = newTasting({ name: parsed.name, place: parsed.place, kind: guessed ?? 'dish', verdict: v });
    onAdd(t);
    setFlash(t);
    setQuick('');
  };

  const places = useMemo(() => new Set(items.map((t) => t.place?.trim()).filter(Boolean)).size, [items]);
  const kindCounts = useMemo(() => {
    const c: Partial<Record<TasteKind, number>> = {};
    items.forEach((t) => (c[t.kind] = (c[t.kind] ?? 0) + 1));
    return c;
  }, [items]);
  const cuisineCounts = useMemo(() => {
    const c: Partial<Record<Cuisine, number>> = {};
    items.forEach((t) => t.cuisine && (c[t.cuisine] = (c[t.cuisine] ?? 0) + 1));
    return c;
  }, [items]);
  const cuisineList = (Object.keys(cuisineCounts) as Cuisine[]).sort((a, b) => (cuisineCounts[b] ?? 0) - (cuisineCounts[a] ?? 0));

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rank: Record<Verdict, number> = { love: 0, ok: 1, no: 2 };
    return items
      .filter((t) => !verdict || t.verdict === verdict)
      .filter((t) => !kind || t.kind === kind)
      .filter((t) => !cuisine || t.cuisine === cuisine)
      .filter((t) => !needle || [t.name, t.place, t.note, t.cuisine && CUISINES[t.cuisine]].some((s) => s?.toLowerCase().includes(needle)))
      .sort((a, b) =>
        sort === 'name'
          ? a.name.localeCompare(b.name, 'uk')
          : sort === 'best'
            ? rank[a.verdict] - rank[b.verdict] || b.date.localeCompare(a.date)
            : b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
      );
  }, [items, q, verdict, kind, cuisine, sort]);

  const groups = useMemo(() => {
    if (mode !== 'places') return [];
    const map = new Map<string, Tasting[]>();
    for (const t of shown) {
      const key = t.place?.trim() || NO_PLACE;
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()].sort(([a, x], [b, y]) => (a === NO_PLACE ? 1 : b === NO_PLACE ? -1 : y.length - x.length));
  }, [shown, mode]);

  const filtered = !!(verdict || kind || cuisine || q);
  const reset = () => { setVerdict(null); setKind(null); setCuisine(null); setQ(''); };
  const QuickIcon = KIND_ICONS[guessed ?? 'dish'];

  return (
    <div className="tastings">
      <section className="tile taste-hero">
        <div className="planner-title">
          <span className="planner-icon"><Wine size={24} strokeWidth={2} /></span>
          <div>
            <h1>Дегустації</h1>
            <p className="muted">Що скуштували, де — і чи варто повторити</p>
          </div>
        </div>

        <div className="taste-quick">
          <div className="taste-quick-input">
            <span className={'taste-quick-kind' + (guessed ? ' on' : '')} title={guessed ? KINDS[guessed].label : undefined}>
              <QuickIcon size={18} />
            </span>
            <input
              ref={quickRef}
              value={quick}
              onChange={(e) => { setQuick(e.target.value); setFlash(null); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && parsed.name) {
                  onOpen('new', { name: parsed.name, place: parsed.place, kind: guessed ?? 'dish' });
                  setQuick('');
                }
              }}
              placeholder="Що скуштували? Напр. «Піца з грушею @ Celentano»"
              enterKeyHint="done"
            />
          </div>
          <div className="taste-quick-verdicts">
            {VERDICT_KEYS.map((v) => (
              <button key={v} className={`tq-${v}`} onClick={() => quickSave(v)} title={VERDICTS[v].label}>
                <span>{VERDICTS[v].emoji}</span> <em>{VERDICTS[v].label}</em>
              </button>
            ))}
          </div>
        </div>
        <p className="taste-quick-hint">
          {flash ? (
            <>
              Збережено «{flash.name}».{' '}
              <button onClick={() => { onOpen(flash); setFlash(null); }}>Додати фото чи нотатку</button>
            </>
          ) : parsed.name ? (
            <>
              {KINDS[guessed ?? 'dish'].label}
              {parsed.place && <> · <MapPin size={12} /> {parsed.place}</>} — оцініть смайлом, або Enter для деталей
            </>
          ) : (
            <>Напишіть назву й одразу оцініть. Через «@» — заклад.</>
          )}
        </p>
      </section>

      <div className="tile planner-stats taste-stats">
        <div><b>{items.length}</b><span>усього</span></div>
        <div><b>{items.filter((t) => t.verdict === 'love').length}</b><span>😍 смакота</span></div>
        <div><b>{items.filter((t) => t.verdict === 'no').length}</b><span>👎 не моє</span></div>
        <div><b>{places}</b><span>закладів</span></div>
      </div>

      {items.length > 0 && (
        <div className="taste-filters">
          <div className="taste-row">
            <div className="search-wrap">
              <Search size={17} className="search-icon" />
              <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Пошук: назва, заклад, нотатка" />
              {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Очистити"><X size={16} /></button>}
            </div>
            <div className="seg taste-mode">
              <button className={mode === 'feed' ? 'on' : ''} onClick={() => setMode('feed')}><LayoutList size={15} /> Усе</button>
              <button className={mode === 'places' ? 'on' : ''} onClick={() => setMode('places')}><Store size={15} /> Заклади</button>
            </div>
            <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="new">Новіші</option>
              <option value="best">Спершу смакота</option>
              <option value="name">За назвою</option>
            </select>
          </div>

          <div className="cuisine-pick">
            {VERDICT_KEYS.map((v) => (
              <button key={v} className={verdict === v ? 'on' : ''} onClick={() => setVerdict(verdict === v ? null : v)}>
                {VERDICTS[v].emoji} {VERDICTS[v].label}
              </button>
            ))}
            <span className="taste-sep" />
            {KIND_KEYS.filter((k) => kindCounts[k]).map((k) => {
              const Icon = KIND_ICONS[k];
              return (
                <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(kind === k ? null : k)}>
                  <Icon size={14} /> {KINDS[k].plural} <small>{kindCounts[k]}</small>
                </button>
              );
            })}
            {filtered && !cuisineList.length && <button className="more" onClick={reset}>Скинути</button>}
          </div>

          {cuisineList.length > 0 && (
            <div className="cuisine-pick taste-cuisines">
              {cuisineList.map((c) => (
                <button key={c} className={cuisine === c ? 'on' : ''} onClick={() => setCuisine(cuisine === c ? null : c)}>
                  <span className="flag">{CUISINE_FLAGS[c]}</span> {CUISINES[c]} <small>{cuisineCounts[c]}</small>
                </button>
              ))}
              {filtered && <button className="more" onClick={reset}>Скинути</button>}
            </div>
          )}
        </div>
      )}

      {!items.length ? (
        <div className="taste-empty">
          <div className="taste-empty-icons">
            <Wine size={26} /><UtensilsCrossed size={26} /><Coffee size={26} />
          </div>
          <h3>Тут житимуть ваші смакові відкриття</h3>
          <p className="muted">Смачне вино, ідеальна піца в певному закладі, сир, який треба купити ще раз, — або те, чого краще уникати.</p>
          <button className="btn primary" onClick={() => onOpen('new')}>Додати першу</button>
        </div>
      ) : !shown.length ? (
        <div className="taste-empty small">
          <p className="muted">Нічого не знайшлося.</p>
          <button className="btn" onClick={reset}>Скинути фільтри</button>
        </div>
      ) : mode === 'places' ? (
        groups.map(([place, list]) => (
          <section key={place} className="taste-group">
            <header>
              <h3>{place === NO_PLACE ? 'Без закладу' : <><MapPin size={17} /> {place}</>}</h3>
              <span className="muted">
                {list.length} · 😍 {list.filter((t) => t.verdict === 'love').length}
                {list.some((t) => t.verdict === 'no') && <> · 👎 {list.filter((t) => t.verdict === 'no').length}</>}
              </span>
            </header>
            <div className="taste-grid">
              {list.map((t) => <TasteCard key={t.id} t={t} onOpen={() => onOpen(t)} hidePlace />)}
            </div>
          </section>
        ))
      ) : (
        <div className="taste-grid">
          {shown.map((t) => <TasteCard key={t.id} t={t} onOpen={() => onOpen(t)} />)}
        </div>
      )}
    </div>
  );
}

function TasteCard({ t, onOpen, hidePlace }: { t: Tasting; onOpen: () => void; hidePlace?: boolean }) {
  const src = usePhoto(t.photo);
  const Icon = KIND_ICONS[t.kind];
  const meta = [KINDS[t.kind].label, t.cuisine && CUISINES[t.cuisine]].filter(Boolean).join(' · ');
  return (
    <article className={`taste-card v-${t.verdict}`} onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className={`taste-thumb k-${t.kind}`}>
        {src ? <img src={src} alt="" loading="lazy" /> : <Icon size={24} strokeWidth={1.7} />}
      </div>
      <div className="taste-body">
        <div className="taste-meta">{meta}</div>
        <div className="taste-name">{t.name}</div>
        {!hidePlace && t.place && <div className="taste-place"><MapPin size={12} /> {t.place}</div>}
        {t.note && <p className="taste-note">{t.note}</p>}
        <div className="taste-foot">
          {fmtDate(t.date)}
          {t.price && <> · {t.price}</>}
        </div>
      </div>
      <span className="taste-verdict" title={VERDICTS[t.verdict].label}>{VERDICTS[t.verdict].emoji}</span>
    </article>
  );
}
