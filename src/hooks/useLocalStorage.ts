import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

type RuntimeValidator<T> = (value: unknown) => value is T;

function readStoredValue<T>(
  key: string,
  fallback: T,
  validate: RuntimeValidator<T>,
): T {
  if (typeof window === 'undefined') return fallback;

  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) return fallback;

    const parsed: unknown = JSON.parse(stored);
    return validate(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  validate: RuntimeValidator<T>,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() =>
    readStoredValue(key, initialValue, validate),
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const serialized = JSON.stringify(value);
      if (serialized !== undefined) {
        window.localStorage.setItem(key, serialized);
      }
    } catch {
      // Keep the in-memory state usable when storage or serialization is unavailable.
    }
  }, [key, value]);

  return [value, setValue];
}
