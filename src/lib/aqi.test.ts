import { describe, expect, it } from 'vitest';
import type { AqiBand, PollutantReadings } from '../types';
import { calculateAqi } from './aqi';

const emptyReadings: PollutantReadings = {
  pm2_5: null,
  pm10: null,
  nitrogen_dioxide: null,
  ozone: null,
  carbon_monoxide: null,
  sulphur_dioxide: null,
  ammonia: null,
};

function readingsWith(overrides: Partial<PollutantReadings>): PollutantReadings {
  return { ...emptyReadings, ...overrides };
}

describe('calculateAqi PM2.5 breakpoints', () => {
  const cases: Array<{
    concentration: number;
    value: number;
    band: AqiBand;
  }> = [
    { concentration: 0, value: 0, band: 'good' },
    { concentration: 30, value: 50, band: 'good' },
    { concentration: 45, value: 75, band: 'satisfactory' },
    { concentration: 60, value: 100, band: 'satisfactory' },
    { concentration: 90, value: 200, band: 'moderate' },
    { concentration: 120, value: 300, band: 'poor' },
    { concentration: 121, value: 301, band: 'very-poor' },
    { concentration: 249, value: 399, band: 'very-poor' },
    { concentration: 250, value: 500, band: 'severe' },
    { concentration: 263, value: 500, band: 'severe' },
  ];

  it.each(cases)(
    'maps $concentration µg/m³ to AQI $value ($band)',
    ({ concentration, value, band }) => {
      const result = calculateAqi(readingsWith({ pm2_5: concentration }));

      expect(result.value).toBe(value);
      expect(result.band).toBe(band);
      expect(result.dominantPollutant).toBe('pm2_5');
      expect(result.subIndices).toEqual({ pm2_5: value });
    },
  );
});

describe('calculateAqi pollutant handling', () => {
  it.each([
    { reading: 1000, value: 50, band: 'good' as const },
    { reading: 2000, value: 100, band: 'satisfactory' as const },
  ])(
    'converts CO from $reading µg/m³ to AQI $value ($band)',
    ({ reading, value, band }) => {
      const result = calculateAqi(readingsWith({ carbon_monoxide: reading }));

      expect(result.value).toBe(value);
      expect(result.band).toBe(band);
      expect(result.dominantPollutant).toBe('carbon_monoxide');
      expect(result.subIndices).toEqual({ carbon_monoxide: value });
    },
  );

  it.each([
    { pollutant: 'pm10', reading: 75, value: 75 },
    { pollutant: 'nitrogen_dioxide', reading: 40, value: 50 },
    { pollutant: 'ozone', reading: 50, value: 50 },
    { pollutant: 'sulphur_dioxide', reading: 80, value: 100 },
    { pollutant: 'ammonia', reading: 200, value: 50 },
  ] as const)(
    'uses the CPCB breakpoint for $pollutant at $reading µg/m³',
    ({ pollutant, reading, value }) => {
      const result = calculateAqi(readingsWith({ [pollutant]: reading }));

      expect(result.value).toBe(value);
      expect(result.dominantPollutant).toBe(pollutant);
      expect(result.subIndices).toEqual({ [pollutant]: value });
    },
  );

  it.each([
    { pollutant: 'pm10', reading: 430, boundary: 'at threshold' },
    { pollutant: 'pm10', reading: 517, boundary: 'above threshold' },
    { pollutant: 'nitrogen_dioxide', reading: 400, boundary: 'at threshold' },
    { pollutant: 'nitrogen_dioxide', reading: 463, boundary: 'above threshold' },
    { pollutant: 'ozone', reading: 748, boundary: 'at threshold' },
    { pollutant: 'ozone', reading: 913, boundary: 'above threshold' },
    { pollutant: 'carbon_monoxide', reading: 34000, boundary: 'at threshold' },
    { pollutant: 'carbon_monoxide', reading: 41250, boundary: 'above threshold' },
    { pollutant: 'sulphur_dioxide', reading: 1600, boundary: 'at threshold' },
    { pollutant: 'sulphur_dioxide', reading: 2048, boundary: 'above threshold' },
    { pollutant: 'ammonia', reading: 1800, boundary: 'at threshold' },
    { pollutant: 'ammonia', reading: 2375, boundary: 'above threshold' },
  ] as const)(
    'caps the open-ended Severe range for $pollutant $boundary ($reading µg/m³) at 500',
    ({ pollutant, reading }) => {
      const result = calculateAqi(readingsWith({ [pollutant]: reading }));

      expect(result.value).toBe(500);
      expect(result.band).toBe('severe');
      expect(result.subIndices).toEqual({ [pollutant]: 500 });
      expect(result.message).toBe('Air quality is Severe (CPCB AQI 500+).');
    },
  );

  it('selects the pollutant with the highest sub-index', () => {
    const result = calculateAqi(
      readingsWith({ pm2_5: 45, pm10: 100, nitrogen_dioxide: 40 }),
    );

    expect(result.value).toBe(100);
    expect(result.dominantPollutant).toBe('pm10');
  });

  it('gives PM2.5 priority when sub-indices tie', () => {
    const result = calculateAqi(readingsWith({ pm2_5: 60, pm10: 100 }));

    expect(result.value).toBe(100);
    expect(result.dominantPollutant).toBe('pm2_5');
  });
});

describe('calculateAqi unavailable readings', () => {
  const unavailable = {
    value: null,
    band: 'unknown',
    dominantPollutant: null,
    subIndices: {},
    message: expect.stringMatching(/unavailable.*no valid pollutant readings/i),
  };

  it('returns an unknown result when all readings are null', () => {
    expect(calculateAqi(emptyReadings)).toEqual(unavailable);
  });

  it.each([undefined, Number.NaN, Infinity, -Infinity, -1])(
    'ignores an invalid PM2.5 reading (%s) without poisoning valid data',
    (invalidReading) => {
      const readings = {
        ...emptyReadings,
        pm2_5: invalidReading,
        pm10: 50,
      } as PollutantReadings;

      const result = calculateAqi(readings);

      expect(result.value).toBe(50);
      expect(result.band).toBe('good');
      expect(result.dominantPollutant).toBe('pm10');
      expect(result.subIndices).toEqual({ pm10: 50 });
    },
  );

  it('returns an unknown result when every reading is invalid', () => {
    const readings = {
      pm2_5: -1,
      pm10: Number.NaN,
      nitrogen_dioxide: Infinity,
      ozone: -Infinity,
      carbon_monoxide: undefined,
      sulphur_dioxide: null,
      ammonia: null,
    } as unknown as PollutantReadings;

    expect(calculateAqi(readings)).toEqual(unavailable);
  });
});
