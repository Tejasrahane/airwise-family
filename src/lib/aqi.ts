import type { AqiBand, AqiResult, PollutantKey, PollutantReadings } from '../types';

type ConcentrationBand = readonly [
  low: number,
  high: number | null,
  indexLow: number,
  indexHigh: number,
];

const POLLUTANTS: readonly PollutantKey[] = [
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'carbon_monoxide',
  'sulphur_dioxide',
  'ammonia',
];

const BREAKPOINTS: Record<PollutantKey, readonly ConcentrationBand[]> = {
  pm2_5: [
    [0, 30, 0, 50],
    [30, 60, 50, 100],
    [60, 90, 100, 200],
    [90, 120, 200, 300],
    [120, 250, 300, 400],
    [250, null, 401, 500],
  ],
  pm10: [
    [0, 50, 0, 50],
    [50, 100, 50, 100],
    [100, 250, 100, 200],
    [250, 350, 200, 300],
    [350, 430, 300, 400],
    [430, null, 401, 500],
  ],
  nitrogen_dioxide: [
    [0, 40, 0, 50],
    [40, 80, 50, 100],
    [80, 180, 100, 200],
    [180, 280, 200, 300],
    [280, 400, 300, 400],
    [400, null, 401, 500],
  ],
  ozone: [
    [0, 50, 0, 50],
    [50, 100, 50, 100],
    [100, 168, 100, 200],
    [168, 208, 200, 300],
    [208, 748, 300, 400],
    [748, null, 401, 500],
  ],
  carbon_monoxide: [
    [0, 1, 0, 50],
    [1, 2, 50, 100],
    [2, 10, 100, 200],
    [10, 17, 200, 300],
    [17, 34, 300, 400],
    [34, null, 401, 500],
  ],
  sulphur_dioxide: [
    [0, 40, 0, 50],
    [40, 80, 50, 100],
    [80, 380, 100, 200],
    [380, 800, 200, 300],
    [800, 1600, 300, 400],
    [1600, null, 401, 500],
  ],
  ammonia: [
    [0, 200, 0, 50],
    [200, 400, 50, 100],
    [400, 800, 100, 200],
    [800, 1200, 200, 300],
    [1200, 1800, 300, 400],
    [1800, null, 401, 500],
  ],
};

const BAND_LABELS: Record<Exclude<AqiBand, 'unknown'>, string> = {
  good: 'Good',
  satisfactory: 'Satisfactory',
  moderate: 'Moderate',
  poor: 'Poor',
  'very-poor': 'Very Poor',
  severe: 'Severe',
};

function getBand(value: number): Exclude<AqiBand, 'unknown'> {
  if (value <= 50) return 'good';
  if (value <= 100) return 'satisfactory';
  if (value <= 200) return 'moderate';
  if (value <= 300) return 'poor';
  if (value <= 400) return 'very-poor';
  return 'severe';
}

function calculateSubIndex(
  pollutant: PollutantKey,
  reading: number | null,
): number | null {
  if (typeof reading !== 'number' || !Number.isFinite(reading) || reading < 0) {
    return null;
  }

  const concentration = pollutant === 'carbon_monoxide' ? reading / 1000 : reading;
  const bands = BREAKPOINTS[pollutant];
  const severeBand = bands[bands.length - 1];

  if (severeBand[1] === null && concentration >= severeBand[0]) {
    return 500;
  }

  for (const [low, high, indexLow, indexHigh] of bands) {
    if (high !== null && concentration <= high) {
      const index =
        indexLow +
        ((concentration - low) / (high - low)) * (indexHigh - indexLow);
      return Math.round(index);
    }
  }

  return 500;
}

export function calculateAqi(readings: PollutantReadings): AqiResult {
  const subIndices: AqiResult['subIndices'] = {};
  let value: number | null = null;
  let dominantPollutant: PollutantKey | null = null;

  for (const pollutant of POLLUTANTS) {
    const subIndex = calculateSubIndex(pollutant, readings[pollutant]);

    if (subIndex === null) continue;

    subIndices[pollutant] = subIndex;
    if (value === null || subIndex > value) {
      value = subIndex;
      dominantPollutant = pollutant;
    }
  }

  if (value === null) {
    return {
      value: null,
      band: 'unknown',
      dominantPollutant: null,
      subIndices,
      message: 'AQI unavailable: no valid pollutant readings.',
    };
  }

  const band = getBand(value);
  const displayValue = band === 'severe' && value === 500 ? '500+' : value;
  return {
    value,
    band,
    dominantPollutant,
    subIndices,
    message: `Air quality is ${BAND_LABELS[band]} (CPCB AQI ${displayValue}).`,
  };
}
