import {
  useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { inputCls } from './ui';

export interface ComboOption {
  value: string;
  label: string;
  /** Extra text that is searched but not shown (e.g. a project name). */
  hint?: string;
  /** Options with the same group are listed together under a heading. */
  group?: string;
  /** Draw a divider line above this option (skipped when it is first in the list). */
  separated?: boolean;
}

interface Props {
  /** Accessible name. */
  label: string;
  options: ComboOption[];
  onSelect: (value: string) => void;
  placeholder?: string;
  /**
   * Select mode: the current value, shown in the box. Leave undefined for an
   * "add" picker that clears itself after each pick.
   */
  value?: string;
  emptyText?: string;
  className?: string;
}

/**
 * Typeahead replacement for long <select>s. Click or focus to see everything,
 * type to filter (every word must match), arrows + Enter or a click to pick,
 * Esc closes the list without closing a surrounding dialog.
 */
export default function Combobox({
  label, options, onSelect, placeholder, value, emptyText = 'No matches', className = '',
}: Props) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = value === undefined ? undefined : options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const hay = `${o.label} ${o.hint ?? ''} ${o.group ?? ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [options, query]);

  const optionId = (i: number) => `${id}-opt-${i}`;

  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  const close = () => { setOpen(false); setQuery(''); };
  const pick = (o: ComboOption) => { onSelect(o.value); close(); };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(0); } else setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && filtered[active]) {
        e.preventDefault(); // do not submit a surrounding form
        pick(filtered[active]);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // close the list, not the dialog around it
      close();
    }
  };

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!rootRef.current?.contains(e.relatedTarget as Node | null)) close();
  };

  let lastGroup: string | undefined;

  return (
    <div ref={rootRef} className={`relative ${className}`} onBlur={onBlur}>
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[active] ? optionId(active) : undefined}
        autoComplete="off"
        className={`${inputCls} ${value === undefined ? '' : 'pr-8'}`}
        placeholder={placeholder}
        value={open ? query : (selected?.label ?? '')}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {value !== undefined && <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />}
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute z-50 mt-1 max-h-60 w-full min-w-[12rem] overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          {filtered.length === 0 && <li role="presentation" className="px-3 py-2 text-slate-500">{emptyText}</li>}
          {filtered.map((o, i) => {
            const heading = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            return (
              <li key={o.value} role="presentation">
                {o.separated && i > 0 && <div data-separator aria-hidden className="my-1 h-px bg-slate-200" />}
                {heading && <p className="px-3 pb-0.5 pt-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{heading}</p>}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={`cursor-pointer px-3 py-1.5 ${i === active ? 'bg-indigo-50' : ''} ${o.value === value ? 'font-semibold' : ''}`}
                >
                  {o.label}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
