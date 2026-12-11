import { useRef, useState } from 'react';
import { Download, ImagePlus, Link2, Loader2, Plus, Trash2, X } from 'lucide-react';
import { fetchImage, importRecipe } from '../importer';
import { CATEGORIES, CATEGORY_KEYS, CUISINES, CUISINE_KEYS, DIFFICULTY, type Category, type Cuisine, type Difficulty, type Dish } from '../types';
import { norm, uid } from '../util';
import { deletePhoto, resizeImage, savePhoto } from '../photos';
import { Modal } from './Modal';
import { Photo } from './Photo';

interface Props {
  initial: Dish | null;
  knownIngredients: string[];
  onSave: (d: Dish) => void;
  onCancel: () => void;
  /** людина увійшла — власну страву можна показати всім */
  canShare?: boolean;
}

interface Row {
  name: string;
  qty: string;
  unit: string;
}

const UNITS = ['г', 'кг', 'мл', 'л', 'шт', 'ст.л.', 'ч.л.', 'зубч.', 'скибки', 'банка', 'за смаком'];

export function DishForm({ initial, knownIngredients, onSave, onCancel, canShare }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'main');
  const [cuisine, setCuisine] = useState<Cuisine>(initial?.cuisine ?? 'international');
  const [calories, setCalories] = useState(String(initial?.calories ?? ''));
  const [time, setTime] = useState(String(initial?.time ?? ''));
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 1);
  const [servings, setServings] = useState(String(initial?.servings ?? 2));
  const [photo, setPhoto] = useState<string | undefined>(initial?.photo);
  const [urlMode, setUrlMode] = useState(false);
  const [urlText, setUrlText] = useState('');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>(
    initial?.ingredients.map((x) => ({ name: x.name, qty: x.qty != null ? String(x.qty) : '', unit: x.unit ?? '' })) ?? [
      { name: '', qty: '', unit: '' },
    ],
  );
  const [stepsText, setStepsText] = useState(initial?.steps.join('\n') ?? '');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  // нові страви за замовчуванням спільні
  const [shared, setShared] = useState(initial ? !!initial.shared : true);
  const [error, setError] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const updateRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  /** Замінює фото, прибираючи з браузера попереднє тимчасове (не початкове) фото. */
  const replacePhoto = (next: string | undefined) => {
    if (photo !== initial?.photo) deletePhoto(photo);
    setPhoto(next);
  };

  const onFile = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      replacePhoto(await savePhoto(await resizeImage(file)));
    } catch {
      setError('Не вдалося обробити фото');
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    if (photo !== initial?.photo) deletePhoto(photo);
    onCancel();
  };

  /** Заповнює форму рецептом зі сторінки за посиланням. */
  const fillFromUrl = async () => {
    if (!importUrl.trim()) return;
    setImporting(true);
    setImportMsg('');
    setError('');
    try {
      const r = await importRecipe(importUrl, knownIngredients);
      setName(r.name);
      setCategory(r.category);
      if (r.calories) setCalories(String(r.calories));
      if (r.time) setTime(String(r.time));
      if (r.servings) setServings(String(r.servings));
      if (r.ingredients.length) {
        setRows(r.ingredients.map((x) => ({ name: x.name, qty: x.qty != null ? String(x.qty) : '', unit: x.unit ?? '' })));
      }
      if (r.steps.length) setStepsText(r.steps.join('\n'));
      if (r.tags.length) setTagsText(r.tags.join(', '));
      if (r.notes) setNotes(r.notes);
      if (r.imageUrl) {
        const data = await fetchImage(r.imageUrl);
        let saved = false;
        if (data) {
          try {
            const blob = await (await fetch(data)).blob();
            replacePhoto(await savePhoto(await resizeImage(new File([blob], 'photo'))));
            saved = true;
          } catch {
            /* фото не обов'язкове */
          }
        }
        // не вдалося завантажити — показуємо за прямим посиланням
        if (!saved) replacePhoto(r.imageUrl);
      }
      setImportMsg(
        r.complete
          ? `Заповнено: ${r.ingredients.length} продуктів, ${r.steps.length} кроків. Перевірте назви продуктів і калорії.`
          : 'На сторінці не знайшлося структурованого рецепта — взяли лише назву й фото. Решту заповніть вручну.',
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ingredients = rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: norm(r.name),
        qty: r.qty.trim() ? Number(r.qty.replace(',', '.')) : undefined,
        unit: r.unit.trim() || undefined,
      }));
    if (!name.trim()) return setError('Вкажіть назву страви');
    if (!ingredients.length) return setError('Додайте хоча б один продукт');
    if (ingredients.some((x) => x.qty != null && isNaN(x.qty))) return setError('Кількість має бути числом');

    if (initial?.photo && initial.photo !== photo) deletePhoto(initial.photo);
    onSave({
      id: initial?.id ?? uid(),
      name: name.trim(),
      category,
      cuisine,
      calories: Number(calories) || 0,
      time: Number(time) || 0,
      difficulty,
      servings: Math.max(1, Number(servings) || 1),
      ingredients,
      steps: stepsText.split('\n').map((s) => s.trim()).filter(Boolean),
      tags: tagsText.split(',').map((s) => norm(s).replace(/^#/, '')).filter(Boolean),
      notes: notes.trim() || undefined,
      photo,
      favorite: initial?.favorite ?? false,
      cookedCount: initial?.cookedCount ?? 0,
      lastCooked: initial?.lastCooked,
      createdAt: initial?.createdAt ?? Date.now(),
      rating: initial?.rating,
      myNotes: initial?.myNotes,
      shared: canShare ? shared : initial?.shared,
    });
  };

  return (
    <Modal onClose={cancel} size="lg">
      <form className="form" onSubmit={submit}>
        <h2 className="modal-title">{initial ? 'Редагувати страву' : 'Нова страва'}</h2>

        {!initial && (
          <div className="import-row">
            <span className="import-label"><Link2 size={15} /> Є посилання на рецепт? Заповню форму автоматично</span>
            <div className="import-field">
              <input
                type="url"
                placeholder="https://… сторінка з рецептом"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fillFromUrl(); } }}
              />
              <button type="button" className="btn primary" disabled={importing || !importUrl.trim()} onClick={fillFromUrl}>
                {importing ? <><Loader2 size={16} className="spin" /> Завантажую…</> : <><Download size={16} /> Заповнити</>}
              </button>
            </div>
            {importMsg && <p className="import-msg">{importMsg}</p>}
          </div>
        )}

        <div className="photo-field">
          <div
            className={'photo-drop' + (busy ? ' busy' : '')}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f?.type.startsWith('image/')) onFile(f);
            }}
          >
            {photo ? (
              <Photo photo={photo} category={category} alt={name} />
            ) : (
              <div className="photo-drop-empty">
                <ImagePlus size={28} strokeWidth={1.5} />
                <span>Додайте фото страви</span>
                <small>натисніть або перетягніть файл</small>
              </div>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          <div className="photo-tools">
            <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} /> {photo ? 'Замінити' : 'Завантажити'}
            </button>
            <button type="button" className="btn small" onClick={() => setUrlMode(!urlMode)}>
              <Link2 size={15} /> Посилання
            </button>
            {photo && (
              <button type="button" className="btn small quiet danger" onClick={() => replacePhoto(undefined)}>
                <Trash2 size={15} /> Прибрати
              </button>
            )}
          </div>
          {urlMode && (
            <div className="url-row">
              <input value={urlText} onChange={(e) => setUrlText(e.target.value)} placeholder="https://…/photo.jpg" />
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  if (urlText.trim()) replacePhoto(urlText.trim());
                  setUrlText('');
                  setUrlMode(false);
                }}
              >
                Вставити
              </button>
            </div>
          )}
        </div>

        <label className="field">
          <span>Назва</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="напр. Плов з куркою" />
        </label>

        <div className="form-grid">
          <label className="field">
            <span>Категорія</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{CATEGORIES[c].label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Кухня</span>
            <select value={cuisine} onChange={(e) => setCuisine(e.target.value as Cuisine)}>
              {CUISINE_KEYS.map((c) => <option key={c} value={c}>{CUISINES[c]}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Складність</span>
            <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as Difficulty)}>
              {([1, 2, 3] as Difficulty[]).map((d) => <option key={d} value={d}>{DIFFICULTY[d]}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Ккал / порція</span>
            <input type="number" inputMode="numeric" min={0} value={calories} onChange={(e) => setCalories(e.target.value)} />
          </label>
          <label className="field">
            <span>Час, хв</span>
            <input type="number" inputMode="numeric" min={0} value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className="field">
            <span>Порцій</span>
            <input type="number" inputMode="numeric" min={1} value={servings} onChange={(e) => setServings(e.target.value)} />
          </label>
        </div>

        <div className="field">
          <span>Продукти</span>
          <datalist id="ing-names">
            {knownIngredients.map((x) => <option key={x} value={x} />)}
          </datalist>
          <datalist id="units">
            {UNITS.map((u) => <option key={u} value={u} />)}
          </datalist>
          <div className="ing-rows">
            {rows.map((r, i) => (
              <div className="ing-row" key={i}>
                <input list="ing-names" placeholder="продукт" value={r.name} onChange={(e) => updateRow(i, { name: e.target.value })} />
                <input inputMode="decimal" placeholder="к-сть" value={r.qty} onChange={(e) => updateRow(i, { qty: e.target.value })} />
                <input list="units" placeholder="од." value={r.unit} onChange={(e) => updateRow(i, { unit: e.target.value })} />
                <button type="button" className="icon-btn" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Видалити">
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn small quiet add-row" onClick={() => setRows([...rows, { name: '', qty: '', unit: '' }])}>
            <Plus size={15} /> Додати продукт
          </button>
        </div>

        <label className="field">
          <span>Приготування <em>кожен крок з нового рядка</em></span>
          <textarea rows={6} value={stepsText} onChange={(e) => setStepsText(e.target.value)} placeholder={'Наріжте…\nОбсмажте…'} />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span>Теги <em>через кому</em></span>
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="швидко, корисно" />
          </label>
          <label className="field">
            <span>Нотатки</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="напр. краще з часником" />
          </label>
        </div>

        {canShare && (
          <label className="frow clickable share-row">
            <span>
              <b>Показати всім</b>
              <em>Рецепт з’явиться в книзі інших людей з вашим ім’ям. Змінювати його зможете лише ви</em>
            </span>
            <input type="checkbox" className="switch" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          </label>
        )}

        {error && <p className="error">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn quiet" onClick={cancel}>Скасувати</button>
          <button type="submit" className="btn primary" disabled={busy}>Зберегти</button>
        </div>
      </form>
    </Modal>
  );
}
