import { useEffect, useRef, useState } from 'react';
import { useBackClose } from '../backstack';
import { createPortal } from 'react-dom';
import { BellRing, Check, ChevronLeft, ChevronRight, ListChecks, Mic, MicOff, Pause, Play, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { canListen, canSpeak, listen, speak, stopSpeaking, ukVoice, type Command } from '../voice';
import type { Dish } from '../types';
import { fmtQty } from '../util';

interface Props {
  dish: Dish;
  servings: number;
  onClose: () => void;
  onCooked: () => void;
}

/* ---------- таймери з тексту кроку ---------- */

interface Found {
  label: string;
  seconds: number;
}

/** Знаходить у кроці тривалості: «15 хв», «1–1,5 год», «30 секунд», «2 години 30 хвилин». */
export function findTimers(text: string): Found[] {
  const out: Found[] = [];
  const re = /(\d+(?:[.,]\d+)?)(?:\s*[–—-]\s*(\d+(?:[.,]\d+)?))?\s*(год(?:ин[уи]?|\.)?|хв(?:илин[уи]?|\.)?|сек(?:унд[уи]?|\.)?)(?![а-яіїєґ])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const a = parseFloat(m[1].replace(',', '.'));
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
    const unit = m[3].toLowerCase();
    const mult = unit.startsWith('год') ? 3600 : unit.startsWith('хв') ? 60 : 1;
    const seconds = Math.round(Math.max(a, b) * mult);
    if (seconds < 10 || seconds > 12 * 3600) continue;
    if (!out.some((x) => x.seconds === seconds)) out.push({ label: m[0].replace(/\s+/g, ' ').replace(/\.$/, ''), seconds });
  }
  return out;
}

interface RunTimer {
  id: number;
  label: string;
  step: number;
  total: number;
  /** коли закінчиться (мс); для паузи — залишок */
  end: number;
  paused?: number;
  done?: boolean;
}

