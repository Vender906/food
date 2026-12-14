import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CloudOff, Cloud, LogOut, Mail, RefreshCw, UserRound, X } from 'lucide-react';
import { ACCENTS, type Accent, type Theme } from '../theme';
import { authErrorText, type useCloud } from '../cloud';
import { useBackClose } from '../backstack';
import { ThemeToggle } from './Appearance';

type Cloud = ReturnType<typeof useCloud>;

export const AVATAR_EMOJI = ['🧑‍🍳', '👩‍🍳', '👨‍🍳', '🍕', '🥑', '🍷', '🧁', '🌶️', '🍜', '🥐', '🍓', '🫖'];

/** Аватар: емодзі з профілю, фото з Google або перша літера імені. */
export function Avatar({ cloud, size = 38 }: { cloud: Cloud; size?: number }) {
  const { user, profile } = cloud;
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, fontSize: size * 0.5 };
  if (!user) {
    return (
      <span className="avatar anon" style={style}>
        <UserRound size={size * 0.48} />
      </span>
    );
  }
  if (profile?.emoji) return <span className="avatar emoji" style={style}>{profile.emoji}</span>;
  if (user.photo && !broken) {
    return <img className="avatar" style={style} src={user.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  }
  const letter = (profile?.name || user.email || '?').trim().charAt(0).toUpperCase();
  return <span className="avatar letter" style={style}>{letter}</span>;
}

interface Props {
  cloud: Cloud;
  theme: Theme;
  onToggleTheme: (e: React.MouseEvent) => void;
  accent: Accent;
  onAccent: (a: Accent) => void;
  winter: boolean;
  onToggleWinter: () => void;
  stats: { favorites: number; cooked: number; tastings: number; own: number; shared: number; friends: number };
  /** показати всім усі власні страви, які ще приватні */
  onShareAll?: () => void;
  sharedError?: string | null;
  onClose: () => void;
}

const ago = (t?: number) => {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'щойно';
  if (s < 3600) return `${Math.round(s / 60)} хв тому`;
  return new Date(t).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
};

export function AccountPanel({ cloud, theme, onToggleTheme, accent, onAccent, winter, onToggleWinter, stats, onClose, onShareAll, sharedError }: Props) {
  useBackClose(true, onClose);
  const [closing, setClosing] = useState(false);
  const close = () => {
    setClosing(true);
    setTimeout(onClose, 200);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []);

  return createPortal(
    <div className={'drawer-wrap' + (closing ? ' closing' : '')}>
      <div className="drawer-backdrop" onClick={close} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Профіль">
        <button className="modal-close" onClick={close} aria-label="Закрити"><X size={18} /></button>
        {!cloud.enabled ? (
          <div className="acc-head">
            <Avatar cloud={cloud} size={64} />
            <div>
              <h2>Профіль</h2>
              <p className="muted">Акаунти ще не підключено — дані зберігаються в цьому браузері.</p>
            </div>
          </div>
        ) : cloud.user === undefined ? (
          <div className="acc-loading"><RefreshCw size={20} className="spin" /> Перевіряю вхід…</div>
        ) : cloud.user ? (
          <SignedIn cloud={cloud} stats={stats} onShareAll={onShareAll} sharedError={sharedError} />
        ) : (
          <SignIn cloud={cloud} />
        )}

        <section className="acc-section">
          <h3>Оформлення</h3>
          <div className="acc-row">
            <span>Тема</span>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
          <label className="acc-row clickable">
            <span>❄️ Зимова тема</span>
            <input type="checkbox" className="switch" checked={winter} onChange={() => onToggleWinter()} />
          </label>
          {winter ? (
            <p className="acc-hint">Поки ввімкнена зимова тема, у неї свій крижаний колір.</p>
          ) : (
          <div className="acc-row">
            <span>Колір</span>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  className={'swatch' + (a.id === accent ? ' on' : '')}
                  style={{ background: a.swatch }}
                  onClick={() => onAccent(a.id)}
                  title={a.label}
                  aria-label={a.label}
                >
                  {a.id === accent && <Check size={16} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
          )}
        </section>
      </aside>
    </div>,
    document.body,
  );
}

function SignedIn({ cloud, stats, onShareAll, sharedError }: { cloud: Cloud; stats: Props['stats']; onShareAll?: () => void; sharedError?: string | null }) {
  const { user, profile } = cloud;
  const [name, setName] = useState(profile?.name ?? '');
  const [saved, setSaved] = useState(false);
  const [pickEmoji, setPickEmoji] = useState(false);
  const timer = useRef<number>();
  const typing = useRef(false);

  // ім'я змінили на іншому пристрої — показуємо нове (якщо тут саме не друкують)
  useEffect(() => {
    if (!typing.current) setName(profile?.name ?? '');
  }, [profile?.name]);

  const saveName = (v: string) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      typing.current = false;
      const clean = v.trim().slice(0, 40);
      if (clean && clean !== profile?.name) {
        cloud.saveProfile({ name: clean });
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      }
    }, 600);
  };

  const statusLine =
    cloud.status === 'error' ? (
      <span className="acc-status err"><CloudOff size={15} /> {cloud.error ?? 'Помилка синхронізації'}</span>
    ) : cloud.status === 'offline' ? (
      <span className="acc-status"><CloudOff size={15} /> Без інтернету — зміни відправляться пізніше</span>
    ) : cloud.status === 'syncing' ? (
      <span className="acc-status"><RefreshCw size={15} className="spin" /> Синхронізую…</span>
    ) : (
      <span className="acc-status ok"><Cloud size={15} /> Синхронізовано {ago(cloud.lastSync)}</span>
    );

  return (
    <>
      <div className="acc-head">
        <button className="acc-avatar-btn" onClick={() => setPickEmoji(!pickEmoji)} title="Змінити аватар">
          <Avatar cloud={cloud} size={72} />
          <span className="acc-avatar-edit">✎</span>
        </button>
        <div className="acc-name">
          <label>
            <span>Ваше ім’я</span>
            <input
              value={name}
              maxLength={40}
              placeholder="Як до вас звертатися?"
              onChange={(e) => { typing.current = true; setName(e.target.value); saveName(e.target.value); }}
              onBlur={(e) => saveName(e.target.value)}
            />
          </label>
          <small className="muted">{saved ? '✓ Збережено на всіх пристроях' : user?.email}</small>
        </div>
      </div>

      {pickEmoji && (
        <div className="acc-emoji">
          {user?.photo && (
            <button className={!profile?.emoji ? 'on' : ''} onClick={() => { cloud.saveProfile({ emoji: null }); setPickEmoji(false); }}>
              <img src={user.photo} alt="" referrerPolicy="no-referrer" />
            </button>
          )}
          {AVATAR_EMOJI.map((e) => (
            <button key={e} className={profile?.emoji === e ? 'on' : ''} onClick={() => { cloud.saveProfile({ emoji: e }); setPickEmoji(false); }}>
              {e}
            </button>
          ))}
        </div>
      )}

      <div className="acc-sync">{statusLine}</div>

      <div className="acc-stats">
        <div><b>{stats.favorites}</b><span>улюблених</span></div>
        <div><b>{stats.cooked}</b><span>разів готували</span></div>
        <div><b>{stats.own}</b><span>своїх страв</span></div>
        <div><b>{stats.tastings}</b><span>дегустацій</span></div>
      </div>

      <div className="acc-share">
        {sharedError && <p className="acc-share-error">⚠️ {sharedError}</p>}
        <p>
          <b>Спільні рецепти.</b> Ви показуєте всім {stats.shared} з {stats.own} своїх страв
          {stats.friends > 0 && <>, а у вашій книзі {stats.friends} рецептів від інших людей</>}.
        </p>
        {onShareAll && stats.own > stats.shared && (
          <button className="btn small" onClick={() => confirm(`Показати всім ще ${stats.own - stats.shared} ваших страв?`) && onShareAll()}>
            Показати всім усі мої страви
          </button>
        )}
      </div>

      <button
        className="btn quiet danger acc-logout"
        onClick={() => confirm('Вийти з акаунта на цьому пристрої? Дані лишаться в акаунті.') && cloud.signOut()}
      >
        <LogOut size={16} /> Вийти
      </button>
    </>
  );
}

