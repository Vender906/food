import { useEffect, useRef } from 'react';

/* Кнопка/жест «Назад» закриває верхнє вікно (картку, фільтри, режим готування), а не весь сайт.
   Кожен відкритий шар додає запис в історію браузера; popstate закриває верхній шар.
   Якщо шар закрили кнопкою — прибираємо його запис через history.back(). */

interface Layer {
  close: () => void;
  /** закрито жестом «Назад» — запис в історії вже знято */
  popped: boolean;
}

const layers: Layer[] = [];
let ignorePops = 0;
let pendingBack: number | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    const top = layers.pop();
    if (top) {
      top.popped = true;
      top.close();
    }
  });
}

function open(layer: Layer) {
  if (pendingBack != null) {
    // попередній шар щойно закрився і одразу відкрився новий — займаємо його запис в історії
    clearTimeout(pendingBack);
    pendingBack = null;
  } else {
    history.pushState({ layer: layers.length + 1 }, '');
  }
  layers.push(layer);
}

function release(layer: Layer) {
  const i = layers.indexOf(layer);
  if (i >= 0) layers.splice(i, 1);
  if (layer.popped) return;
  // відкладаємо: якщо цієї ж миті відкриється інше вікно, воно використає цей запис
  if (pendingBack != null) {
    clearTimeout(pendingBack);
    ignorePops++;
    history.back();
  }
  pendingBack = window.setTimeout(() => {
    pendingBack = null;
    ignorePops++;
    history.back();
  }, 0);
}

/** Поки active — «Назад» викликає onClose замість виходу зі сторінки. */
export function useBackClose(active: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { close: () => ref.current(), popped: false };
    open(layer);
    return () => release(layer);
  }, [active]);
}