const fmtLeft = (s: number) => {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

let audio: AudioContext | null = null;
function beep() {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    [0, 0.35, 0.7].forEach((d) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.28);
      o.connect(g).connect(audio!.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  } catch {
    /* ignore */
  }
  navigator.vibrate?.([300, 150, 300, 150, 300]);
}

/* ---------- режим готування ---------- */

export function CookMode({ dish, servings, onClose, onCooked }: Props) {
  const [step, setStep] = useState(0);
  const [showIngs, setShowIngs] = useState(false);
  const [timers, setTimers] = useState<RunTimer[]>([]);
  const [, setNow] = useState(Date.now());
  const [wake, setWake] = useState<'on' | 'off' | 'na'>('na');
  const touchX = useRef<number | null>(null);
  const total = dish.steps.length;
  const last = step === total - 1;
  const factor = servings / dish.servings;
  useBackClose(true, onClose);

  /* ---------- голос: читати кроки й слухати команди ---------- */
  const [readAloud, setReadAloud] = useState(() => canSpeak && localStorage.getItem('food.cook.read') === '1');
  const [listening, setListening] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const toastTimer = useRef<number>();
  const flash = (text: string, ok = true) => {
    setToast({ text, ok });
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  };
  const stepText = (i: number) => `Крок ${i + 1}. ${dish.steps[i] ?? ''}`;
  const ingredientsText = () =>
    'Продукти: ' +
    dish.ingredients
      .map((ing) => [ing.name, ing.qty != null ? fmtQty(ing.qty * factor) : '', ing.unit ?? ''].filter(Boolean).join(' '))
      .join('; ');

  const toggleRead = () => {
    const on = !readAloud;
    setReadAloud(on);
    try { localStorage.setItem('food.cook.read', on ? '1' : '0'); } catch { /* ignore */ }
    if (on) speak(stepText(step));
    else stopSpeaking();
  };

  // новий крок — читаємо вголос
  useEffect(() => {
    if (readAloud) speak(stepText(step));
  }, [step]);
  useEffect(() => () => stopSpeaking(), []);

  // команди виконуємо з найсвіжішим станом
  const onCommand = useRef<(c: Command, heard: string) => void>(() => undefined);
  onCommand.current = (c, heard) => {
    switch (c.type) {
      case 'next':
        if (step < total - 1) { setStep(step + 1); flash('✓ Далі'); } else flash('Це останній крок');
        break;
      case 'prev':
        if (step > 0) { setStep(step - 1); flash('✓ Назад'); } else flash('Це перший крок');
        break;
      case 'step':
        if (c.n >= 1 && c.n <= total) { setStep(c.n - 1); flash(`✓ Крок ${c.n}`); } else flash(`Немає кроку ${c.n}`, false);
        break;
      case 'repeat':
        speak(stepText(step));
        flash('✓ Повторюю');
        break;
      case 'ingredients':
        setShowIngs(true);
        speak(ingredientsText());
        flash('✓ Продукти');
        break;
      case 'stop':
        stopSpeaking();
        flash('✓ Тихо');
        break;
      case 'timer': {
        const own = findTimers(c.text)[0] ?? findTimers(dish.steps[step] ?? '')[0];
        if (own) { startTimer(own); flash(`✓ Таймер ${own.label}`); if (readAloud) speak(`Таймер ${own.label}`); }
        else flash('Скажіть, наприклад: «таймер 10 хвилин»', false);
        break;
      }
    }
    void heard;
  };

  useEffect(() => {
    if (!listening) return;
    return listen(
      (c, heard) => onCommand.current(c, heard),
      (err) => {
        setListening(false);
        flash(
          err === 'denied' ? 'Немає доступу до мікрофона — дозвольте його в браузері'
            : err === 'network' ? 'Для голосових команд потрібен інтернет'
            : 'Мікрофон вимкнувся — увімкніть ще раз',
          false,
        );
      },
    );
  }, [listening]);

  // екран не гасне, поки відкритий режим готування
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
        setWake(lock ? 'on' : 'na');
        lock?.addEventListener('release', () => setWake('off'));
      } catch {
        setWake('na');
      }
    };
    request();
    const onVis = () => document.visibilityState === 'visible' && request();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => undefined);
    };
  }, []);

  // відлік таймерів
  useEffect(() => {
    if (!timers.some((t) => !t.done && t.paused == null)) return;
    const iv = setInterval(() => {
      const now = Date.now();
      setNow(now);
      setTimers((ts) =>
        ts.map((t) => {
          if (t.done || t.paused != null || t.end > now) return t;
          beep();
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification('Таймер: ' + dish.name, { body: `${t.label} — готово (крок ${t.step + 1})` }); } catch { /* ignore */ }
          }
          return { ...t, done: true };
        }),
      );
    }, 500);
    return () => clearInterval(iv);
  }, [timers, dish.name]);

  // клавіатура: ← → для кроків, Esc — вийти
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); setStep((s) => Math.min(total - 1, s + 1)); }
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
      if (e.key === 'Escape') {
        // закриваємо лише режим готування, а не картку рецепта під ним
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [total, onClose]);

  const startTimer = (f: Found) => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => undefined);
    try { audio ??= new AudioContext(); audio.resume(); } catch { /* ignore */ }
    setTimers((ts) => [...ts, { id: Date.now(), label: f.label, step, total: f.seconds, end: Date.now() + f.seconds * 1000 }]);
  };
  const togglePause = (id: number) =>
    setTimers((ts) =>
      ts.map((t) =>
        t.id !== id ? t : t.paused != null ? { ...t, end: Date.now() + t.paused, paused: undefined } : { ...t, paused: t.end - Date.now() },
      ),
    );
  const removeTimer = (id: number) => setTimers((ts) => ts.filter((t) => t.id !== id));

  const found = findTimers(dish.steps[step] ?? '');
  const now = Date.now();

  return createPortal(
    <div
      className="cook"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) < 60) return;
        setStep((s) => (dx < 0 ? Math.min(total - 1, s + 1) : Math.max(0, s - 1)));
      }}
    >
      <header className="cook-head">
        <button className="icon-round" onClick={onClose} aria-label="Вийти з режиму готування"><X size={18} /></button>
        <div className="cook-title">
          <b>{dish.name}</b>
          <span>
            Крок {step + 1} з {total}
            {wake === 'on' && ' · екран не гасне'}
          </span>
        </div>
        <button className={'icon-round' + (showIngs ? ' on' : '')} onClick={() => setShowIngs(!showIngs)} aria-label="Продукти">
          <ListChecks size={18} />
        </button>
      </header>

      <div className="cook-progress">
        {dish.steps.map((_, i) => (
          <button key={i} className={i < step ? 'done' : i === step ? 'on' : ''} onClick={() => setStep(i)} aria-label={`Крок ${i + 1}`} />
        ))}
      </div>

      {(canSpeak || canListen) && (
        <div className="cook-voice">
          {canSpeak && (
            <button className={'cook-voice-btn' + (readAloud ? ' on' : '')} onClick={toggleRead} title={ukVoice() ? '' : 'Українського голосу на пристрої немає — читатиме голос за замовчуванням'}>
              {readAloud ? <Volume2 size={16} /> : <VolumeX size={16} />} {readAloud ? 'Читаю вголос' : 'Читати вголос'}
            </button>
          )}
          {canListen && (
            <button className={'cook-voice-btn' + (listening ? ' on listening' : '')} onClick={() => setListening(!listening)}>
              {listening ? <Mic size={16} /> : <MicOff size={16} />} {listening ? 'Слухаю команди' : 'Голосові команди'}
              {listening && <i className="cook-mic-dot" />}
            </button>
          )}
          {listening && !toast && <span className="cook-voice-hint">«далі», «назад», «повтори», «таймер», «продукти», «стоп»</span>}
          {toast && <span className={'cook-voice-toast' + (toast.ok ? '' : ' warn')}>{toast.text}</span>}
        </div>
      )}

      <main className="cook-main">
        <div className="cook-num">{step + 1}</div>
        <p className="cook-text" key={step}>{dish.steps[step]}</p>
        {found.length > 0 && (
          <div className="cook-timers-found">
            {found.map((f) => (
              <button key={f.seconds} className="btn" onClick={() => startTimer(f)}>
                <Timer size={17} /> Таймер {f.label}
              </button>
            ))}
          </div>
        )}
      </main>

      {timers.length > 0 && (
        <div className="cook-timers">
          {timers.map((t) => {
            const left = t.paused != null ? t.paused / 1000 : (t.end - now) / 1000;
            return (
              <div key={t.id} className={'cook-timer' + (t.done ? ' done' : '')}>
                {t.done ? <BellRing size={16} /> : <Timer size={16} />}
                <span className="cook-timer-left">{t.done ? 'Готово!' : fmtLeft(left)}</span>
                <span className="cook-timer-label">крок {t.step + 1} · {t.label}</span>
                {!t.done && (
                  <button onClick={() => togglePause(t.id)} aria-label={t.paused != null ? 'Продовжити' : 'Пауза'}>
                    {t.paused != null ? <Play size={14} /> : <Pause size={14} />}
                  </button>
                )}
                <button onClick={() => removeTimer(t.id)} aria-label="Прибрати таймер"><X size={14} /></button>
                {!t.done && <i style={{ width: `${100 - (left / t.total) * 100}%` }} />}
              </div>
            );
          })}
        </div>
      )}

      <footer className="cook-foot">
        <button className="btn cook-nav" disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ChevronLeft size={20} /> Назад
        </button>
        {last ? (
          <button className="btn primary cook-nav" onClick={() => { onCooked(); onClose(); }}>
            <Check size={20} /> Готово, смачного!
          </button>
        ) : (
          <button className="btn primary cook-nav" onClick={() => setStep(step + 1)}>
            Далі <ChevronRight size={20} />
          </button>
        )}
      </footer>

      {showIngs && (
        <aside className="cook-ings">
          <div className="cook-ings-head">
            <b>Продукти · {servings} {servings === 1 ? 'порція' : 'порції'}</b>
            <button className="icon-round" onClick={() => setShowIngs(false)} aria-label="Закрити"><X size={16} /></button>
          </div>
          <ul>
            {dish.ingredients.map((ing, i) => (
              <li key={i}>
                <span>{ing.name}</span>
                <span>{ing.qty != null ? fmtQty(ing.qty * factor) : ''} {ing.unit ?? ''}</span>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>,
    document.body,
  );
}
