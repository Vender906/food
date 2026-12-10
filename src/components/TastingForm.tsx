import { useMemo, useRef, useState } from 'react';
import { Camera, Link2, Trash2, X } from 'lucide-react';
import { fetchImage } from '../importer';
import { CUISINES, CUISINE_KEYS, type Cuisine } from '../types';
import { deletePhoto, resizeImage, savePhoto, usePhoto } from '../photos';
import { KINDS, KIND_KEYS, VERDICTS, VERDICT_KEYS, guessKind, newTasting, type TasteKind, type Tasting } from '../tastings';
import { Modal } from './Modal';
import { KIND_ICONS } from './Tastings';

const PLACEHOLDERS: Record<TasteKind, string> = {
  dish: 'Напр. Піца з грушею і горгонзолою',
  wine: 'Напр. Сапераві 2019, Шабо',
  drink: 'Напр. Флет вайт на вівсяному',
  dessert: 'Напр. Фісташкове тірамісу',
  product: 'Напр. Сир бри з трюфелем',
};

const isUrl = (s: string) => s.startsWith('http://') || s.startsWith('https://');

interface Props {
  initial: Tasting | null;
  draft?: Partial<Tasting>;
  places: string[];
  onSave: (t: Tasting) => void;
  onDelete: (t: Tasting) => void;
  onClose: () => void;
}

