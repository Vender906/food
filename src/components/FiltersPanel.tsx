import { useState } from 'react';
import { Ban, ChevronDown, Flame, Gauge, Globe, Heart, Refrigerator, RotateCcw, Timer, Users } from 'lucide-react';
import { CUISINES, CUISINE_FLAGS, DIFFICULTY, type Cuisine, type Difficulty } from '../types';
import { BASICS, DEFAULT_FILTERS, activeFilterCount, type Filters } from '../logic';
import { ProductPicker } from './ProductPicker';

interface Props {
  filters: Filters;
  setFilters: (f: Filters) => void;
  ingredients: string[];
  cuisineCounts: Partial<Record<Cuisine, number>>;
  /** чи є в книзі рецепти від інших людей */
  hasFriends?: boolean;
}

const TIMES: { label: string; value: number | null }[] = [
  { label: 'Будь-який', value: null },
  { label: '15', value: 15 },
  { label: '30', value: 30 },
  { label: '60', value: 60 },
];

const CALORIES: { label: string; min: number | null; max: number | null }[] = [
  { label: 'Усі', min: null, max: null },
  { label: '≤300', min: null, max: 300 },
  { label: '300–500', min: 300, max: 500 },
  { label: '500+', min: 500, max: null },
];

function toggle<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export function FiltersPanel({ filters: f, setFilters, ingredients, cuisineCounts, hasFriends }: Props) {
  const [allCuisines, setAllCuisines] = useState(false);
  const cuisineList = (Object.keys(cuisineCounts) as Cuisine[]).sort((a, b) => (cuisineCounts[b] ?? 0) - (cuisineCounts[a] ?? 0));
  const CUISINE_LIMIT = 8;
  const shownCuisines = allCuisines ? cuisineList : cuisineList.filter((c, i) => i < CUISINE_LIMIT || f.cuisines.includes(c));
  const set = (patch: Partial<Filters>) => setFilters({ ...f, ...patch });
  const numOrNull = (s: string) => (s === '' ? null : Math.max(0, Number(s)));
  const count = activeFilterCount({ ...f, categories: [] });
  const popular = ingredients.filter((x) => !BASICS.has(x));

  return (
    <div className="filters">
      <div className="filters-head">
        <h3>
          Фільтри {count > 0 && <span className="badge">{count}</span>}
        </h3>
        {count > 0 && (
          <button className="reset" onClick={() => setFilters({ ...DEFAULT_FILTERS, search: f.search, categories: f.categories, sub: f.sub })}>
            <RotateCcw size={13} /> Скинути
          </button>
        )}
      </div>

      <section className="fgroup">
        <div className="fgroup-title"><Refrigerator size={16} /> Продукти</div>
        <div className="seg">
          <button className={f.productMode === 'pantry' ? 'on' : ''} onClick={() => set({ productMode: 'pantry' })}>
            Є вдома
          </button>
          <button className={f.productMode === 'contains' ? 'on' : ''} onClick={() => set({ productMode: 'contains' })}>
            Має містити
          </button>
        </div>
        <ProductPicker
          value={f.include}
          onChange={(v) => set({ include: v })}
          options={ingredients}
          quick={popular}
          placeholder={f.productMode === 'contains' ? 'Додайте продукт…' : 'Що є в холодильнику?'}
        />
        <p className="hint">
          {f.productMode === 'contains'
            ? 'Страви, в яких є всі ці продукти.'
            : 'Страви лише з цих продуктів. Сіль, олія, цукор і спеції — завжди є.'}
        </p>
        {f.productMode === 'pantry' && (
          <div className="frow">
            <span>Можна докупити</span>
            <div className="seg compact">
              {[0, 1, 2, 3].map((n) => (
                <button key={n} className={f.maxMissing === n ? 'on' : ''} onClick={() => set({ maxMissing: n })}>
                  {n === 0 ? '0' : n}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="fgroup">
        <div className="fgroup-title"><Ban size={16} /> Без продуктів</div>
        <ProductPicker
          value={f.exclude}
          onChange={(v) => set({ exclude: v })}
          options={ingredients}
          placeholder="Наприклад, гриби"
          variant="exclude"
        />
      </section>

      <section className="fgroup">
        <div className="fgroup-title"><Globe size={16} /> Кухня</div>
        <div className="cuisine-pick">
          {shownCuisines.map((c) => (
            <button key={c} className={f.cuisines.includes(c) ? 'on' : ''} onClick={() => set({ cuisines: toggle(f.cuisines, c) })}>
              <span className="flag">{CUISINE_FLAGS[c]}</span> {CUISINES[c]} <small>{cuisineCounts[c]}</small>
            </button>
          ))}
          {cuisineList.length > CUISINE_LIMIT && (
            <button className="more" onClick={() => setAllCuisines(!allCuisines)}>
              {allCuisines ? 'Згорнути' : `Ще ${cuisineList.length - CUISINE_LIMIT}`}
              <ChevronDown size={14} style={{ transform: allCuisines ? 'rotate(180deg)' : undefined }} />
            </button>
          )}
        </div>
      </section>

      <section className="fgroup">
        <div className="fgroup-title"><Gauge size={16} /> Складність</div>
        <div className="diff-pick">
          {([1, 2, 3] as Difficulty[]).map((d) => (
            <button
              key={d}
              className={f.difficulties.includes(d) ? 'on' : ''}
              onClick={() => set({ difficulties: toggle(f.difficulties, d) })}
            >
              <span className="diff-bars">
                {[1, 2, 3].map((n) => <i key={n} className={n <= d ? 'on' : ''} />)}
              </span>
              {DIFFICULTY[d]}
            </button>
          ))}
        </div>
      </section>

      <section className="fgroup">
        <div className="fgroup-title"><Timer size={16} /> Час, хв</div>
        <div className="seg">
          {TIMES.map((t) => (
            <button key={t.label} className={f.maxTime === t.value ? 'on' : ''} onClick={() => set({ maxTime: t.value })}>
              {t.value ? `≤${t.label}` : t.label}
            </button>
          ))}
        </div>
      </section>

      <section className="fgroup">
        <div className="fgroup-title"><Flame size={16} /> Калорії на порцію</div>
        <div className="seg">
          {CALORIES.map((c) => (
            <button
              key={c.label}
              className={f.calMin === c.min && f.calMax === c.max ? 'on' : ''}
              onClick={() => set({ calMin: c.min, calMax: c.max })}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="range">
          <input type="number" inputMode="numeric" placeholder="від" value={f.calMin ?? ''} onChange={(e) => set({ calMin: numOrNull(e.target.value) })} />
          <span className="range-dash" />
          <input type="number" inputMode="numeric" placeholder="до" value={f.calMax ?? ''} onChange={(e) => set({ calMax: numOrNull(e.target.value) })} />
          <span className="unit">ккал</span>
        </div>
      </section>

      <label className="fgroup frow clickable">
        <span className="fgroup-title"><Heart size={16} /> Лише улюблені</span>
        <input type="checkbox" className="switch" checked={f.favoritesOnly} onChange={(e) => set({ favoritesOnly: e.target.checked })} />
      </label>
      {hasFriends && (
        <label className="fgroup frow clickable">
          <span className="fgroup-title"><Users size={16} /> Від друзів</span>
          <input type="checkbox" className="switch" checked={!!f.fromFriends} onChange={(e) => set({ fromFriends: e.target.checked })} />
        </label>
      )}
    </div>
  );
}
