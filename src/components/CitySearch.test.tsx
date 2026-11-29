import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as cityService from '../lib/airQuality';
import type { City } from '../types';
import { CitySearch } from './CitySearch';

const DELHI: City = {
  id: 'in-delhi',
  name: 'Delhi',
  admin1: 'Delhi',
  country: 'India',
  latitude: 28.6139,
  longitude: 77.209,
};

const MUMBAI: City = {
  id: 'in-mumbai',
  name: 'Mumbai',
  admin1: 'Maharashtra',
  country: 'India',
  latitude: 19.076,
  longitude: 72.8777,
};

async function finishSearch(input: HTMLElement, query: string) {
  fireEvent.change(input, { target: { value: query } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
  });
}

function SearchHarness({ onSelect }: { onSelect: (city: typeof DELHI) => void }) {
  const [query, setQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<City>();
  return (
    <CitySearch
      value={query}
      onQueryChange={setQuery}
      onSelect={(city) => {
        setSelectedCity(city);
        onSelect(city);
      }}
      selectedCity={selectedCity}
    />
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CitySearch', () => {
  it('exposes a collapsed combobox with a persistent hidden listbox', () => {
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    expect(input).toHaveAttribute('aria-expanded', 'false');
    const listbox = screen.getByRole('listbox', { hidden: true });
    expect(listbox).toHaveAttribute('id', input.getAttribute('aria-controls'));
    expect(listbox).toHaveAttribute('aria-label', 'City suggestions');
    expect(listbox).not.toBeVisible();
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('keeps the empty search status in the input description', () => {
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });
    const hint = screen.getByText(/Search for a city to load its current air quality/i);
    const describedBy = (input.getAttribute('aria-describedby') ?? '').split(/\s+/);
    const statusId = describedBy.find((id) => id !== hint.id);
    const status = statusId ? document.getElementById(statusId) : null;

    expect(describedBy).toContain(hint.id);
    expect(status).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
    expect(new Set(describedBy).size).toBe(describedBy.length);
  });

  it('describes loading current air rather than previewing sample data', () => {
    render(<SearchHarness onSelect={vi.fn()} />);

    const hint = screen.getByText(/Search for a city to load its current air quality/i);
    const input = screen.getByRole('combobox', { name: 'Find your city' });
    expect(hint).toHaveTextContent(/update your plan/i);
    expect(hint).not.toHaveTextContent(/preview/i);
    expect(input.getAttribute('aria-describedby')?.split(/\s+/)).toContain(hint.id);
  });

  it('selects the first uniquely identified option with ArrowDown and Enter', async () => {
    vi.useFakeTimers();
    vi.spyOn(cityService, 'searchCities').mockResolvedValue([DELHI, MUMBAI]);
    const onSelect = vi.fn();
    render(<SearchHarness onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    await finishSearch(input, 'Mu');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(new Set(options.map((option) => option.id)).size).toBe(2);
    expect(options.every((option) => option.getAttribute('aria-selected') === 'false')).toBe(true);
    expect(input).not.toHaveAttribute('aria-activedescendant');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveAttribute('aria-selected', 'false');
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
    expect(document.getElementById(input.getAttribute('aria-activedescendant')!)).toBe(options[0]);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(DELHI);
    expect(input).toHaveValue('Delhi');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('wraps to the last option with ArrowUp and selects it with Enter', async () => {
    vi.useFakeTimers();
    vi.spyOn(cityService, 'searchCities').mockResolvedValue([DELHI, MUMBAI]);
    const onSelect = vi.fn();
    render(<SearchHarness onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    await finishSearch(input, 'Mu');
    const options = screen.getAllByRole('option');
    fireEvent.keyDown(input, { key: 'ArrowUp' });

    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]).toHaveAttribute('aria-selected', 'false');
    expect(input).toHaveAttribute('aria-activedescendant', options[1].id);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(MUMBAI);
    expect(input).toHaveValue('Mumbai');
  });

  it('debounces a real curated search and emits the exact selected city', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    render(<SearchHarness onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    fireEvent.change(input, { target: { value: 'Delhi' } });
    expect(screen.queryByRole('option', { name: /Delhi.*India/i })).not.toBeInTheDocument();
    expect(screen.getByText('Searching cities…')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(screen.queryByRole('option', { name: /Delhi.*India/i })).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    fireEvent.click(screen.getByRole('option', { name: /Delhi.*India/i }));

    expect(onSelect).toHaveBeenCalledWith(DELHI);
    expect(input).toHaveValue('Delhi');
  });

  it('closes suggestions with Escape and clears the controlled query', async () => {
    vi.useFakeTimers();
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    fireEvent.change(input, { target: { value: 'Delhi' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByRole('option', { name: /Delhi.*India/i })).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.queryByRole('option', { name: /Delhi.*India/i })).not.toBeInTheDocument();
    expect(screen.getByRole('listbox', { hidden: true })).not.toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Clear city search' }));
    expect(input).toHaveValue('');
  });

  it('keeps suggestions dismissed when a delayed search resolves after Escape', async () => {
    vi.useFakeTimers();
    let resolveSearch!: (cities: City[]) => void;
    vi.spyOn(cityService, 'searchCities').mockImplementation(() => new Promise((resolve) => {
      resolveSearch = resolve;
    }));
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    fireEvent.change(input, { target: { value: 'Mu' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      resolveSearch([MUMBAI]);
    });

    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('option', { name: /Mumbai.*India/i })).not.toBeInTheDocument();
    expect(screen.getByRole('listbox', { hidden: true })).not.toBeVisible();
  });

  it('keeps suggestions dismissed when a delayed search resolves after blur', async () => {
    vi.useFakeTimers();
    let resolveSearch!: (cities: City[]) => void;
    vi.spyOn(cityService, 'searchCities').mockImplementation(() => new Promise((resolve) => {
      resolveSearch = resolve;
    }));
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    fireEvent.change(input, { target: { value: 'Mu' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.blur(input, { relatedTarget: document.body });
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      resolveSearch([MUMBAI]);
    });

    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('option', { name: /Mumbai.*India/i })).not.toBeInTheDocument();
    expect(screen.getByRole('listbox', { hidden: true })).not.toBeVisible();
  });

  it('aborts the previous request when the query changes', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    vi.spyOn(cityService, 'searchCities').mockImplementation((_query, signal) => {
      if (signal) signals.push(signal);
      return signals.length === 1
        ? new Promise(() => {})
        : Promise.resolve([DELHI]);
    });
    render(<SearchHarness onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Find your city' });

    fireEvent.change(input, { target: { value: 'Delhi' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.change(input, { target: { value: 'Mumbai' } });

    expect(signals[0].aborted).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByRole('option', { name: /Delhi.*India/i })).toBeInTheDocument();
  });

  it('shows an actionable empty state when no city matches', async () => {
    vi.useFakeTimers();
    vi.spyOn(cityService, 'searchCities').mockResolvedValueOnce([]);
    render(<CitySearch value="Atlantis" onQueryChange={vi.fn()} onSelect={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByText(
      'No cities found, or search is unavailable. Check your connection or try another spelling.',
    )).toBeInTheDocument();
  });

  it('shows a recoverable error state when the search service rejects', async () => {
    vi.useFakeTimers();
    vi.spyOn(cityService, 'searchCities').mockRejectedValueOnce(new Error('Offline'));
    render(<CitySearch value="Delhi" onQueryChange={vi.fn()} onSelect={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByText('City search is unavailable. Check your connection and try again.')).toBeInTheDocument();
  });
});