function SignIn({ cloud }: { cloud: Cloud }) {
  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  const attempt = async (fn: () => Promise<unknown>, okText?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (okText) setMsg({ text: okText, ok: true });
    } catch (e) {
      const text = authErrorText(e);
      if (text) setMsg({ text });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="acc-signin">
      <div className="acc-hero">
        <span className="acc-hero-icon"><UserRound size={28} /></span>
        <h2>Увійдіть у свій акаунт</h2>
        <p className="muted">Книга, меню на тиждень і дегустації будуть на всіх ваших пристроях. Увійти потрібно лише раз.</p>
      </div>

      <button className="btn google-btn" disabled={busy} onClick={() => attempt(cloud.signInGoogle)}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Увійти через Google
      </button>

      {mode === 'google' ? (
        <button className="acc-link" onClick={() => setMode('email')}><Mail size={15} /> Увійти поштою й паролем</button>
      ) : (
        <form className="acc-email" onSubmit={(e) => { e.preventDefault(); attempt(() => cloud.signInEmail(email.trim(), password)); }}>
          <div className="acc-or"><span>або поштою</span></div>
          <input type="email" autoComplete="email" placeholder="Пошта" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" autoComplete="current-password" placeholder="Пароль (від 6 символів)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="acc-email-actions">
            <button type="submit" className="btn primary" disabled={busy || !email || !password}>Увійти</button>
            <button type="button" className="btn" disabled={busy || !email || !password} onClick={() => attempt(() => cloud.signUpEmail(email.trim(), password))}>
              Створити акаунт
            </button>
          </div>
          <button
            type="button"
            className="acc-link"
            disabled={busy}
            onClick={() => (email ? attempt(() => cloud.resetPassword(email.trim()), 'Лист для зміни пароля надіслано на пошту') : setMsg({ text: 'Спершу введіть пошту' }))}
          >
            Забули пароль?
          </button>
        </form>
      )}
      {msg && <p className={'acc-msg' + (msg.ok ? ' ok' : '')}>{msg.text}</p>}
    </div>
  );
}
