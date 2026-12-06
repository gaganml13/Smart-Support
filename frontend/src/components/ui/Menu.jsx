import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';

/**
 * Filter pill with a dropdown list, as in the inbox filter bar ("Category: All ▾").
 * Arrow keys move, Enter/Space picks, Escape closes.
 * @param {{label?: string, value: string, options: {value: string, label: string}[], onChange: (v: string) => void, icon?: string, align?: 'left'|'right'}} props
 */
export default function Menu({ label, value, options, onChange, icon, align = 'left', buttonClassName = '' }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef(null);
  const listRef = useRef(null);
  const id = useId();
  const current = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    listRef.current?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (opt) => {
    onChange(opt.value);
    setOpen(false);
    root.current?.querySelector('button')?.focus();
  };

  const onListKey = (e) => {
    if (e.key === 'ArrowDown') setActive((i) => Math.min(options.length - 1, i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(options.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') pick(options[active]);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') root.current?.querySelector('button')?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={root} className="relative" data-menu-open={open || undefined}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), openMenu())}
        className={`flex h-8 items-center gap-1.5 rounded-lg bg-surface-container-low px-2.5 font-label-sm text-label-sm text-on-surface-variant transition-colors hover:bg-surface-container ${buttonClassName}`}
      >
        {icon && <Icon name={icon} size={16} className="text-secondary" />}
        {label && <span className="text-secondary">{label}:</span>}
        <span className="font-medium text-on-surface">{current?.label}</span>
        <Icon name="expand_more" size={16} className={`text-secondary transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={id}
          role="listbox"
          tabIndex={-1}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onListKey}
          className={`absolute top-full z-40 mt-1 max-h-72 min-w-[11rem] overflow-auto rounded-lg border border-line bg-surface-container-lowest p-1 shadow-overlay focus:outline-none dark:bg-surface-container ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt, i) => {
            const selected = opt.value === current?.value;
            return (
              <li
                key={opt.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(opt)}
                className={`flex cursor-pointer items-center justify-between gap-space-md rounded-md px-2.5 py-1.5 font-label-sm text-label-sm ${
                  i === active ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant'
                }`}
              >
                {opt.label}
                {selected && <Icon name="check" size={16} className="text-primary" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
