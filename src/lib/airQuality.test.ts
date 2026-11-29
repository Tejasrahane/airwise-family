import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CURATED_CITIES, DEFAULT_CITY } from '../data/cities';
import type { City, PollutantKey, PollutantReadings } from '../types';
import {
  fetchAirQuality,
  getFallbackResult,
  loadAirQuality,
  searchCities,
} from './airQuality';

const POLLUTANT_KEYS = [
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'carbon_monoxide',
  'sulphur_dioxide',
  'ammonia',
] as const satisfies readonly PollutantKey[];

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function geocodingResult(overrides: Record<string, unknown> = {}) {
  return {
    id: 1275339,
    name: 'New Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    elevation: 216,
    feature_code: 'PPLC',
    country_code: 'IN',
    admin1: 'Delhi',
    admin2: null,
    admin3: null,
    country: 'India',
    population: 317797,
    timezone: 'Asia/Kolkata',
    ...overrides,
  };
}

function airQualityPayload(current: Record<string, unknown> = {}) {
  return {
    latitude: DEFAULT_CITY.latitude,
    longitude: DEFAULT_CITY.longitude,
    generationtime_ms: 0.25,
    utc_offset_seconds: 19800,
    timezone: 'Asia/Kolkata',
    timezone_abbreviation: 'IST',
    elevation: 216,
    current_units: {
      interval: 's',
      time: 'iso8601',
      pm10: 'µg/m³',
      pm2_5: 'µg/m³',
      carbon_monoxide: 'µg/m³',
      nitrogen_dioxide: 'µg/m³',
      sulphur_dioxide: 'µg/m³',
      ozone: 'µg/m³',
      ammonia: 'µg/m³',
      us_aqi: 'USAQI',
      european_aqi: 'EAQI',
    },
    current: {
      interval: 900,
      time: '2026-11-29T12:30',
      pm10: 88,
      pm2_5: 54,
      carbon_monoxide: 640,
      nitrogen_dioxide: 29,
      sulphur_dioxide: 12,
      ozone: 44,
      ammonia: 31,
      us_aqi: 126,
      european_aqi: 58,
      ...current,
    },
  };
}

