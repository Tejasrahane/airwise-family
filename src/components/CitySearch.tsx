import { useEffect, useId, useRef, useState } from 'react';
import { searchCities } from '../lib/airQuality';
import type { City } from '../types';

interface CitySearchProps {
  value: string;
  onQueryChange: (value: string) => void;
  onSelect: (city: City) => void;
  selectedCity?: City;
}

type SearchState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export function CitySearch({
  value,
  onQueryChange,
  onSelect,
  selectedCity,
}: CitySearchProps) {
  const inputId = useId();
  const listId = useId();
  const hintId = useId();
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const openRequestedRef = useRef(true);
  const [suggestions, setSuggestions] = useState<City[]>([]);
  const [searchState, setSearchState] = useState<SearchState>('idle');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    requestRef.current?.abort();
    openRequestedRef.current = true;
    const query = value.trim();
    setSuggestions([]);
    setActiveIndex(-1);

    if (
      query.length < 2 ||
      (selectedCity && query.toLocaleLowerCase() === selectedCity.name.toLocaleLowerCase())
    ) {
      setSearchState('idle');
      setIsOpen(false);
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    setSearchState('loading');
    setIsOpen(true);

    const timeoutId = window.setTimeout(() => {
      void searchCities(query, controller.signal).then(
        (cities) => {
          if (controller.signal.aborted) return;
          setSuggestions(cities);
          setSearchState(cities.length > 0 ? 'ready' : 'empty');
          setIsOpen(openRequestedRef.current);
        },
        () => {
          if (controller.signal.aborted) return;
          setSearchState('error');
          setIsOpen(openRequestedRef.current);
        },
      );
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [selectedCity, value]);

  function selectCity(city: City) {
    requestRef.current?.abort();
    setIsOpen(false);
    setSuggestions([]);
    setSearchState('idle');
    setActiveIndex(-1);
    onQueryChange(city.name);
    onSelect(city);
    inputRef.current?.focus();
  }

  function clearSearch() {
    requestRef.current?.abort();
    setIsOpen(false);
    setSuggestions([]);
    setSearchState('idle');
    setActiveIndex(-1);
    onQueryChange('');
    inputRef.current?.focus();
  }

  const statusMessage = searchState === 'ready'
    ? `${suggestions.length} ${suggestions.length === 1 ? 'city' : 'cities'} found.`
    : searchState === 'loading'
      ? 'Searching cities…'
      : searchState === 'empty'
        ? 'No cities found, or search is unavailable. Check your connection or try another spelling.'
        : searchState === 'error'
          ? 'City search is unavailable. Check your connection and try again.'
          : '';
  const activeOptionId = isOpen && searchState === 'ready' && suggestions[activeIndex]
    ? `${listId}-${activeIndex}`
    : undefined;

  return (
    <div
      className="city-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          openRequestedRef.current = false;
          setIsOpen(false);
          setActiveIndex(-1);
        }
      }}
    >
      <label className="field-label" htmlFor={inputId}>Find your city</label>
      <div className="city-search__field">
        <svg className="city-search__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          id={inputId}
          className="city-search__input"
          type="text"
          role="combobox"
          value={value}
          placeholder="Try Delhi or Mumbai"
          autoComplete="off"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          aria-describedby={`${hintId} ${statusId}`}
          onChange={(event) => onQueryChange(event.target.value)}
          onFocus={() => {
            openRequestedRef.current = true;
            if (searchState === 'ready' && suggestions.length > 0) setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              openRequestedRef.current = false;
              setIsOpen(false);
              setActiveIndex(-1);
              return;
            }

            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length > 0) {
              event.preventDefault();
              openRequestedRef.current = true;
              setIsOpen(true);
              setActiveIndex((current) => {
                if (event.key === 'ArrowDown') {
                  return current >= suggestions.length - 1 ? 0 : current + 1;
                }
                return current <= 0 ? suggestions.length - 1 : current - 1;
              });
              return;
            }

            if (event.key === 'Enter' && isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
              event.preventDefault();
              selectCity(suggestions[activeIndex]);
            }
          }}
        />
        {value ? (
          <button
            className="city-search__clear"
            type="button"
            aria-label="Clear city search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearSearch}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        ) : null}
      </div>
      <p className="field-hint" id={hintId}>Search for a city to load its current air quality and update your plan.</p>

      <div
        className="city-search__suggestions"
        id={listId}
        role="listbox"
        aria-label="City suggestions"
        hidden={!isOpen}
      >
        {searchState === 'ready' ? (
          <div className="suggestion-list">
            {suggestions.map((city, index) => (
              <div
                key={city.id}
                id={`${listId}-${index}`}
                className="suggestion-button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectCity(city)}
              >
                <span>
                  <strong>{city.name}</strong>
                  <small>{[city.admin1, city.country].filter(Boolean).join(', ')}</small>
                </span>
                <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                  <path d="M4 10h12m-5-5 5 5-5 5" />
                </svg>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <p
        className={`${isOpen && searchState !== 'ready' ? 'city-search__suggestions search-message' : 'sr-only'}${searchState === 'error' ? ' search-message--error' : ''}`}
        id={statusId}
        role={statusMessage ? 'status' : undefined}
        aria-live="polite"
      >
        {statusMessage}
      </p>
    </div>
  );
}
