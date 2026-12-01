import { useState } from 'react';
import { Check, Cloud, CloudOff, ExternalLink, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import type { SyncStatus } from '../sync';
import { Modal } from './Modal';

interface LineProps {
  status: SyncStatus;
  lastSync?: number;
  onSync: () => void;
  onOpen: () => void;
}

const LABEL: Record<SyncStatus, string> = {
  off: 'Синхронізація вимкнена',
  synced: 'Синхронізовано',
  syncing: 'Синхронізую…',
  error: 'Немає зв’язку з GitHub',
  auth: 'Токен більше не діє',
};

function ago(t?: number) {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'щойно';
  if (s < 3600) return `${Math.round(s / 60)} хв тому`;
  return new Date(t).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Рядок у меню «⋯»: стан синхронізації. Натиск — налаштування. */
export function SyncStatusLine({ status, lastSync, onSync, onOpen }: LineProps) {
  return (
    <div className={'sync-line sync-' + status}>
      <button className="sync-main" onClick={onOpen}>
        <span className="sync-icon">{status === 'off' || status === 'error' || status === 'auth' ? <CloudOff size={16} /> : <Cloud size={16} />}</span>
        <span className="sync-text">
          <b>{LABEL[status]}</b>
          <small>{status === 'off' ? 'Підключити телефон і комп’ютер' : lastSync ? `Через GitHub · ${ago(lastSync)}` : 'Через GitHub'}</small>
        </span>
      </button>
      {status !== 'off' && (
        <button className="sync-now" onClick={onSync} aria-label="Синхронізувати зараз" title="Синхронізувати зараз">
          <RefreshCw size={15} className={status === 'syncing' ? 'spin' : ''} />
        </button>
      )}
    </div>
  );
}

interface DialogProps {
  connected: boolean;
  login?: string;
  status: SyncStatus;
  onConnect: (token: string) => Promise<void>;
  onDisconnect: () => void;
  onClose: () => void;
}

const TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=' + encodeURIComponent('Кухонна книга');

/** Налаштування синхронізації: підключення через токен GitHub (право лише на Gist). */
export function SyncDialog({ connected, login, status, onConnect, onDisconnect, onClose }: DialogProps) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      await onConnect(token);
      setToken('');
    } catch (e) {
      setError((e as Error).message || 'Не вдалося підключитися');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} size="sm">
      <h2 className="modal-title">Синхронізація</h2>
      <p className="muted picker-sub">Страви, оцінки, нотатки, фото й меню — однакові на телефоні й комп'ютері.</p>

      {connected && status !== 'auth' ? (
        <div className="sync-connected">
          <span className="sync-ok"><Check size={18} /></span>
          <div>
            <b>Підключено{login ? ` до @${login}` : ''}</b>
            <p className="muted small">Дані лежать у вашому приватному Gist «Кухонна книга». Щоб додати ще пристрій — відкрийте там цей сайт і введіть той самий токен.</p>
          </div>
          <button className="btn quiet danger" onClick={() => confirm('Відключити синхронізацію на цьому пристрої? Дані лишаться і тут, і в GitHub.') && onDisconnect()}>
            Відключити
          </button>
        </div>
      ) : (
        <>
          <ol className="sync-steps">
            <li>
              Відкрийте сторінку створення токена GitHub (право «gist» вже вибране):{' '}
              <a href={TOKEN_URL} target="_blank" rel="noreferrer">створити токен <ExternalLink size={13} /></a>
            </li>
            <li>Термін дії — оберіть «No expiration» (або довгий), натисніть «Generate token» унизу.</li>
            <li>Скопіюйте токен (починається з <code>ghp_</code>) і вставте нижче. На інших пристроях — той самий токен.</li>
          </ol>
          {status === 'auth' && <p className="sync-err">Попередній токен більше не працює — створіть новий.</p>}
          <label className="field">
            <span><KeyRound size={14} /> Токен GitHub</span>
            <input
              type="password"
              autoComplete="off"
              placeholder="ghp_…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && token.trim() && connect()}
            />
          </label>
          {error && <p className="sync-err">{error}</p>}
          <button className="btn primary full" disabled={busy || !token.trim()} onClick={connect}>
            {busy ? <><Loader2 size={16} className="spin" /> Підключаю…</> : 'Підключити'}
          </button>
          <p className="muted small sync-note">
            Токен зберігається лише в цьому браузері й дає доступ тільки до ваших Gist — не до репозиторіїв чи інших даних.
          </p>
        </>
      )}
    </Modal>
  );
}
