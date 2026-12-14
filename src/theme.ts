import { useCallback, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';
export type Accent = 'lime' | 'violet' | 'coral' | 'sky' | 'pink';

export const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: 'lime', label: 'Лайм', swatch: '#c5f82a' },
  { id: 'violet', label: 'Фіолет', swatch: '#8b5cf6' },
  { id: 'coral', label: 'Корал', swatch: '#ff6b4a' },
  { id: 'sky', label: 'Блакить', swatch: '#38bdf8' },
  { id: 'pink', label: 'Фуксія', swatch: '#ff4fa3' },
];

const THEME_KEY = 'food.theme';
const ACCENT_KEY = 'food.accent';
const WINTER_KEY = 'food.winter';
const root = document.documentElement;

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { ready: Promise<void> };
};

function withTransition(update: () => void, origin?: { x: number; y: number }) {
  const doc = document as ViewTransitionDoc;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduced) return update();

  const t = doc.startViewTransition(() => flushSync(update));
  if (!origin) return;
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  t.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  });
}

export function useAppearance() {
  const [theme, setThemeState] = useState<Theme>(() => (root.dataset.theme as Theme) || 'light');
  const [accent, setAccentState] = useState<Accent>(() => (root.dataset.accent as Accent) || 'lime');

  const toggleTheme = useCallback(
    (e?: MouseEvent) => {
      const next: Theme = theme === 'dark' ? 'light' : 'dark';
      withTransition(
        () => {
          root.dataset.theme = next;
          setThemeState(next);
          try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
        },
        e ? { x: e.clientX, y: e.clientY } : undefined,
      );
    },
    [theme],
  );

  const setAccent = useCallback((a: Accent) => {
    withTransition(() => {
      root.dataset.accent = a;
      setAccentState(a);
      try { localStorage.setItem(ACCENT_KEY, a); } catch { /* ignore */ }
    });
  }, []);

  const [winter, setWinterState] = useState(() => root.dataset.winter === 'on');
  const toggleWinter = useCallback(
    (e?: MouseEvent) => {
      const next = !winter;
      withTransition(
        () => {
          if (next) root.dataset.winter = 'on';
          else delete root.dataset.winter;
          setWinterState(next);
          try { localStorage.setItem(WINTER_KEY, next ? '1' : '0'); } catch { /* ignore */ }
        },
        e ? { x: e.clientX, y: e.clientY } : undefined,
      );
    },
    [winter],
  );

  return { theme, toggleTheme, accent, setAccent, winter, toggleWinter };
}
