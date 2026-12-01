import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { norm } from '../util';

interface Props {
  value: string[];
  onChange: (v: string[]) => void;
  options: string[];
  placeholder?: string;
  variant?: 'include' | 'exclude';
  /** показувати швидкі підказки, коли нічого не вибрано */
  quick?: string[];
}

export function ProductPicker({ value, onChange, options, placeholder, variant = 'include', quick = [] }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = norm(q);
  const suggestions = options.filter((o) => !value.includes(o) && o.includes(query)).slice(0, 8);
  const quickLeft = quick.filter((x) => !value.includes(x)).slice(0, 5);

  const add = (name: string) => {
    const k = norm(name);
    if (k && !value.includes(k)) onChange([...value, k]);
    setQ('');
  };

  return (
    <div className="picker">
      <div className={`tag-field ${variant}` + (open ? ' focused' : '')} onClick={() => inputRef.current?.focus()}>
        {value.map((v) => (
          <span key={v} className={`token ${variant}`}>
            {v}
            <button
              onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== v)); }}
              aria-label={`Прибрати ${v}`}
            >
              <X size={12} strokeWidth={2.6} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={q}
          placeholder={value.length ? '' : placeholder}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(suggestions[0] ?? q);
            } else if (e.key === 'Backspace' && !q && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
        />
        {open && suggestions.length > 0 && (
          <ul className="suggest">
            {suggestions.map((s) => (
              <li key={s} onMouseDown={(e) => { e.preventDefault(); add(s); }}>
                <Plus size={14} /> {s}
              </li>
            ))}
          </ul>
        )}
      </div>
      {value.length === 0 && quickLeft.length > 0 && (
        <div className="quick">
          {quickLeft.map((x) => (
            <button key={x} onClick={() => add(x)}>+ {x}</button>
          ))}
        </div>
      )}
    </div>
  );
}
