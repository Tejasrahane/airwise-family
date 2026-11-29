import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { CURATED_CITIES, DEFAULT_CITY } from './data/cities';
import { getFallbackResult, loadAirQuality } from './lib/airQuality';
import { DEFAULT_HOUSEHOLD_PROFILE } from './lib/guidance';
import type { AirQualityResult, City } from './types';

vi.mock('./lib/airQuality', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/airQuality')>();
  return { ...actual, loadAirQuality: vi.fn() };
});

const CITY_STORAGE_KEY = 'airwise:selected-city';
const HOUSEHOLD_STORAGE_KEY = 'airwise:household-profile';
const COMPLETED_STORAGE_KEY = 'airwise:completed-actions';
const PLAN_SIGNATURE_STORAGE_KEY = 'airwise:plan-signature';
const MUMBAI = CURATED_CITIES.find((city) => city.id === 'in-mumbai')!;

const DELHI_LIVE_RESULT: AirQualityResult = {
  city: DEFAULT_CITY,
  readings: {
    pm2_5: 72,
    pm10: 128,
    nitrogen_dioxide: 46,
    ozone: 58,
    carbon_monoxide: 900,
    sulphur_dioxide: 22,
    ammonia: 240,
  },
  observedAt: '2026-11-29T12:30',
  timezone: 'Asia/Kolkata',
  source: 'open-meteo',
  mode: 'live',
};

const MUMBAI_LIVE_RESULT: AirQualityResult = {
  city: MUMBAI,
  readings: {
    pm2_5: 32,
    pm10: 72,
    nitrogen_dioxide: 34,
    ozone: 48,
    carbon_monoxide: 520,
    sulphur_dioxide: 16,
    ammonia: 60,
  },
  observedAt: '2026-11-29T12:30',
  timezone: 'Asia/Kolkata',
  source: 'open-meteo',
  mode: 'live',
};

const loadAirQualityMock = vi.mocked(loadAirQuality);

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function liveResultFor(city: City): AirQualityResult {
  return city.id === MUMBAI.id ? MUMBAI_LIVE_RESULT : { ...DELHI_LIVE_RESULT, city };
}

function readStored<T>(key: string): T {
  const stored = window.localStorage.getItem(key);
  expect(stored).not.toBeNull();
  return JSON.parse(stored!) as T;
}

async function renderAppWithLiveData() {
  render(<App />);
  await screen.findByText('Live air data');
}

async function waitForPlanSignature() {
  await waitFor(() => {
    expect(window.localStorage.getItem(PLAN_SIGNATURE_STORAGE_KEY)).not.toBeNull();
  });
}

async function establishPlanSignature(profile = DEFAULT_HOUSEHOLD_PROFILE) {
  window.localStorage.setItem(HOUSEHOLD_STORAGE_KEY, JSON.stringify(profile));
  const view = render(<App />);
  await screen.findByText('Live air data');
  await waitForPlanSignature();
  view.unmount();
}

