import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CalendarDays, ChefHat, Dices, Download, MoreHorizontal, Plus, RotateCcw, Search, SlidersHorizontal, Upload, Wine, X } from 'lucide-react';
import { CATEGORIES, CATEGORY_KEYS, type Category, type Cuisine, type Dish } from './types';
import { SEED } from './seed';
import {
  DEFAULT_FILTERS,
  SORT_LABELS,
  activeFilterCount,
  allIngredients,
  applyFilters,
  exportDishes,
  loadDishes,
  parseImport,
  saveDishes,
  sortMatches,
  type Filters,
  type SortKey,
} from './logic';
import { clearPhotos, deletePhoto } from './photos';
import { useAppearance } from './theme';
import { FiltersPanel } from './components/FiltersPanel';
import { SUBCATEGORIES, subsOf } from './subcategories';
import { DishCard } from './components/DishCard';
import { DishDetail } from './components/DishDetail';
import { DishForm } from './components/DishForm';
import { Randomizer } from './components/Randomizer';
import { CATEGORY_ICONS } from './components/Photo';
import { AccentPicker, ThemeToggle } from './components/Appearance';
import { MealPlanner } from './components/MealPlanner';
import { AddToPlan } from './components/AddToPlan';
import { addItem, loadGoal, loadPlan, saveGoal, savePlan, type Plan } from './plan';
import { loadDeleted, markDeleted, stamps, touch, useSync, type SyncData } from './sync';
import { useBackClose } from './backstack';
import { SyncDialog, SyncStatusLine } from './components/SyncStatus';
import { TastingsView } from './components/Tastings';
import { TastingForm } from './components/TastingForm';
import { loadTastings, saveTastings, type Tasting } from './tastings';
import { cloudEnabled, useCloud } from './cloud';
import { AccountPanel, Avatar } from './components/AccountPanel';
import { Garland, Snow, WinterToggle } from './components/Winter';
import { isOwn, recipeOf, useShared } from './shared';
import { uid } from './util';

type View = 'recipes' | 'plan' | 'tastings';
const VIEW_KEY = 'food.view';

