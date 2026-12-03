import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBackClose } from '../backstack';

interface Props {
  onClose: () => void;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** без внутрішніх відступів — для модалок з фото на всю ширину */
  bare?: boolean;
}

/** Відкриті модалки (зверху — остання): Escape закриває лише верхню. */
const stack: symbol[] = [];

export function Modal({ onClose, children, size = 'md', bare }: Props) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackClose(true, onClose);

  useEffect(() => {
    const me = Symbol();
    stack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === me) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      if (!stack.length) document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}${bare ? ' bare' : ''}`} role="dialog" aria-modal="true">
        <button className="modal-close" onClick={onClose} aria-label="Закрити">
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
