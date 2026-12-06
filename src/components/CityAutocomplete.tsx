import { useEffect, useRef, useState } from 'react';
import type { City } from '@/types/city';

type CityAutocompleteProps = {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  city: City | null;
  onChange: (value: string, city: City | null) => void;
};

export default function CityAutocomplete({
  id,
  label,
  placeholder,
  value,
  city,
  onChange,
}: CityAutocompleteProps) {
  const [focused, setFocused] = useState(false);
  const [cities, setCities] = useState<City[]>([]);
  const [status, setStatus] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const cancelSearch = useRef<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const touchInteraction = useRef(false);
  const open = focused && cities.length > 0;
  const hint = focused && !city && value.trim().length < 3 ? 'Type at least 3 characters.' : '';
  const statusMessage = city ? 'City selected.' : status || hint;
  const showStatus = !city && !open && Boolean(statusMessage);

  useEffect(() => {
    const query = value.trim();
    if (!focused || city || query.length < 3) return;

    const controller = new AbortController();
    const { signal } = controller;
    let canRetry = false;
    let retried = false;
    const search = async () => {
      if (signal.aborted) return;
      setStatus('Searching cities…');

      let response: Response;
      try {
        response = await fetch('/api/cities?text=' + encodeURIComponent(query), {
          signal,
          cache: 'no-store',
        });
      } catch {
        if (signal.aborted) return;
        canRetry = !retried;
        setCities([]);
        setStatus(
          navigator.onLine === false
            ? 'You seem to be offline. By Distance works offline.'
            : "Couldn't connect. Check your internet connection and try again.",
        );
        return;
      }

      const data: unknown = await response.json().catch(() => null);
      if (signal.aborted) return;
      const body = data && typeof data === 'object' ? data : null;
      if (!response.ok || !body || !('cities' in body) || !Array.isArray(body.cities)) {
        setCities([]);
        setStatus(
          !response.ok && body && 'error' in body && typeof body.error === 'string'
            ? body.error
            : 'City search is unavailable. Try again later.',
        );
        return;
      }

      setCities(body.cities);
      setActiveIndex(-1);
      setStatus(
        body.cities.length
          ? body.cities.length + ' cities found. Use arrow keys to choose.'
          : 'No cities found. Try another name.',
      );
    };

    const retry = () => {
      if (!canRetry || signal.aborted || document.activeElement !== inputRef.current) return;
      canRetry = false;
      retried = true;
      void search();
    };
    const timer = setTimeout(() => void search(), 350);
    const cancel = () => {
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener('online', retry);
      if (cancelSearch.current === cancel) cancelSearch.current = null;
    };
    cancelSearch.current = cancel;
    window.addEventListener('online', retry);
    return cancel;
  }, [value, city, focused]);

  function dismiss() {
    cancelSearch.current?.();
    setCities([]);
    setActiveIndex(-1);
    setStatus('');
  }

  function select(selected: City) {
    dismiss();
    onChange(selected.label, selected);
    if (touchInteraction.current) inputRef.current?.blur();
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-suggestions`}
          aria-activedescendant={
            open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined
          }
          aria-describedby={`${id}-status`}
          autoComplete="off"
          maxLength={120}
          placeholder={placeholder}
          value={value}
          onPointerDown={(event) => {
            touchInteraction.current = event.pointerType === 'touch' || event.pointerType === 'pen';
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            dismiss();
          }}
          onChange={(event) => {
            dismiss();
            onChange(event.target.value, null);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              dismiss();
            }
            if (!open) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const next =
                event.key === 'ArrowDown'
                  ? (activeIndex + 1) % cities.length
                  : activeIndex <= 0
                    ? cities.length - 1
                    : activeIndex - 1;
              setActiveIndex(next);
            }
            if (event.key === 'Enter' && activeIndex >= 0) {
              event.preventDefault();
              select(cities[activeIndex]);
            }
          }}
          className="w-full rounded-lg border border-slate-300 p-2 transition focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        />
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          aria-label={`${label} cities`}
          hidden={!open}
          className="absolute top-full left-0 z-10 mt-1 w-full overflow-hidden rounded-lg border border-slate-300 bg-white shadow-lg"
        >
          {cities.map((suggestion, index) => (
            <li
              key={suggestion.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onPointerDown={(event) => {
                touchInteraction.current =
                  event.pointerType === 'touch' || event.pointerType === 'pen';
              }}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => select(suggestion)}
              className={`cursor-pointer px-3 py-2 text-sm ${index === activeIndex ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              {suggestion.label}
            </li>
          ))}
        </ul>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        aria-atomic="true"
        className={showStatus ? 'mt-1 text-xs text-slate-600' : 'sr-only'}
      >
        {statusMessage}
      </p>
    </div>
  );
}