beforeEach(() => {
  window.localStorage.clear();
  loadAirQualityMock.mockReset();
  loadAirQualityMock.mockImplementation((city) => Promise.resolve(liveResultFor(city)));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('AirWise live state and saved progress', () => {
  it('loads live Delhi data and derives the displayed AQI and guidance from it', async () => {
    const request = deferred<AirQualityResult>();
    loadAirQualityMock.mockReturnValueOnce(request.promise);
    render(<App />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Refreshing live air data…');
    expect(status).toHaveTextContent(/Fetching the latest available air-quality readings/i);
    expect(screen.queryByText('Live air data')).not.toBeInTheDocument();

    await act(async () => {
      request.resolve(DELHI_LIVE_RESULT);
      await request.promise;
    });

    expect(await screen.findByText('Live air data')).toBeInTheDocument();
    const airWindow = screen.getByRole('region', { name: /Delhi.*air window/i });
    expect(within(airWindow).getByText('140')).toBeInTheDocument();
    expect(within(airWindow).getByText('Moderate')).toBeInTheDocument();
    expect(within(airWindow).getByText('PM2.5')).toBeInTheDocument();
    expect(within(airWindow).getByText('Open-Meteo / CAMS')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Shorten strenuous outdoor activity/i }),
    ).toBeInTheDocument();
    expect(loadAirQualityMock).toHaveBeenCalledWith(DEFAULT_CITY, expect.any(AbortSignal));
  });

  it('refreshes live data every fifteen minutes', async () => {
    vi.useFakeTimers();
    render(<App />);
    await act(async () => {});
    expect(loadAirQualityMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(899_999);
    });
    expect(loadAirQualityMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(loadAirQualityMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Live air data')).toBeInTheDocument();
  });

  it('refreshes live data when the tab becomes visible, not while hidden', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<App />);
    await act(async () => {});
    expect(loadAirQualityMock).toHaveBeenCalledTimes(1);

    fireEvent(document, new Event('visibilitychange'));
    expect(loadAirQualityMock).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {});
    expect(loadAirQualityMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Live air data')).toBeInTheDocument();
  });

  it('labels sample fallback data and retries the live request', async () => {
    loadAirQualityMock
      .mockResolvedValueOnce(getFallbackResult(DEFAULT_CITY))
      .mockResolvedValueOnce(DELHI_LIVE_RESULT);
    render(<App />);

    const sampleTitle = await screen.findByText(
      'Representative sample — live data unavailable',
    );
    const status = screen.getByRole('status');
    expect(status).toContainElement(sampleTitle);
    expect(status).toHaveTextContent(/representative sample values/i);
    expect(status).toHaveTextContent(/not measurements for the selected city/i);

    fireEvent.click(screen.getByRole('button', { name: 'Retry live data' }));
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing live air data…');
    expect(await screen.findByText('Live air data')).toBeInTheDocument();
    expect(loadAirQualityMock).toHaveBeenCalledTimes(2);
    expect(loadAirQualityMock.mock.calls[0][1]?.aborted).toBe(true);
  });

  it('shows a clear error and labeled sample fallback after an unexpected rejection', async () => {
    loadAirQualityMock.mockRejectedValueOnce(new Error('Unexpected service failure'));
    render(<App />);

    const error = await screen.findByText(
      /Live air data could not be loaded\. Please try again\./,
    );
    const status = screen.getByRole('status');
    expect(status).toContainElement(error);
    expect(status).toHaveTextContent('Representative sample — live data unavailable');
    expect(status).toHaveTextContent(/representative sample values/i);
    expect(screen.getByRole('region', { name: /Delhi.*air window/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry live data' })).toBeInTheDocument();
  });

  it('clears loading and offers retry when the current request rejects with AbortError', async () => {
    loadAirQualityMock.mockRejectedValueOnce(new DOMException('Request aborted', 'AbortError'));
    render(<App />);

    expect(loadAirQualityMock.mock.calls[0][1]?.aborted).toBe(false);
    const error = await screen.findByText(
      /Live air data could not be loaded\. Please try again\./,
    );
    const status = screen.getByRole('status');
    expect(status).toContainElement(error);
    expect(status).toHaveTextContent('Representative sample — live data unavailable');
    expect(status).not.toHaveTextContent('Refreshing live air data…');
    expect(screen.getByRole('button', { name: 'Retry live data' })).toBeInTheDocument();
  });

  it('selects a city, updates its query, persists it, and loads its current air', async () => {
    vi.useFakeTimers();
    const view = render(<App />);
    await act(async () => {});
    expect(screen.getByText('Live air data')).toBeInTheDocument();

    const input = screen.getByRole('combobox', { name: 'Find your city' });
    fireEvent.change(input, { target: { value: 'Mumbai' } });
    expect(screen.getByText('Searching cities…')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.click(screen.getByRole('option', { name: /Mumbai.*India/i }));

    expect(input).toHaveValue('Mumbai');
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing live air data…');
    await act(async () => {});
    expect(screen.getByText('Live air data')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Mumbai.*air window/i })).toBeInTheDocument();
    expect(readStored<City>(CITY_STORAGE_KEY)).toEqual(MUMBAI);
    expect(loadAirQualityMock).toHaveBeenLastCalledWith(MUMBAI, expect.any(AbortSignal));

    view.unmount();
    render(<App />);
    await act(async () => {});
    expect(screen.getByRole('combobox', { name: 'Find your city' })).toHaveValue('Mumbai');
    expect(screen.getByRole('region', { name: /Mumbai.*air window/i })).toBeInTheDocument();
    expect(loadAirQualityMock).toHaveBeenLastCalledWith(MUMBAI, expect.any(AbortSignal));
  });

  it('persists household changes and applies them to guidance after remount', async () => {
    const view = render(<App />);
    await screen.findByText('Live air data');

    fireEvent.click(screen.getByRole('checkbox', { name: /^Children/i }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Usual commute' }), {
      target: { value: 'cycle' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Cooking fuel' }), {
      target: { value: 'biomass' },
    });

    expect(readStored(HOUSEHOLD_STORAGE_KEY)).toEqual({
      ...DEFAULT_HOUSEHOLD_PROFILE,
      children: true,
      commute: 'cycle',
      cookingFuel: 'biomass',
    });
    const cautions = screen.getByRole('complementary', { name: 'Extra care for your household' });
    expect(within(cautions).getAllByText(/Children should stay indoors/)).toHaveLength(1);
    expect(
      screen.getByRole('checkbox', { name: /Switch away from solid fuel/i }),
    ).toBeInTheDocument();

    view.unmount();
    await renderAppWithLiveData();
    expect(screen.getByRole('checkbox', { name: /^Children/i })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Usual commute' })).toHaveValue('cycle');
    expect(screen.getByRole('combobox', { name: 'Cooking fuel' })).toHaveValue('biomass');
    expect(
      screen.getByRole('checkbox', { name: /Switch away from solid fuel/i }),
    ).toBeInTheDocument();
  });

  it('persists completed action IDs across remount and resets the checklist', async () => {
    const view = render(<App />);
    await screen.findByText('Live air data');
    const action = screen.getByRole('checkbox', {
      name: /Shorten strenuous outdoor activity/i,
    });

    fireEvent.click(action);
    expect(action).toBeChecked();
    expect(screen.getByText('1 of 7 actions complete')).toBeInTheDocument();
    expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual(['outdoor-activity']);
    const signature = readStored<string>(PLAN_SIGNATURE_STORAGE_KEY);

    view.unmount();
    await renderAppWithLiveData();
    const restoredAction = screen.getByRole('checkbox', {
      name: /Shorten strenuous outdoor activity/i,
    });
    expect(restoredAction).toBeChecked();
    expect(readStored<string>(PLAN_SIGNATURE_STORAGE_KEY)).toBe(signature);
    expect(screen.getByText('1 of 7 actions complete')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset checklist' }));
    expect(restoredAction).not.toBeChecked();
    expect(screen.getByText('0 of 7 actions complete')).toBeInTheDocument();
    expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([]);
  });

  it('retains completion and its signature when only vulnerability flags change', async () => {
    render(<App />);
    await screen.findByText('Live air data');
    await waitForPlanSignature();
    const action = screen.getByRole('checkbox', { name: /Shorten strenuous outdoor activity/i });
    fireEvent.click(action);
    await waitFor(() => {
      expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual(['outdoor-activity']);
    });
    const signature = readStored<string>(PLAN_SIGNATURE_STORAGE_KEY);

    fireEvent.click(screen.getByRole('checkbox', { name: /^Children/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Older adults/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Respiratory vulnerability/i }));

    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: /^Children/i })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: /^Older adults/i })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: /^Respiratory vulnerability/i })).toBeChecked();
    });
    expect(action).toBeChecked();
    expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual(['outdoor-activity']);
    expect(readStored<string>(PLAN_SIGNATURE_STORAGE_KEY)).toBe(signature);
    const cautions = screen.getByRole('complementary', { name: 'Extra care for your household' });
    expect(within(cautions).getAllByRole('listitem')).toHaveLength(3);
  });

  it('clears stale completion when AQI guidance changes from opening to closing windows', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    loadAirQualityMock
      .mockResolvedValueOnce(MUMBAI_LIVE_RESULT)
      .mockResolvedValueOnce({
        ...MUMBAI_LIVE_RESULT,
        readings: { ...MUMBAI_LIVE_RESULT.readings, pm2_5: 250 },
      });
    render(<App />);
    await screen.findByText('Live air data');
    await waitForPlanSignature();
    const openWindows = screen.getByRole('checkbox', {
      name: /Open windows for fresh air/i,
    });
    fireEvent.click(openWindows);
    expect(openWindows).toBeChecked();
    const initialSignature = window.localStorage.getItem(PLAN_SIGNATURE_STORAGE_KEY);

    fireEvent(document, new Event('visibilitychange'));
    const closeWindows = await screen.findByRole('checkbox', {
      name: /Keep windows closed/i,
    });

    await waitFor(() => {
      expect(closeWindows).not.toBeChecked();
      expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([]);
    });
    expect(window.localStorage.getItem(PLAN_SIGNATURE_STORAGE_KEY)).not.toBe(initialSignature);
  });

  it.each([
    [
      'commute',
      'Usual commute',
      'cycle',
      /Wait away from traffic/i,
      /Choose a lower-exposure commute/i,
    ],
    [
      'cooking fuel',
      'Cooking fuel',
      'biomass',
      /Vent combustion fumes outdoors/i,
      /Vent biomass cooking outdoors/i,
    ],
  ] as const)('clears stale completion when %s guidance changes', async (
    _description,
    fieldName,
    nextValue,
    initialAction,
    changedAction,
  ) => {
    render(<App />);
    await screen.findByText('Live air data');
    await waitForPlanSignature();
    const action = screen.getByRole('checkbox', { name: initialAction });
    fireEvent.click(action);
    expect(action).toBeChecked();

    fireEvent.change(screen.getByRole('combobox', { name: fieldName }), {
      target: { value: nextValue },
    });
    const changed = await screen.findByRole('checkbox', { name: changedAction });

    expect(changed).not.toBeChecked();
    expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([]);
  });

  it('prunes completed IDs that are no longer present when the plan changes', async () => {
    await establishPlanSignature({ ...DEFAULT_HOUSEHOLD_PROFILE, cookingFuel: 'biomass' });
    window.localStorage.setItem(
      COMPLETED_STORAGE_KEY,
      JSON.stringify(['cooking-fuel-switch', 'retired-action']),
    );
    await renderAppWithLiveData();

    await waitFor(() => {
      expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual(['cooking-fuel-switch']);
    });
    expect(
      screen.getByRole('checkbox', { name: /Switch away from solid fuel/i }),
    ).toBeChecked();

    fireEvent.change(screen.getByRole('combobox', { name: 'Cooking fuel' }), {
      target: { value: 'lpg' },
    });

    expect(
      screen.queryByRole('checkbox', { name: /Switch away from solid fuel/i }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([]);
    });
    expect(screen.getByText('0 of 7 actions complete')).toBeInTheDocument();
  });

  it('deduplicates and prunes persisted completed action IDs', async () => {
    await establishPlanSignature();
    window.localStorage.setItem(
      COMPLETED_STORAGE_KEY,
      JSON.stringify([
        'outdoor-activity',
        'commute-plan',
        'outdoor-activity',
        'retired-action',
        'commute-plan',
      ]),
    );
    await renderAppWithLiveData();

    await waitFor(() => {
      expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([
        'outdoor-activity',
        'commute-plan',
      ]);
    });
    expect(screen.getByText('2 of 7 actions complete')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Shorten strenuous outdoor activity/i }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /Wait away from traffic/i }),
    ).toBeChecked();
  });

  it('uses defaults when persisted JSON is malformed or completed IDs are not strings', async () => {
    window.localStorage.setItem(CITY_STORAGE_KEY, '{broken');
    window.localStorage.setItem(HOUSEHOLD_STORAGE_KEY, JSON.stringify({ children: 'yes' }));
    window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(['outdoor-activity', 7]));
    await renderAppWithLiveData();

    expect(screen.getByRole('combobox', { name: 'Find your city' })).toHaveValue('Delhi');
    expect(screen.getByRole('checkbox', { name: /^Children/i })).not.toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Usual commute' })).toHaveValue('public');
    expect(screen.getByRole('combobox', { name: 'Cooking fuel' })).toHaveValue('lpg');
    expect(
      screen.getByRole('checkbox', { name: /Shorten strenuous outdoor activity/i }),
    ).not.toBeChecked();
    expect(readStored<City>(CITY_STORAGE_KEY)).toEqual(DEFAULT_CITY);
    expect(readStored(HOUSEHOLD_STORAGE_KEY)).toEqual(DEFAULT_HOUSEHOLD_PROFILE);
    expect(readStored<string[]>(COMPLETED_STORAGE_KEY)).toEqual([]);
  });

  it.each([
    ['city id', CITY_STORAGE_KEY, { ...DEFAULT_CITY, id: 12 }],
    ['city name', CITY_STORAGE_KEY, { ...DEFAULT_CITY, name: null }],
    ['city country', CITY_STORAGE_KEY, { ...DEFAULT_CITY, country: 42 }],
    ['non-finite latitude', CITY_STORAGE_KEY, { ...DEFAULT_CITY, latitude: null }],
    ['out-of-range latitude', CITY_STORAGE_KEY, { ...DEFAULT_CITY, latitude: 91 }],
    ['out-of-range longitude', CITY_STORAGE_KEY, { ...DEFAULT_CITY, longitude: -181 }],
    ['profile boolean', HOUSEHOLD_STORAGE_KEY, { ...DEFAULT_HOUSEHOLD_PROFILE, respiratory: 'yes' }],
    ['missing profile boolean', HOUSEHOLD_STORAGE_KEY, { children: false, olderAdults: false, commute: 'public', cookingFuel: 'lpg' }],
    ['commute enum', HOUSEHOLD_STORAGE_KEY, { ...DEFAULT_HOUSEHOLD_PROFILE, commute: 'teleport' }],
    ['cooking enum', HOUSEHOLD_STORAGE_KEY, { ...DEFAULT_HOUSEHOLD_PROFILE, cookingFuel: 'coal' }],
    ['completed ID shape', COMPLETED_STORAGE_KEY, { id: 'outdoor-activity' }],
  ] as const)('falls back to defaults for an invalid persisted %s', async (_description, key, value) => {
    window.localStorage.setItem(key, JSON.stringify(value));
    await renderAppWithLiveData();

    expect(screen.getByRole('combobox', { name: 'Find your city' })).toHaveValue('Delhi');
    expect(screen.getByRole('checkbox', { name: /^Children/i })).not.toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Usual commute' })).toHaveValue('public');
    expect(screen.getByRole('combobox', { name: 'Cooking fuel' })).toHaveValue('lpg');
    expect(
      screen.getByRole('checkbox', { name: /Shorten strenuous outdoor activity/i }),
    ).not.toBeChecked();
  });

  it('aborts and ignores a stale city request even if its promise later resolves', async () => {
    vi.useFakeTimers();
    const delhiRequest = deferred<AirQualityResult>();
    const mumbaiRequest = deferred<AirQualityResult>();
    loadAirQualityMock
      .mockReturnValueOnce(delhiRequest.promise)
      .mockReturnValueOnce(mumbaiRequest.promise);
    render(<App />);
    const firstSignal = loadAirQualityMock.mock.calls[0][1]!;

    const input = screen.getByRole('combobox', { name: 'Find your city' });
    fireEvent.change(input, { target: { value: 'Mumbai' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.click(screen.getByRole('option', { name: /Mumbai.*India/i }));
    const secondSignal = loadAirQualityMock.mock.calls[1][1]!;

    expect(firstSignal.aborted).toBe(true);
    expect(secondSignal.aborted).toBe(false);

    await act(async () => {
      delhiRequest.resolve(DELHI_LIVE_RESULT);
      await delhiRequest.promise;
    });
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing live air data…');
    expect(
      screen.queryByRole('region', { name: /Delhi.*air window/i }),
    ).not.toBeInTheDocument();

    await act(async () => {
      mumbaiRequest.resolve(MUMBAI_LIVE_RESULT);
      await mumbaiRequest.promise;
    });
    expect(screen.getByText('Live air data')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Mumbai.*air window/i })).toBeInTheDocument();
  });

  it('aborts and ignores a stale city request even if its promise later rejects', async () => {
    vi.useFakeTimers();
    const delhiRequest = deferred<AirQualityResult>();
    const mumbaiRequest = deferred<AirQualityResult>();
    loadAirQualityMock
      .mockReturnValueOnce(delhiRequest.promise)
      .mockReturnValueOnce(mumbaiRequest.promise);
    render(<App />);
    const firstSignal = loadAirQualityMock.mock.calls[0][1]!;

    const input = screen.getByRole('combobox', { name: 'Find your city' });
    fireEvent.change(input, { target: { value: 'Mumbai' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    fireEvent.click(screen.getByRole('option', { name: /Mumbai.*India/i }));
    const secondSignal = loadAirQualityMock.mock.calls[1][1]!;

    expect(firstSignal.aborted).toBe(true);
    expect(secondSignal.aborted).toBe(false);

    await act(async () => {
      delhiRequest.reject(new Error('Stale city request failed'));
      await delhiRequest.promise.catch(() => undefined);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Refreshing live air data…');
    expect(screen.getByRole('status')).not.toHaveTextContent(
      'Live air data could not be loaded. Please try again.',
    );
    expect(
      screen.queryByRole('region', { name: /Delhi.*air window/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: /Mumbai.*air window/i }),
    ).toBeInTheDocument();

    await act(async () => {
      mumbaiRequest.resolve(MUMBAI_LIVE_RESULT);
      await mumbaiRequest.promise;
    });
    expect(screen.getByText('Live air data')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Mumbai.*air window/i })).toBeInTheDocument();
  });
});