function greeting(): [string, string] {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return ['Що', 'на сніданок?'];
  if (h >= 11 && h < 16) return ['Що', 'на обід?'];
  if (h >= 16 && h < 22) return ['Що', 'на вечерю?'];
  return ['Щось', 'перекусити?'];
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export default function App() {
  const [dishes, setDishes] = useState<Dish[]>(loadDishes);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>('name');
  const [detailId, setDetailId] = useState<string | null>(() => decodeURIComponent(location.hash.slice(1)) || null);
  const [editing, setEditing] = useState<Dish | 'new' | null>(null);
  const [randomOpen, setRandomOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { theme, toggleTheme, accent, setAccent, winter, toggleWinter } = useAppearance();
  const [view, setViewState] = useState<View>(() => {
    const v = new URLSearchParams(location.search).get('view') || localStorage.getItem(VIEW_KEY);
    return v === 'plan' || v === 'tastings' ? v : 'recipes';
  });
  const [tastings, setTastings] = useState<Tasting[]>(loadTastings);
  const [tasteEdit, setTasteEdit] = useState<{ item: Tasting | null; draft?: Partial<Tasting> } | null>(null);
  const tastePlaces = useMemo(
    () => [...new Set(tastings.map((t) => t.place?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'uk')),
    [tastings],
  );
  const upsertTasting = (t: Tasting) =>
    setTastings((list) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [t, ...list]));
  const [plan, setPlanState] = useState<Plan>(loadPlan);
  const [goal, setGoalState] = useState(loadGoal);
  const [planFor, setPlanFor] = useState<Dish | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);

  const setView = (v: View) => {
    setViewState(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ }
    window.scrollTo({ top: 0 });
  };
  // «Назад» закриває фільтри й меню на телефоні та повертає з «Меню на тиждень» до рецептів
  useBackClose(filtersOpen, () => setFiltersOpen(false));
  useBackClose(menuOpen, () => setMenuOpen(false));
  useBackClose(view !== 'recipes', () => setView('recipes'));
  const setGoal = (n: number) => { setGoalState(n); saveGoal(n); touch('goal'); };
  const setPlan = (p: Plan | ((prev: Plan) => Plan)) => { touch('plan'); setPlanState(p); };

  useEffect(() => saveDishes(dishes), [dishes]);
  useEffect(() => savePlan(plan), [plan]);
  useEffect(() => saveTastings(tastings), [tastings]);

  // синхронізація з іншими пристроями (через сервер застосунку)
  const syncData = useMemo<SyncData>(() => {
    const st = stamps();
    return { dishes, plan, planUpdatedAt: st.plan, goal, goalUpdatedAt: st.goal, deleted: loadDeleted(), tastings };
  }, [dishes, plan, goal, tastings]);
  const applySync = (d: SyncData) => {
      try {
        localStorage.setItem('food.stamps', JSON.stringify({ plan: d.planUpdatedAt, goal: d.goalUpdatedAt }));
        localStorage.setItem('food.deleted', JSON.stringify(d.deleted));
      } catch { /* ignore */ }
      setDishes(d.dishes);
      setPlanState(d.plan);
      setGoalState(d.goal);
      if (d.tastings) setTastings(d.tastings);
      saveGoal(d.goal);
  };
  // Firebase (акаунти) — якщо налаштовано; інакше — стара синхронізація через Gist
  const cloud = useCloud({ data: syncData, apply: applySync });
  const sync = useSync({ data: syncData, apply: applySync, enabled: !cloudEnabled });
  // спільні рецепти: чужі — в книгу, свої «показати всім» — у хмару
  const { canShare, error: sharedError } = useShared({ dishes, setDishes, user: cloud.user, profile: cloud.profile });
  const hasFriends = useMemo(() => dishes.some((d) => d.author), [dishes]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [invite, setInvite] = useState(false);
  useEffect(() => {
    if (!cloudEnabled || cloud.user !== null || localStorage.getItem('food.cloud.invite')) return;
    const t = setTimeout(() => setInvite(true), 1500);
    return () => clearTimeout(t);
  }, [cloud.user]);
  const dismissInvite = () => {
    setInvite(false);
    try { localStorage.setItem('food.cloud.invite', '1'); } catch { /* ignore */ }
  };

  // адреса рецепта в URL: можна додати в закладки чи відкрити з історії
  useEffect(() => {
    const target = detailId ? '#' + encodeURIComponent(detailId) : location.pathname + location.search;
    if ((location.hash || '') !== (detailId ? target : '')) history.replaceState(null, '', target);
  }, [detailId]);

  const ingredients = useMemo(() => allIngredients(dishes), [dishes]);
  const cuisineCounts = useMemo(() => {
    const m: Partial<Record<Cuisine, number>> = {};
    for (const d of dishes) { const c = d.cuisine ?? 'international'; m[c] = (m[c] ?? 0) + 1; }
    return m;
  }, [dishes]);
  const matches = useMemo(() => applyFilters(dishes, filters), [dishes, filters]);
  const sorted = useMemo(() => sortMatches(matches, sort), [matches, sort]);

  // показуємо картки порціями й довантажуємо під час прокрутки
  const PAGE = 36;
  const [limit, setLimit] = useState(PAGE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => setLimit(PAGE), [filters, sort]);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) setLimit((l) => l + PAGE);
    }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [sorted.length, limit]);
  const visible = sorted.slice(0, limit);
  const catCounts = useMemo(() => {
    const counts = new Map<Category, number>();
    for (const m of applyFilters(dishes, { ...filters, categories: [], sub: null })) {
      counts.set(m.dish.category, (counts.get(m.dish.category) ?? 0) + 1);
    }
    return counts;
  }, [dishes, filters]);
  const activeCat = filters.categories.length === 1 ? filters.categories[0] : null;
  const subList = activeCat ? SUBCATEGORIES[activeCat] ?? [] : [];
  const subCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!activeCat) return counts;
    for (const m of applyFilters(dishes, { ...filters, sub: null })) {
      for (const s of subsOf(m.dish)) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return counts;
  }, [dishes, filters, activeCat]);
  const totalNoCat = [...catCounts.values()].reduce((a, b) => a + b, 0);

  const sideFilterCount = activeFilterCount({ ...filters, categories: [] });
  const pantryMode = filters.productMode === 'pantry' && filters.include.length > 0;
  const detail = dishes.find((d) => d.id === detailId) ?? null;
  const [g1Base, g2] = greeting();
  const firstName = (cloud.profile?.name ?? '').trim().split(/\s+/)[0]?.slice(0, 14);
  const g1 = cloud.user && firstName ? `${firstName}, ${g1Base.toLowerCase()}` : g1Base;
  const accountStats = {
    favorites: dishes.filter((d) => d.favorite).length,
    cooked: dishes.reduce((a, d) => a + (d.cookedCount || 0), 0),
    own: dishes.filter(isOwn).length,
    shared: dishes.filter((d) => isOwn(d) && d.shared).length,
    friends: dishes.filter((d) => d.author).length,
    tastings: tastings.length,
  };

  const upsert = (dish: Dish) => {
    const d = { ...dish, updatedAt: Date.now() };
    setDishes((ds) => (ds.some((x) => x.id === d.id) ? ds.map((x) => (x.id === d.id ? d : x)) : [...ds, d]));
  };

  const toggleCat = (c: Category | null) =>
    setFilters({
      ...filters,
      categories: c == null ? [] : filters.categories.includes(c) ? filters.categories.filter((x) => x !== c) : [c],
      sub: null,
    });

  const onImport = async (file: File) => {
    try {
      const now = Date.now();
      const imported = (await parseImport(await file.text())).map((d) => ({ ...d, updatedAt: now }));
      const replace = confirm(`Знайдено ${imported.length} страв.\n\nОК — замінити всю книгу\nСкасувати — додати до існуючих`);
      setDishes((ds) => {
        if (replace) {
          const keep = new Set(imported.map((d) => d.id));
          ds.forEach((d) => !keep.has(d.id) && markDeleted(d.id));
          return imported;
        }
        const ids = new Set(ds.map((d) => d.id));
        return [...ds, ...imported.filter((d) => !ids.has(d.id))];
      });
    } catch (e) {
      alert('Не вдалося імпортувати: ' + (e as Error).message);
    }
  };

  return (
    <div className="app">
      {winter && <><Snow dark={theme === 'dark'} /><Garland /></>}
      <header className="header">
        <div className="brand">
          <span className="brand-mark"><ChefHat size={19} strokeWidth={2} /></span>
          <span className="brand-name">кухонна <b>книга</b></span>
        </div>
        <nav className="views">
          <button className={view === 'recipes' ? 'on' : ''} onClick={() => setView('recipes')}>
            <BookOpen size={16} /> <span>Рецепти</span>
          </button>
          <button className={view === 'plan' ? 'on' : ''} onClick={() => setView('plan')}>
            <CalendarDays size={16} /> <span>Меню</span>
          </button>
          <button className={view === 'tastings' ? 'on' : ''} onClick={() => setView('tastings')}>
            <Wine size={16} /> <span>Дегустації</span>
          </button>
        </nav>
        <div className="header-actions">
          <span className="hide-xs"><ThemeToggle theme={theme} onToggle={toggleTheme} /></span>
          <span className="hide-xs"><WinterToggle on={winter} onToggle={toggleWinter} /></span>
          {!winter && <span className="hide-xs"><AccentPicker accent={accent} onChange={setAccent} /></span>}
          <button className="acc-btn" onClick={() => setAccountOpen(true)} aria-label="Профіль" title={cloud.user ? (cloud.profile?.name || 'Профіль') : 'Увійти'}>
            <Avatar cloud={cloud} size={38} />
          </button>
          <div className="menu-wrap">
            <button className="icon-round" onClick={() => setMenuOpen(!menuOpen)} aria-label="Меню">
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <>
                <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
                <div className="menu">
                  <button onClick={() => { exportDishes(dishes); setMenuOpen(false); }}><Download size={16} /> Експорт у файл</button>
                  <button onClick={() => { fileRef.current?.click(); setMenuOpen(false); }}><Upload size={16} /> Імпорт з файлу</button>
                  <hr />
                  {!cloudEnabled && (
                    <>
                      <SyncStatusLine
                        status={sync.status}
                        lastSync={sync.lastSync}
                        onSync={() => { sync.syncNow(); }}
                        onOpen={() => { setMenuOpen(false); setSyncOpen(true); }}
                      />
                      <hr />
                    </>
                  )}
                  <button
                    className="danger"
                    onClick={() => {
                      setMenuOpen(false);
                      if (confirm('Повернути книгу до прикладів? Ваші страви і фото буде видалено.')) {
                        clearPhotos();
                        const now = Date.now();
                        const seedIds = new Set(SEED.map((d) => d.id));
                        dishes.forEach((d) => !seedIds.has(d.id) && markDeleted(d.id));
                        setDishes(structuredClone(SEED).map((d) => ({ ...d, updatedAt: now })));
                      }
                    }}
                  >
                    <RotateCcw size={16} /> Скинути до прикладів
                  </button>
                </div>
              </>
            )}
          </div>
          <button className="btn primary" onClick={() => (view === 'tastings' ? setTasteEdit({ item: null }) : setEditing('new'))}>
            <Plus size={17} strokeWidth={2.5} /> <span className="hide-sm">{view === 'tastings' ? 'Дегустація' : 'Нова страва'}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {view === 'tastings' ? (
        <TastingsView
          items={tastings}
          onAdd={upsertTasting}
          onOpen={(t, draft) => setTasteEdit(t === 'new' ? { item: null, draft } : { item: t })}
        />
      ) : view === 'plan' ? (
        <MealPlanner dishes={dishes} plan={plan} setPlan={setPlan} goal={goal} setGoal={setGoal} onOpenDish={setDetailId} />
      ) : (
      <>
      <section className="hero">
        <div className="tile hero-bar">
          <h1 className="hero-greet">{g1} <mark>{g2}</mark></h1>
          <div className="search-wrap">
            <Search size={18} className="search-icon" />
            <input
              className="search"
              type="search"
              placeholder="Пошук: борщ, курка, швидко…"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            {filters.search && (
              <button className="search-clear" onClick={() => setFilters({ ...filters, search: '' })} aria-label="Очистити">
                <X size={16} />
              </button>
            )}
          </div>
          <button className="hero-random" onClick={() => setRandomOpen(true)} title="Не знаєш, що приготувати? Крутни барабан">
            <Dices size={19} strokeWidth={2} className="hero-random-icon" />
            <span>Випадкова страва</span>
          </button>
        </div>
      </section>

      <nav className="cats">
        <button className={'cat' + (filters.categories.length === 0 ? ' on' : '')} onClick={() => toggleCat(null)}>
          Усі <span className="cat-count">{totalNoCat}</span>
        </button>
        {CATEGORY_KEYS.map((c) => {
          const Icon = CATEGORY_ICONS[c];
          return (
            <button key={c} className={'cat' + (filters.categories.includes(c) ? ' on' : '')} onClick={() => toggleCat(c)}>
              <Icon size={16} /> {CATEGORIES[c].plural} <span className="cat-count">{catCounts.get(c) ?? 0}</span>
            </button>
          );
        })}
      </nav>
      {subList.length > 0 && (
        <nav className="subcats">
          <button className={'subcat' + (!filters.sub ? ' on' : '')} onClick={() => setFilters({ ...filters, sub: null })}>
            Усі {CATEGORIES[activeCat!].plural.toLowerCase()}
          </button>
          {subList.map((s) => (
            <button
              key={s.id}
              className={'subcat' + (filters.sub === s.id ? ' on' : '')}
              onClick={() => setFilters({ ...filters, sub: filters.sub === s.id ? null : s.id })}
            >
              {s.label} <span>{subCounts.get(s.id) ?? 0}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="layout">
        <aside className={'sidebar' + (filtersOpen ? ' open' : '')}>
          <span className="sheet-handle" />
          <button className="icon-round sidebar-close" onClick={() => setFiltersOpen(false)} aria-label="Закрити">
            <X size={18} />
          </button>
          <FiltersPanel filters={filters} setFilters={setFilters} ingredients={ingredients} cuisineCounts={cuisineCounts} hasFriends={hasFriends} />
          <button className="btn primary full show-sm sheet-cta" onClick={() => setFiltersOpen(false)}>
            Показати {sorted.length} {plural(sorted.length, 'страву', 'страви', 'страв')}
          </button>
        </aside>
        {filtersOpen && <div className="sidebar-backdrop" onClick={() => setFiltersOpen(false)} />}

        <main>
          <div className="toolbar">
            <span className="count">
              <b>{sorted.length}</b> {plural(sorted.length, 'страва', 'страви', 'страв')}
            </span>
            <div className="toolbar-right">
              <button className="btn small show-sm" onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontal size={15} /> Фільтри{sideFilterCount ? <span className="badge">{sideFilterCount}</span> : null}
              </button>
              <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                {(Object.keys(SORT_LABELS) as SortKey[])
                  .filter((k) => k !== 'missing' || pantryMode)
                  .map((k) => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
              </select>
            </div>
          </div>

          {sorted.length ? (
            <div className="grid">
              {visible.map(({ dish, missing }) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  missing={missing}
                  showMissing={pantryMode}
                  onOpen={() => setDetailId(dish.id)}
                  onToggleFav={() => upsert({ ...dish, favorite: !dish.favorite })}
                />
              ))}
              {limit < sorted.length && <div ref={sentinelRef} className="sentinel" />}
            </div>
          ) : (
            <div className="empty tile">
              <span className="empty-icon"><Search size={26} /></span>
              <h3>Нічого не знайшлося</h3>
              <p>Спробуйте прибрати частину фільтрів.</p>
              <button className="btn" onClick={() => setFilters(DEFAULT_FILTERS)}>Скинути все</button>
            </div>
          )}
        </main>
      </div>
      </>
      )}

      {detail && (
        <DishDetail
          key={detail.id}
          dish={detail}
          onClose={() => setDetailId(null)}
          onUpdate={upsert}
          onEdit={() => { setDetailId(null); setEditing(detail); }}
          onAddToPlan={() => setPlanFor(detail)}
          canShare={canShare && isOwn(detail)}
          onCopy={() => {
            setDetailId(null);
            setEditing({ ...recipeOf(detail), id: uid(), favorite: false, cookedCount: 0, createdAt: Date.now(), shared: false });
          }}
          onDelete={() => {
            deletePhoto(detail.photo);
            markDeleted(detail.id);
            setDishes((ds) => ds.filter((d) => d.id !== detail.id));
            setDetailId(null);
          }}
        />
      )}

      {accountOpen && (
        <AccountPanel
          cloud={cloud}
          theme={theme}
          onToggleTheme={toggleTheme}
          accent={accent}
          onAccent={setAccent}
          winter={winter}
          onToggleWinter={toggleWinter}
          stats={accountStats}
          sharedError={sharedError}
          onShareAll={() => {
            const now = Date.now();
            setDishes((ds) => ds.map((d) => (isOwn(d) && !d.shared ? { ...d, shared: true, updatedAt: now } : d)));
          }}
          onClose={() => setAccountOpen(false)}
        />
      )}

      {invite && !cloud.user && !accountOpen && (
        <div className="invite">
          <span className="invite-icon">☁️</span>
          <p>Увійдіть — і книга, меню та дегустації будуть на всіх ваших пристроях.</p>
          <button className="btn primary small" onClick={() => { dismissInvite(); setAccountOpen(true); }}>Увійти</button>
          <button className="icon-btn" onClick={dismissInvite} aria-label="Закрити">×</button>
        </div>
      )}

      {syncOpen && (
        <SyncDialog
          connected={sync.connected}
          login={sync.login}
          status={sync.status}
          onConnect={sync.connect}
          onDisconnect={sync.disconnect}
          onClose={() => setSyncOpen(false)}
        />
      )}

      {planFor && (
        <AddToPlan
          dish={planFor}
          onAdd={(day, slot, servings) => setPlan((p) => addItem(p, day, slot, planFor.id, servings))}
          onClose={() => setPlanFor(null)}
        />
      )}

      {editing && (
        <DishForm
          initial={editing === 'new' ? null : editing}
          knownIngredients={ingredients}
          canShare={canShare && (editing === 'new' || isOwn(editing))}
          onCancel={() => setEditing(null)}
          onSave={(d) => { upsert(d); setEditing(null); setDetailId(d.id); }}
        />
      )}

      {tasteEdit && (
        <TastingForm
          initial={tasteEdit.item}
          draft={tasteEdit.draft}
          places={tastePlaces}
          onClose={() => setTasteEdit(null)}
          onSave={(t) => { upsertTasting(t); setTasteEdit(null); }}
          onDelete={(t) => {
            deletePhoto(t.photo);
            markDeleted(t.id);
            setTastings((list) => list.filter((x) => x.id !== t.id));
            setTasteEdit(null);
          }}
        />
      )}

      {randomOpen && (
        <Randomizer
          all={dishes}
          filtered={matches.map((m) => m.dish)}
          hasFilters={activeFilterCount(filters) > 0 || !!filters.search}
          onClose={() => setRandomOpen(false)}
          onOpen={(id) => { setRandomOpen(false); setDetailId(id); }}
        />
      )}
    </div>
  );
}
