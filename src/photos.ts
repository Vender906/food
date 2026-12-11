import { useEffect, useState } from 'react';
import { uid } from './util';

/* Фото, які користувач завантажує сам, зберігаються в IndexedDB (localStorage для них замалий).
   У страві лежить лише посилання виду "idb:<id>". */

export const IDB_PREFIX = 'idb:';
const DB_NAME = 'food-photos';
const STORE = 'photos';

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      }),
  );
}

const cache = new Map<string, string>();
const isIdb = (ref?: string) => !!ref && ref.startsWith(IDB_PREFIX);

export async function savePhoto(dataUrl: string): Promise<string> {
  const id = uid();
  await run('readwrite', (s) => s.put(dataUrl, id));
  cache.set(id, dataUrl);
  return IDB_PREFIX + id;
}

export async function deletePhoto(ref?: string) {
  if (!isIdb(ref)) return;
  const id = ref!.slice(IDB_PREFIX.length);
  cache.delete(id);
  try {
    await run('readwrite', (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export async function clearPhotos() {
  cache.clear();
  try {
    await run('readwrite', (s) => s.clear());
  } catch {
    /* ignore */
  }
}

export async function resolvePhoto(ref?: string): Promise<string | undefined> {
  if (!ref) return undefined;
  if (!isIdb(ref)) return ref;
  const id = ref.slice(IDB_PREFIX.length);
  if (cache.has(id)) return cache.get(id);
  let v = await run<string | undefined>('readonly', (s) => s.get(id));
  if (!v) v = await fetchFromServer(id);
  if (v) cache.set(id, v);
  return v;
}

/** Звідки брати фото, завантажені на іншому пристрої (підключає модуль синхронізації). */
let remoteFetcher: ((id: string) => Promise<string | undefined>) | null = null;
export function setRemotePhotoFetcher(fn: typeof remoteFetcher) {
  remoteFetcher = fn;
}
/** Фото спільних рецептів інших людей (доступні всім). */
let sharedFetcher: ((id: string) => Promise<string | undefined>) | null = null;
export function setSharedPhotoFetcher(fn: typeof sharedFetcher) {
  sharedFetcher = fn;
}

/** Фото з іншого пристрою: беремо зі сховища синхронізації й зберігаємо локально. */
async function fetchFromServer(id: string): Promise<string | undefined> {
  if (!remoteFetcher && !sharedFetcher) return undefined;
  try {
    let data = remoteFetcher ? await remoteFetcher(id).catch(() => undefined) : undefined;
    if (!data && sharedFetcher) data = await sharedFetcher(id);
    if (!data?.startsWith('data:image/')) return undefined;
    await run('readwrite', (s) => s.put(data, id)).catch(() => undefined);
    return data;
  } catch {
    return undefined;
  }
}

function syncSrc(ref?: string) {
  if (!ref) return undefined;
  return isIdb(ref) ? cache.get(ref.slice(IDB_PREFIX.length)) : ref;
}

export function usePhoto(ref?: string): string | undefined {
  const [src, setSrc] = useState(() => syncSrc(ref));
  useEffect(() => {
    let alive = true;
    setSrc(syncSrc(ref));
    resolvePhoto(ref)
      .then((v) => alive && setSrc(v))
      .catch(() => alive && setSrc(undefined));
    return () => {
      alive = false;
    };
  }, [ref]);
  return src;
}

/** Зменшує фото до 1000 px за довшою стороною і стискає: WebP, де браузер уміє, інакше JPEG.
 *  Так фото займає ~60–150 КБ і лишається чітким на екрані телефона й комп’ютера. */
export async function resizeImage(file: File, max = 1000, quality = 0.72): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // прозорі PNG — на білому, а не на чорному
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', quality);
  const jpeg = canvas.toDataURL('image/jpeg', quality + 0.03);
  // браузер без WebP поверне PNG — тоді JPEG; і беремо менший з двох
  return webp.startsWith('data:image/webp') && webp.length < jpeg.length ? webp : jpeg;
}