export function TastingForm({ initial, draft, places, onSave, onDelete, onClose }: Props) {
  const [t, setT] = useState<Tasting>(() => initial ?? newTasting(draft ?? {}));
  const [kindTouched, setKindTouched] = useState(!!initial || !!draft?.kind);
  const [busy, setBusy] = useState(false);
  const [urlMode, setUrlMode] = useState(false);
  const [urlText, setUrlText] = useState('');
  const [photoError, setPhotoError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photo = usePhoto(t.photo);
  const set = (patch: Partial<Tasting>) => setT((prev) => ({ ...prev, ...patch }));
  const cuisineOptions = useMemo(() => [...CUISINE_KEYS].sort((a, b) => CUISINES[a].localeCompare(CUISINES[b], 'uk')), []);

  const replacePhoto = (ref: string | undefined) => {
    if (t.photo && t.photo !== initial?.photo) deletePhoto(t.photo);
    setPhotoError(false);
    set({ photo: ref });
  };

  const addPhoto = async (file: File) => {
    setBusy(true);
    try {
      replacePhoto(await savePhoto(await resizeImage(file, 1000, 0.8)));
    } finally {
      setBusy(false);
    }
  };

  /** фото з посилання: завантажуємо й зберігаємо на пристрої; не вдалося — лишаємо саме посилання */
  const addPhotoUrl = async () => {
    const url = urlText.trim();
    if (!isUrl(url)) return;
    setBusy(true);
    try {
      const data = await fetchImage(url);
      let ref: string = url;
      if (data) {
        try {
          const blob = await (await fetch(data)).blob();
          ref = await savePhoto(await resizeImage(new File([blob], 'photo', { type: blob.type }), 1000, 0.8));
        } catch {
          /* лишаємо посилання */
        }
      }
      replacePhoto(ref);
      setUrlText('');
      setUrlMode(false);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const name = t.name.trim();
    if (!name) return;
    if (initial?.photo && initial.photo !== t.photo) deletePhoto(initial.photo);
    onSave({ ...t, name, place: t.place?.trim() || undefined, price: t.price?.trim() || undefined, note: t.note?.trim() || undefined, updatedAt: Date.now() });
  };

  return (
    <Modal onClose={onClose} size="md">
      <form className="taste-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h2 className="modal-title">{initial ? 'Дегустація' : 'Нова дегустація'}</h2>

        <div className="taste-kinds">
          {KIND_KEYS.map((k) => {
            const Icon = KIND_ICONS[k];
            return (
              <button type="button" key={k} className={t.kind === k ? 'on' : ''} onClick={() => { set({ kind: k }); setKindTouched(true); }}>
                <Icon size={18} /> <span>{KINDS[k].label}</span>
              </button>
            );
          })}
        </div>

        <label className="field">
          <span>Що скуштували</span>
          <input
            autoFocus={!initial}
            value={t.name}
            onChange={(e) => set({ name: e.target.value, ...(kindTouched ? {} : { kind: guessKind(e.target.value) }) })}
            placeholder={PLACEHOLDERS[t.kind]}
          />
        </label>

        <div className="taste-verdict-pick">
          {VERDICT_KEYS.map((v) => (
            <button type="button" key={v} className={`tq-${v}` + (t.verdict === v ? ' on' : '')} onClick={() => set({ verdict: v })}>
              <span>{VERDICTS[v].emoji}</span> {VERDICTS[v].label}
            </button>
          ))}
        </div>

        <label className="field">
          <span>Де <em>заклад, магазин, місто</em></span>
          <input value={t.place ?? ''} onChange={(e) => set({ place: e.target.value })} list="taste-places" placeholder="Напр. Celentano, Львів" />
          <datalist id="taste-places">
            {places.map((p) => <option key={p} value={p} />)}
          </datalist>
        </label>

        <div className="taste-form-row">
          <label className="field">
            <span>Кухня</span>
            <select value={t.cuisine ?? ''} onChange={(e) => set({ cuisine: (e.target.value || undefined) as Cuisine | undefined })}>
              <option value="">—</option>
              {cuisineOptions.map((c) => <option key={c} value={c}>{CUISINES[c]}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Ціна</span>
            <input value={t.price ?? ''} onChange={(e) => set({ price: e.target.value })} placeholder="320 ₴" />
          </label>
          <label className="field">
            <span>Коли</span>
            <input type="date" value={t.date} onChange={(e) => set({ date: e.target.value || t.date })} />
          </label>
        </div>

        <label className="field">
          <span>Нотатка</span>
          <textarea rows={3} value={t.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Що саме сподобалось, з чим пити, що замовити наступного разу…" />
        </label>

        <div className="taste-photo">
          {photo ? (
            <div className="taste-photo-preview">
              <img src={photo} alt="" onError={() => setPhotoError(true)} onLoad={() => setPhotoError(false)} />
              <button type="button" className="icon-round" onClick={() => replacePhoto(undefined)} aria-label="Прибрати фото"><X size={16} /></button>
            </div>
          ) : (
            <div className="taste-photo-tools">
              <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Camera size={16} /> {busy ? 'Обробляю…' : 'Додати фото'}
              </button>
              <button type="button" className={'btn' + (urlMode ? ' on' : '')} onClick={() => setUrlMode(!urlMode)} disabled={busy}>
                <Link2 size={16} /> З посилання
              </button>
            </div>
          )}
          {!photo && urlMode && (
            <div className="url-row taste-url-row">
              <input
                autoFocus
                type="url"
                inputMode="url"
                value={urlText}
                onChange={(e) => setUrlText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPhotoUrl(); } }}
                placeholder="https://…/photo.jpg"
              />
              <button type="button" className="btn primary" onClick={addPhotoUrl} disabled={busy || !isUrl(urlText.trim())}>
                {busy ? 'Завантажую…' : 'Додати'}
              </button>
            </div>
          )}
          {photo && photoError && <p className="taste-photo-error">Не вдалося показати фото за цим посиланням — спробуйте інше або завантажте з галереї.</p>}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f); e.target.value = ''; }}
          />
        </div>

        <div className="form-actions">
          {initial && (
            <button type="button" className="btn quiet danger" style={{ marginRight: 'auto' }} onClick={() => confirm(`Видалити «${initial.name}»?`) && onDelete(initial)}>
              <Trash2 size={16} /> Видалити
            </button>
          )}
          <button type="button" className="btn quiet" onClick={onClose}>Скасувати</button>
          <button type="submit" className="btn primary" disabled={!t.name.trim()}>Зберегти</button>
        </div>
      </form>
    </Modal>
  );
}
