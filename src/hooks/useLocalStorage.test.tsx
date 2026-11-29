import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage';

interface SavedValue {
  count: number;
  label: string;
}

const STORAGE_KEY = 'use-local-storage-test';
const INITIAL_VALUE: SavedValue = { count: 0, label: 'Default' };

function isSavedValue(value: unknown): value is SavedValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'count' in value &&
    typeof value.count === 'number' &&
    Number.isFinite(value.count) &&
    'label' in value &&
    typeof value.label === 'string'
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('useLocalStorage', () => {
  it('restores a valid JSON value using the caller-supplied validator', () => {
    const saved = { count: 4, label: 'Saved' };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));

    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(result.current[0]).toEqual(saved);
  });

  it('falls back when the stored JSON is malformed', () => {
    window.localStorage.setItem(STORAGE_KEY, '{broken');

    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(result.current[0]).toEqual(INITIAL_VALUE);
  });

  it('falls back when valid JSON has an invalid runtime shape', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ count: 'four', label: 'Invalid' }),
    );

    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(result.current[0]).toEqual(INITIAL_VALUE);
  });

  it('serializes the initial value and subsequent state updates', () => {
    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual(INITIAL_VALUE);

    act(() => {
      result.current[1]((current) => ({ count: current.count + 2, label: 'Updated' }));
    });

    expect(result.current[0]).toEqual({ count: 2, label: 'Updated' });
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({
      count: 2,
      label: 'Updated',
    });
  });

  it('falls back without crashing when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage access denied', 'SecurityError');
    });

    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(result.current[0]).toEqual(INITIAL_VALUE);
  });

  it('keeps state usable when writing storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    });
    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    act(() => {
      result.current[1]({ count: 3, label: 'In memory' });
    });

    expect(result.current[0]).toEqual({ count: 3, label: 'In memory' });
  });

  it('falls back without crashing when the localStorage getter is unavailable', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage is unavailable', 'SecurityError');
    });

    const { result } = renderHook(() =>
      useLocalStorage(STORAGE_KEY, INITIAL_VALUE, isSavedValue),
    );

    expect(result.current[0]).toEqual(INITIAL_VALUE);
  });

  it('ignores values that cannot be serialized instead of crashing', () => {
    type FlexibleValue = { self?: unknown };
    const acceptsObject = (value: unknown): value is FlexibleValue =>
      typeof value === 'object' && value !== null;
    const { result } = renderHook(() =>
      useLocalStorage<FlexibleValue>(STORAGE_KEY, {}, acceptsObject),
    );
    const cyclic: FlexibleValue = {};
    cyclic.self = cyclic;

    act(() => {
      result.current[1](cyclic);
    });

    expect(result.current[0]).toBe(cyclic);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('{}');
  });
});
