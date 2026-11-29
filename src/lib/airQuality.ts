import { CURATED_CITIES } from '../data/cities';
import type {
  AirQualityResult,
  City,
  PollutantKey,
  PollutantReadings,
} from '../types';

const GEOCODING_API_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_QUALITY_API_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_OBSERVATION_AGE_MS = 3 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_LOCATION_DELTA_DEGREES = 0.25;
const MIN_UTC_OFFSET_SECONDS = -12 * 60 * 60;
const MAX_UTC_OFFSET_SECONDS = 14 * 60 * 60;
const CURRENT_FIELDS =
  'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,ammonia,us_aqi,european_aqi';
const POLLUTANTS = [
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'carbon_monoxide',
  'sulphur_dioxide',
  'ammonia',
] as const satisfies readonly PollutantKey[];
const SAMPLE_READINGS: PollutantReadings = {
  pm2_5: 68,
  pm10: 112,
  nitrogen_dioxide: 32,
  ozone: 41,
  carbon_monoxide: 720,
  sulphur_dioxide: 18,
  ammonia: 56,
};
const SAMPLE_MESSAGE =
  'Live data is unavailable, too old, or does not match the selected city. These are representative sample values, not measurements for the selected city.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createAbortError(): DOMException {
  return new DOMException('The request was aborted.', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw signal.reason ?? createAbortError();
  }
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function findCuratedCities(query: string, exact: boolean): City[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();

  return CURATED_CITIES.filter((city) => {
    if (exact) {
      return city.name.toLocaleLowerCase() === normalizedQuery;
    }

    return [city.name, city.admin1].some(
      (value) =>
        typeof value === 'string' && value.toLocaleLowerCase().includes(normalizedQuery),
    );
  });
}

