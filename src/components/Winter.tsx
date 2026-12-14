import { useEffect, useRef } from 'react';
import { Snowflake } from 'lucide-react';

/** Сніг, що падає за картками. Легкий: одне полотно, пауза у фоновій вкладці, без руху — якщо людина вимкнула анімації. */
export function Snow({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(2, devicePixelRatio || 1);
    let w = 0, h = 0;

    interface Flake { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number }
    let flakes: Flake[] = [];
    const make = (y?: number): Flake => {
      const r = 0.8 + Math.random() ** 2 * 2.8; // більшість дрібні, кілька великих — «ближчі»
      return { x: Math.random() * w, y: y ?? Math.random() * h, r, vy: 0.25 + r * 0.22, sway: 0.3 + Math.random() * 0.9, phase: Math.random() * Math.PI * 2, a: 0.45 + Math.random() * 0.5 };
    };
    const resize = () => {
      w = innerWidth;
      h = innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(140, (w * h) / 9000));
      flakes = Array.from({ length: n }, () => make());
    };
    resize();

    const color = dark ? '255, 255, 255' : '150, 190, 228';
    let raf = 0;
    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        ctx.beginPath();
        ctx.fillStyle = `rgba(${color}, ${f.a})`;
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const step = () => {
      t += 0.012;
      for (const f of flakes) {
        f.y += f.vy;
        f.x += Math.sin(t * f.sway + f.phase) * 0.35;
        if (f.y > h + 5) Object.assign(f, make(-5));
        if (f.x < -5) f.x = w + 5;
        else if (f.x > w + 5) f.x = -5;
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    if (still) draw();
    else raf = requestAnimationFrame(step);

    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !still) raf = requestAnimationFrame(step);
    };
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [dark]);

  return <canvas ref={ref} className="snow" aria-hidden />;
}

/** провід провисає між лампочками: 20 дуг на всю ширину */
const WIRE = 'M0 1 ' + Array.from({ length: 20 }, (_, i) => `Q ${i * 5 + 2.5} 10 ${i * 5 + 5} 1`).join(' ');

const BULBS = ['#ff5a5f', '#ffd166', '#5ee08a', '#5ab8ff', '#c38bff'];

/** Гірлянда вздовж верхнього краю сторінки. */
export function Garland() {
  return (
    <div className="garland" aria-hidden>
      <svg className="garland-wire" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d={WIRE} vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: 20 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${2.5 + i * 5}%`,
            ['--c' as string]: BULBS[i % BULBS.length],
            animationDelay: `${(i * 0.37) % 2.4}s`,
          }}
        />
      ))}
    </div>
  );
}

export function WinterToggle({ on, onToggle }: { on: boolean; onToggle: (e: React.MouseEvent) => void }) {
  return (
    <button
      className={'icon-round winter-toggle' + (on ? ' on' : '')}
      onClick={onToggle}
      aria-label={on ? 'Вимкнути зимову тему' : 'Зимова тема'}
      title={on ? 'Вимкнути зимову тему' : 'Зимова тема'}
    >
      <Snowflake size={18} />
    </button>
  );
}
