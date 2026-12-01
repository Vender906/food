import { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { ACCENTS, type Accent, type Theme } from '../theme';

/** Перемикач теми: сонце плавно перетворюється на місяць. */
export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: (e: React.MouseEvent) => void }) {
  const dark = theme === 'dark';
  return (
    <button
      className={'theme-toggle' + (dark ? ' dark' : '')}
      onClick={onToggle}
      aria-label={dark ? 'Світла тема' : 'Темна тема'}
      title={dark ? 'Світла тема' : 'Темна тема'}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
        <mask id="moon-mask">
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <circle className="moon-cut" cx="24" cy="2" r="8" fill="black" />
        </mask>
        <circle className="sun-core" cx="12" cy="12" r="5" mask="url(#moon-mask)" fill="currentColor" />
        <g className="sun-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="12" y1="1.5" x2="12" y2="3.5" />
          <line x1="12" y1="20.5" x2="12" y2="22.5" />
          <line x1="1.5" y1="12" x2="3.5" y2="12" />
          <line x1="20.5" y1="12" x2="22.5" y2="12" />
          <line x1="4.6" y1="4.6" x2="6" y2="6" />
          <line x1="18" y1="18" x2="19.4" y2="19.4" />
          <line x1="4.6" y1="19.4" x2="6" y2="18" />
          <line x1="18" y1="6" x2="19.4" y2="4.6" />
        </g>
      </svg>
    </button>
  );
}

export function AccentPicker({ accent, onChange }: { accent: Accent; onChange: (a: Accent) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="menu-wrap">
      <button className="icon-round" onClick={() => setOpen(!open)} aria-label="Колір" title="Колір акценту">
        <Palette size={18} />
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu accent-menu">
            <div className="menu-label">Колір акценту</div>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  className={'swatch' + (a.id === accent ? ' on' : '')}
                  style={{ background: a.swatch }}
                  onClick={() => onChange(a.id)}
                  title={a.label}
                  aria-label={a.label}
                >
                  {a.id === accent && <Check size={16} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