function mapGeocodingResult(value: unknown): City | null {
  if (!isRecord(value)) return null;

  const { name, latitude, longitude, country, admin1 } = value;
  if (
    typeof name !== 'string' ||
    name.trim() === '' ||
    typeof country !== 'string' ||
    country.trim() === '' ||
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  const cityName = name.trim();
  const countryName = country.trim();
  const region = typeof admin1 === 'string' && admin1.trim() !== '' ? admin1.trim() : undefined;
  const id = `geo-${[countryName, cityName, region ?? '', latitude, longitude]
    .join('-')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;

  return {
    id,
    name: cityName,
    ...(region ? { admin1: region } : {}),
    country: countryName,
    latitude,
    longitude,
  };
}

function indiaFirst(a: City, b: City): number {
  return Number(b.country.toLocaleLowerCase() === 'india') -
    Number(a.country.toLocaleLowerCase() === 'india');
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<City[]> {
  throwIfAborted(signal);
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 2) return [];

  const curatedMatches = findCuratedCities(trimmedQuery, true);
  if (curatedMatches.length > 0) return curatedMatches;

  const params = new URLSearchParams({
    name: trimmedQuery,
    count: '8',
    language: 'en',
    format: 'json',
  });

  try {
    return await withTimeout(async (requestSignal) => {
      const response = await fetch(`${GEOCODING_API_URL}?${params.toString()}`, {
        signal: requestSignal,
      });
      throwIfAborted(requestSignal);
      if (!response.ok) {
        throw new Error(`Geocoding request failed with status ${response.status}.`);
      }

      const payload: unknown = await response.json();
      throwIfAborted(requestSignal);
      if (!isRecord(payload) || !Array.isArray(payload.results)) {
        throw new Error('Malformed geocoding response.');
      }

      const cities = payload.results
        .map(mapGeocodingResult)
        .filter((city): city is City => city !== null)
        .sort(indiaFirst);
      if (cities.length === 0) {
        throw new Error('Malformed geocoding response: no valid results.');
      }

      return cities;
    }, signal);
  } catch (error) {
    if (signal?.aborted) {
      throw signal.reason ?? error;
    }
    if (isAbortError(error)) throw error;
    return findCuratedCities(trimmedQuery, false);
  }
}

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> {
  throwIfAborted(callerSignal);

  const controller = new AbortController();
  let rejectCancellation!: (reason?: unknown) => void;
  const cancellation = new Promise<never>((_resolve, reject) => {
    rejectCancellation = reject;
  });
  const cancel = (reason: unknown) => {
    rejectCancellation(reason);
    if (!controller.signal.aborted) controller.abort(reason);
  };
  const onCallerAbort = () => cancel(callerSignal?.reason ?? createAbortError());

  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  const timeoutId = setTimeout(() => {
    cancel(new DOMException('Request timed out after 10 seconds.', 'TimeoutError'));
  }, REQUEST_TIMEOUT_MS);

  try {
    return await Promise.race([operation(controller.signal), cancellation]);
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

function getTimeZoneOffsetSeconds(timezone: string, epoch: number): number | null {
  try {
    const offsetLabel = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'longOffset',
    }).formatToParts(new Date(epoch)).find((part) => part.type === 'timeZoneName')?.value;

    if (!offsetLabel) return null;
    if (offsetLabel === 'GMT' || offsetLabel === 'UTC') return 0;

    const match = /^(?:GMT|UTC)([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(offsetLabel);
    if (!match) return null;

    const [, sign, hours, minutes, seconds = '0'] = match;
    const magnitude = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    return sign === '+' ? magnitude : -magnitude;
  } catch {
    return null;
  }
}

function parseAirQualityPayload(payload: unknown, city: City): AirQualityResult {
  if (!isRecord(payload) || !isRecord(payload.current)) {
    throw new Error('Malformed air quality response.');
  }

  const { current } = payload;
  const observedAt = current.time;
  const timezone = payload.timezone;
  const latitude = payload.latitude;
  const longitude = payload.longitude;
  const utcOffsetSeconds = payload.utc_offset_seconds;
  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    typeof utcOffsetSeconds !== 'number' ||
    !Number.isSafeInteger(utcOffsetSeconds) ||
    utcOffsetSeconds < MIN_UTC_OFFSET_SECONDS ||
    utcOffsetSeconds > MAX_UTC_OFFSET_SECONDS ||
    typeof timezone !== 'string' ||
    timezone.trim() === ''
  ) {
    throw new Error('Malformed air quality response.');
  }

  if (
    Math.abs(latitude - city.latitude) > MAX_LOCATION_DELTA_DEGREES ||
    Math.abs(longitude - city.longitude) > MAX_LOCATION_DELTA_DEGREES
  ) {
    throw new Error('Air quality coordinates do not match the selected city.');
  }

  if (typeof observedAt !== 'string') {
    throw new Error('Malformed air quality response.');
  }

  const wallTimeMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(observedAt);
  if (!wallTimeMatch) {
    throw new Error('Malformed air quality response.');
  }

  const [, year, month, day, hour, minute, second = '0'] = wallTimeMatch;
  const wallTimeAsUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  const wallDate = new Date(wallTimeAsUtc);
  if (
    wallDate.getUTCFullYear() !== Number(year) ||
    wallDate.getUTCMonth() !== Number(month) - 1 ||
    wallDate.getUTCDate() !== Number(day) ||
    wallDate.getUTCHours() !== Number(hour) ||
    wallDate.getUTCMinutes() !== Number(minute) ||
    wallDate.getUTCSeconds() !== Number(second)
  ) {
    throw new Error('Malformed air quality response.');
  }

  const observationEpoch = wallTimeAsUtc - utcOffsetSeconds * 1000;
  const timezoneOffsetSeconds = getTimeZoneOffsetSeconds(timezone, observationEpoch);
  if (timezoneOffsetSeconds === null) {
    throw new Error('Malformed air quality response: invalid timezone.');
  }
  if (timezoneOffsetSeconds !== utcOffsetSeconds) {
    throw new Error('Air quality UTC offset does not match the named timezone.');
  }

  const observationAge = Date.now() - observationEpoch;
  if (observationAge > MAX_OBSERVATION_AGE_MS) {
    throw new Error('Air quality observation is older than 3 hours.');
  }
  if (observationAge < -MAX_FUTURE_SKEW_MS) {
    throw new Error('Air quality observation is more than 5 minutes in the future.');
  }

  const readings = {} as PollutantReadings;
  let hasValidReading = false;
  for (const pollutant of POLLUTANTS) {
    const value = current[pollutant];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      readings[pollutant] = value;
      hasValidReading = true;
    } else {
      readings[pollutant] = null;
    }
  }

  if (!hasValidReading) {
    throw new Error('Air quality response contains no valid pollutant readings.');
  }

  return {
    city,
    readings,
    observedAt,
    timezone,
    source: 'open-meteo',
    mode: 'live',
  };
}

export async function fetchAirQuality(
  city: City,
  signal?: AbortSignal,
): Promise<AirQualityResult> {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    timezone: 'auto',
    current: CURRENT_FIELDS,
  });

  return withTimeout(async (requestSignal) => {
    const response = await fetch(`${AIR_QUALITY_API_URL}?${params.toString()}`, {
      signal: requestSignal,
    });
    throwIfAborted(requestSignal);
    if (!response.ok) {
      throw new Error(`Air quality request failed with status ${response.status}.`);
    }

    const payload: unknown = await response.json();
    throwIfAborted(requestSignal);
    return parseAirQualityPayload(payload, city);
  }, signal);
}

export async function loadAirQuality(
  city: City,
  signal?: AbortSignal,
): Promise<AirQualityResult> {
  try {
    return await fetchAirQuality(city, signal);
  } catch (error) {
    if (signal?.aborted) {
      throw signal.reason ?? error;
    }
    if (isAbortError(error)) throw error;
    return getFallbackResult(city);
  }
}

export function getFallbackResult(city: City): AirQualityResult {
  return {
    city,
    readings: { ...SAMPLE_READINGS },
    observedAt: new Date().toISOString(),
    timezone: 'Asia/Kolkata',
    source: 'sample',
    mode: 'sample',
    message: SAMPLE_MESSAGE,
  };
}
