import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { useDrawerStore } from './useDrawerStore';

export const AUTOSAVE_DELAY_MS = 500;

/**
 * Local edit buffer for a text field. Saves 500ms after the last keystroke
 * or immediately on blur, and flushes pending edits on unmount, so closing
 * the drawer never loses typing. Remount (via `key`) when the item changes.
 */
export default function useAutosave(initial: string, save: (value: string) => void) {
  const [value, setValue] = useState(initial);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const saveRef = useRef(save);
  saveRef.current = save;
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (latest.current === saved.current) return;
    saved.current = latest.current;
    saveRef.current(latest.current);
    useDrawerStore.getState().markSaved();
  }, []);

  const onChange = useCallback((next: string) => {
    latest.current = next;
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }, [flush]);

  useEffect(() => flush, [flush]);

  return { value, onChange, onBlur: flush };
}