function expectRepresentativeSample(result: Awaited<ReturnType<typeof loadAirQuality>>) {
  expect(result.source).toBe('sample');
  expect(result.mode).toBe('sample');
  expect(result.message).toMatch(/live data is unavailable/i);
  expect(result.message).toMatch(/too old/i);
  expect(result.message).toMatch(/does not match the selected city/i);
  expect(result.message).toMatch(/representative sample values/i);
  expect(result.message).toMatch(/not measurements for the selected city/i);
  expect(new Date(result.observedAt).toISOString()).toBe(result.observedAt);
  expect(Object.keys(result.readings).sort()).toEqual([...POLLUTANT_KEYS].sort());
  for (const reading of Object.values(result.readings)) {
    expect(typeof reading).toBe('number');
    expect(Number.isFinite(reading)).toBe(true);
    expect(reading).toBeGreaterThanOrEqual(0);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-29T07:00:00Z'));
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('curated Indian cities', () => {
  it('provides stable, accurately located records for ten major cities', () => {
    const expectedCities = [
      { id: 'in-delhi', name: 'Delhi', admin1: 'Delhi', latitude: 28.6139, longitude: 77.209 },
      { id: 'in-mumbai', name: 'Mumbai', admin1: 'Maharashtra', latitude: 19.076, longitude: 72.8777 },
      { id: 'in-bengaluru', name: 'Bengaluru', admin1: 'Karnataka', latitude: 12.9716, longitude: 77.5946 },
      { id: 'in-kolkata', name: 'Kolkata', admin1: 'West Bengal', latitude: 22.5726, longitude: 88.3639 },
      { id: 'in-chennai', name: 'Chennai', admin1: 'Tamil Nadu', latitude: 13.0827, longitude: 80.2707 },
      { id: 'in-hyderabad', name: 'Hyderabad', admin1: 'Telangana', latitude: 17.385, longitude: 78.4867 },
      { id: 'in-pune', name: 'Pune', admin1: 'Maharashtra', latitude: 18.5204, longitude: 73.8567 },
      { id: 'in-ahmedabad', name: 'Ahmedabad', admin1: 'Gujarat', latitude: 23.0225, longitude: 72.5714 },
      { id: 'in-jaipur', name: 'Jaipur', admin1: 'Rajasthan', latitude: 26.9124, longitude: 75.7873 },
      { id: 'in-lucknow', name: 'Lucknow', admin1: 'Uttar Pradesh', latitude: 26.8467, longitude: 80.9462 },
    ] as const;

    expect(CURATED_CITIES.length).toBeGreaterThanOrEqual(expectedCities.length);
    expect(new Set(CURATED_CITIES.map((city) => city.id)).size).toBe(CURATED_CITIES.length);

    for (const expected of expectedCities) {
      const city = CURATED_CITIES.find((candidate) => candidate.id === expected.id);
      expect(city).toMatchObject({
        id: expected.id,
        name: expected.name,
        admin1: expected.admin1,
        country: 'India',
      });
      expect(city?.latitude).toBeCloseTo(expected.latitude, 3);
      expect(city?.longitude).toBeCloseTo(expected.longitude, 3);
    }

    expect(DEFAULT_CITY).toEqual(CURATED_CITIES.find((city) => city.id === 'in-delhi'));
  });
});

describe('searchCities', () => {
  it.each(['', '   ', 'd'])('returns no results for a blank or short query (%j)', async (query) => {
    await expect(searchCities(query)).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['', '   ', 'd'])(
    'propagates a pre-aborted blank or short query (%j)',
    async (query) => {
      const controller = new AbortController();
      const reason = new DOMException('Search cancelled', 'AbortError');
      controller.abort(reason);

      await expect(searchCities(query, controller.signal)).rejects.toBe(reason);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('returns an exact curated city without network access', async () => {
    fetchMock.mockImplementation(() => {
      throw new Error('Curated search must not use the network');
    });

    await expect(searchCities('  DeLhI  ')).resolves.toEqual([
      {
        id: 'in-delhi',
        name: 'Delhi',
        admin1: 'Delhi',
        country: 'India',
        latitude: 28.6139,
        longitude: 77.209,
      },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('encodes geocoding parameters, validates results, and puts India first', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      generationtime_ms: 12.3,
      results: [
        geocodingResult({
          id: 5128581,
          name: 'New York',
          latitude: 40.7128,
          longitude: -74.006,
          country_code: 'US',
          admin1: 'New York',
          country: 'United States',
          timezone: 'America/New_York',
        }),
        geocodingResult({ id: 999, name: 'Broken', longitude: 'not-a-number' }),
        geocodingResult(),
        geocodingResult({
          id: 2643743,
          name: 'Newcastle',
          latitude: 54.9783,
          longitude: -1.6178,
          country_code: 'GB',
          admin1: 'England',
          country: 'United Kingdom',
          timezone: 'Europe/London',
        }),
        geocodingResult({ id: 1000, name: '' }),
      ],
    }));

    const results = await searchCities('  New York & Co  ');

    expect(results.map((city) => city.name)).toEqual(['New Delhi', 'New York', 'Newcastle']);
    expect(results[0]).toEqual({
      id: expect.any(String),
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
    });
    expect(results[0].id).not.toBe('');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      name: 'New York & Co',
      count: '8',
      language: 'en',
      format: 'json',
    });
  });

  it('returns no results for a malformed geocoding payload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ generationtime_ms: 1, results: null }));

    await expect(searchCities('atlantis')).resolves.toEqual([]);
  });

  it.each([
    ['network failure', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))],
    ['API failure', () => fetchMock.mockResolvedValue(jsonResponse({ error: true, reason: 'Unavailable' }, 503))],
    ['malformed response', () => fetchMock.mockResolvedValue(jsonResponse({ results: null }))],
    ['no valid results', () => fetchMock.mockResolvedValue(jsonResponse({
      results: [
        geocodingResult({ name: ' ' }),
        geocodingResult({ latitude: 'not-a-number' }),
      ],
    }))],
    ['latitude below -90', () => fetchMock.mockResolvedValue(jsonResponse({
      results: [geocodingResult({ latitude: -91 })],
    }))],
    ['latitude above 90', () => fetchMock.mockResolvedValue(jsonResponse({
      results: [geocodingResult({ latitude: 91 })],
    }))],
    ['longitude below -180', () => fetchMock.mockResolvedValue(jsonResponse({
      results: [geocodingResult({ longitude: -181 })],
    }))],
    ['longitude above 180', () => fetchMock.mockResolvedValue(jsonResponse({
      results: [geocodingResult({ longitude: 181 })],
    }))],
  ])('returns matching curated cities on geocoding %s', async (_failure, arrange) => {
    arrange();

    const results = await searchCities('  Pun  ');

    expect(results).toEqual([
      {
        id: 'in-pune',
        name: 'Pune',
        admin1: 'Maharashtra',
        country: 'India',
        latitude: 18.5204,
        longitude: 73.8567,
      },
    ]);
  });

  it('returns an empty list after geocoding failure when no curated city matches', async () => {
    fetchMock.mockRejectedValue(new TypeError('Offline'));

    await expect(searchCities('atlantis')).resolves.toEqual([]);
  });

  it('returns curated matches after a ten-second geocoding timeout', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    let settled = false;
    const pending = searchCities('  Pun  ').finally(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(9_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);

    await expect(pending).resolves.toEqual([
      {
        id: 'in-pune',
        name: 'Pune',
        admin1: 'Maharashtra',
        country: 'India',
        latitude: 18.5204,
        longitude: 73.8567,
      },
    ]);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('propagates caller cancellation while geocoding is pending', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const controller = new AbortController();
    const reason = new DOMException('Search cancelled', 'AbortError');
    let settled = false;
    const pending = searchCities('pun', controller.signal).finally(() => {
      settled = true;
    });
    void pending.catch(() => {});

    controller.abort(reason);
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(true);

    await expect(pending).rejects.toBe(reason);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('propagates caller cancellation instead of returning a fallback', async () => {
    const controller = new AbortController();
    const reason = new DOMException('Search cancelled', 'AbortError');
    controller.abort(reason);

    await expect(searchCities('pun', controller.signal)).rejects.toBe(reason);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('fetchAirQuality', () => {
  it('returns normalized live pollutant readings and encoded API parameters', async () => {
    const city: City = { ...DEFAULT_CITY, name: 'Selected city' };
    fetchMock.mockResolvedValue(jsonResponse(airQualityPayload()));

    const result = await fetchAirQuality(city);

    expect(result).toEqual({
      city,
      readings: {
        pm2_5: 54,
        pm10: 88,
        nitrogen_dioxide: 29,
        ozone: 44,
        carbon_monoxide: 640,
        sulphur_dioxide: 12,
        ammonia: 31,
      },
      observedAt: '2026-11-29T12:30',
      timezone: 'Asia/Kolkata',
      source: 'open-meteo',
      mode: 'live',
    });
    expect(result.city).toBe(city);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe('https://air-quality-api.open-meteo.com/v1/air-quality');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: String(city.latitude),
      longitude: String(city.longitude),
      timezone: 'auto',
      current: 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,ammonia,us_aqi,european_aqi',
    });
  });

  it('accepts fresh grid-snapped Delhi coordinates and converts the offset wall time', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload(),
      latitude: 28.599998,
      longitude: 77.20001,
    }));

    await expect(fetchAirQuality(DEFAULT_CITY)).resolves.toMatchObject({
      city: DEFAULT_CITY,
      observedAt: '2026-11-29T12:30',
      timezone: 'Asia/Kolkata',
      mode: 'live',
    });
  });

  it.each([
    ['older than three hours', airQualityPayload({ time: '2026-11-29T09:29:59' }), /older than 3 hours/i],
    ['more than five minutes in the future', airQualityPayload({ time: '2026-11-29T12:35:01' }), /more than 5 minutes.*future/i],
  ])('rejects an observation %s', async (_description, payload, message) => {
    fetchMock.mockResolvedValue(jsonResponse(payload));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(message);
  });

  it('rejects a stale observation disguised by an out-of-range negative UTC offset', async () => {
    const payload = airQualityPayload({ time: '2026-11-28T12:30' });
    fetchMock.mockResolvedValue(jsonResponse({
      ...payload,
      utc_offset_seconds: -66_600,
    }));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/malformed air quality response/i);
  });

  it.each([
    ['below the real-world minimum', -43_201, '2026-11-28T18:59:59'],
    ['above the real-world maximum', 50_401, '2026-11-29T21:00:01'],
    ['fractional', 19_800.5, '2026-11-29T12:30:01'],
    ['unsafe integer', Number.MAX_SAFE_INTEGER + 1, '2026-11-29T12:30:00'],
  ])('rejects a UTC offset that is %s', async (_description, utcOffsetSeconds, time) => {
    fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload({ time }),
      utc_offset_seconds: utcOffsetSeconds,
    }));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/malformed air quality response/i);
  });

  it('rejects a UTC offset that does not match the named timezone', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload({ time: '2026-11-29T07:00' }),
      utc_offset_seconds: 0,
    }));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/utc offset.*timezone/i);
  });

  it.each([
    ['negative', -18_000, 'America/New_York', '2026-11-29T02:00'],
    ['maximum', 50_400, 'Pacific/Kiritimati', '2026-11-29T21:00'],
    ['minimum', -43_200, 'Etc/GMT+12', '2026-11-28T19:00'],
  ])('accepts a fresh observation with a valid %s UTC offset', async (
    _description,
    utcOffsetSeconds,
    timezone,
    time,
  ) => {
    const city: City = {
      id: 'test-city',
      name: 'Test city',
      country: 'Test country',
      latitude: 0,
      longitude: 0,
    };
    const payload = airQualityPayload({ time });
    fetchMock.mockResolvedValue(jsonResponse({
      ...payload,
      latitude: city.latitude,
      longitude: city.longitude,
      timezone,
      utc_offset_seconds: utcOffsetSeconds,
    }));

    await expect(fetchAirQuality(city)).resolves.toMatchObject({
      city,
      timezone,
      observedAt: time,
      mode: 'live',
    });
  });

  it('rejects coordinates that do not match the requested city', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload(),
      latitude: DEFAULT_CITY.latitude + 0.251,
      longitude: DEFAULT_CITY.longitude,
    }));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/coordinates.*do not match.*selected city/i);
  });

  it.each([
    ['missing latitude', { ...airQualityPayload(), latitude: undefined }],
    ['invalid latitude', { ...airQualityPayload(), latitude: '28.6139' }],
    ['missing longitude', { ...airQualityPayload(), longitude: undefined }],
    ['invalid longitude', { ...airQualityPayload(), longitude: null }],
    ['missing timezone', { ...airQualityPayload(), timezone: undefined }],
    ['blank timezone', { ...airQualityPayload(), timezone: '   ' }],
    ['invalid timezone', { ...airQualityPayload(), timezone: 'Not/A_Timezone' }],
    ['missing offset', { ...airQualityPayload(), utc_offset_seconds: undefined }],
    ['null offset', { ...airQualityPayload(), utc_offset_seconds: null }],
    ['string offset', { ...airQualityPayload(), utc_offset_seconds: '19800' }],
    ['missing time', airQualityPayload({ time: undefined })],
    ['invalid calendar date', airQualityPayload({ time: '2026-02-30T12:30' })],
    ['unsupported timestamp zone', airQualityPayload({ time: '2026-11-29T12:30Z' })],
  ])('rejects a response with %s', async (_description, payload) => {
    fetchMock.mockResolvedValue(jsonResponse(payload));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/malformed air quality response/i);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects a non-finite utc_offset_seconds value (%s)',
    async (utcOffsetSeconds) => {
      const payload = { ...airQualityPayload(), utc_offset_seconds: utcOffsetSeconds };
      const response = jsonResponse(payload);
      vi.spyOn(response, 'json').mockResolvedValue(payload);
      fetchMock.mockResolvedValue(response);

      await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/malformed air quality response/i);
    },
  );

  it('normalizes invalid pollutant values to null while retaining zero', async () => {
    fetchMock.mockResolvedValue(jsonResponse(airQualityPayload({
      pm10: 0,
      pm2_5: -3,
      carbon_monoxide: '640',
      nitrogen_dioxide: null,
      sulphur_dioxide: false,
      ozone: 32,
      ammonia: undefined,
    })));

    const result = await fetchAirQuality(DEFAULT_CITY);

    expect(result.readings).toEqual({
      pm2_5: null,
      pm10: 0,
      nitrogen_dioxide: null,
      ozone: 32,
      carbon_monoxide: null,
      sulphur_dioxide: null,
      ammonia: null,
    } satisfies PollutantReadings);
  });

  it.each([
    ['NaN', Number.NaN],
    ['positive infinity', Number.POSITIVE_INFINITY],
    ['negative infinity', Number.NEGATIVE_INFINITY],
  ])('normalizes %s pollutant readings to null', async (_description, value) => {
    const payload = airQualityPayload({ pm2_5: value });
    const response = jsonResponse(payload);
    vi.spyOn(response, 'json').mockResolvedValue(payload);
    fetchMock.mockResolvedValue(response);

    const result = await fetchAirQuality(DEFAULT_CITY);

    expect(result.readings.pm2_5).toBeNull();
    expect(result.readings.pm10).toBe(88);
    expect(result.mode).toBe('live');
  });

  it('throws on a non-2xx response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: true, reason: 'Service unavailable' }, 503));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/503/i);
  });

  it.each([
    ['a null payload', null],
    ['a missing current object', { latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata' }],
    ['an invalid observation time', airQualityPayload({ time: 'not-a-timestamp' })],
    ['a missing timezone', { ...airQualityPayload(), timezone: '' }],
  ])('throws for %s', async (_description, payload) => {
    fetchMock.mockResolvedValue(jsonResponse(payload));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/malformed/i);
  });

  it('throws when AQI indices are present but no pollutant reading is valid', async () => {
    fetchMock.mockResolvedValue(jsonResponse(airQualityPayload({
      pm10: null,
      pm2_5: -1,
      carbon_monoxide: 'invalid',
      nitrogen_dioxide: null,
      sulphur_dioxide: -2,
      ozone: null,
      ammonia: null,
      us_aqi: 180,
      european_aqi: 75,
    })));

    await expect(fetchAirQuality(DEFAULT_CITY)).rejects.toThrow(/no valid pollutant readings/i);
  });

  it('propagates a pre-aborted caller signal', async () => {
    const controller = new AbortController();
    const reason = new DOMException('Cancelled by user', 'AbortError');
    controller.abort(reason);

    await expect(fetchAirQuality(DEFAULT_CITY, controller.signal)).rejects.toBe(reason);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('times out after ten seconds even when fetch ignores its signal', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));

    const pending = fetchAirQuality(DEFAULT_CITY);
    const rejection = expect(pending).rejects.toMatchObject({
      name: 'TimeoutError',
      message: expect.stringMatching(/timed out.*10 seconds/i),
    });

    await vi.advanceTimersByTimeAsync(9_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await rejection;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up the timeout and caller listener after success', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');
    fetchMock.mockResolvedValue(jsonResponse(airQualityPayload()));

    await expect(fetchAirQuality(DEFAULT_CITY, controller.signal)).resolves.toMatchObject({
      mode: 'live',
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});

describe('loadAirQuality', () => {
  it('returns the live result when the request succeeds', async () => {
    fetchMock.mockResolvedValue(jsonResponse(airQualityPayload()));

    await expect(loadAirQuality(DEFAULT_CITY)).resolves.toMatchObject({
      city: DEFAULT_CITY,
      source: 'open-meteo',
      mode: 'live',
      observedAt: '2026-11-29T12:30',
    });
  });

  it.each([
    ['network failure', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))],
    ['non-2xx response', () => fetchMock.mockResolvedValue(jsonResponse({ error: true }, 503))],
    ['malformed JSON', () => fetchMock.mockResolvedValue(new Response('{broken', { status: 200 }))],
    ['malformed payload', () => fetchMock.mockResolvedValue(jsonResponse({ current: null }))],
    ['stale observation', () => fetchMock.mockResolvedValue(jsonResponse(airQualityPayload({ time: '2026-11-29T09:29:59' })))],
    ['future-skewed observation', () => fetchMock.mockResolvedValue(jsonResponse(airQualityPayload({ time: '2026-11-29T12:35:01' })))],
    ['stale observation with a forged UTC offset', () => fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload({ time: '2026-11-28T12:30' }),
      utc_offset_seconds: -66_600,
    }))],
    ['timezone-mismatched observation', () => fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload({ time: '2026-11-29T07:00' }),
      utc_offset_seconds: 0,
    }))],
    ['location-mismatched observation', () => fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload(),
      latitude: DEFAULT_CITY.latitude + 1,
    }))],
    ['missing UTC offset', () => fetchMock.mockResolvedValue(jsonResponse({
      ...airQualityPayload(),
      utc_offset_seconds: undefined,
    }))],
    ['no valid readings', () => fetchMock.mockResolvedValue(jsonResponse(airQualityPayload({
      pm10: null,
      pm2_5: null,
      carbon_monoxide: null,
      nitrogen_dioxide: null,
      sulphur_dioxide: null,
      ozone: null,
      ammonia: null,
    })))],
  ])('returns a representative sample after %s', async (_failure, arrange) => {
    arrange();

    const result = await loadAirQuality(DEFAULT_CITY);

    expect(result.city).toBe(DEFAULT_CITY);
    expectRepresentativeSample(result);
  });

  it('propagates an abort rejection rather than returning a sample', async () => {
    const reason = new DOMException('Request cancelled', 'AbortError');
    fetchMock.mockRejectedValue(reason);

    await expect(loadAirQuality(DEFAULT_CITY)).rejects.toBe(reason);
  });

  it('propagates caller cancellation while fetch is pending', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const controller = new AbortController();
    const reason = new DOMException('Stale request cancelled', 'AbortError');
    const pending = loadAirQuality(DEFAULT_CITY, controller.signal);
    const rejection = expect(pending).rejects.toBe(reason);

    controller.abort(reason);

    await rejection;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses the sample fallback when the live request times out', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const pending = loadAirQuality(DEFAULT_CITY);

    await vi.advanceTimersByTimeAsync(10_000);

    expectRepresentativeSample(await pending);
  });
});

describe('getFallbackResult', () => {
  it('labels a complete, plausible sample with an ISO observation timestamp', () => {
    const result = getFallbackResult(DEFAULT_CITY);

    expect(result.city).toBe(DEFAULT_CITY);
    expect(result.timezone).not.toBe('');
    expectRepresentativeSample(result);
  });
});
