import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AqiResult, AirQualityResult } from '../types';
import { AqiSummary } from './AqiSummary';

const RESULT: AirQualityResult = {
  city: {
    id: 'in-delhi',
    name: 'Delhi',
    admin1: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
  },
  readings: {
    pm2_5: 68,
    pm10: null,
    nitrogen_dioxide: 32,
    ozone: 41,
    carbon_monoxide: 720,
    sulphur_dioxide: 18,
    ammonia: 56,
  },
  observedAt: '2026-11-29T12:30',
  timezone: 'Asia/Kolkata',
  source: 'sample',
  mode: 'sample',
};

const AQI: AqiResult = {
  value: 127,
  band: 'moderate',
  dominantPollutant: 'pm2_5',
  subIndices: { pm2_5: 127 },
  message: 'Air quality is Moderate (CPCB AQI 127).',
};

describe('AqiSummary', () => {
  it('exposes the written band, indicative AQI, pollutant, sample-generated time, and sample source', () => {
    render(<AqiSummary result={RESULT} aqi={AQI} />);
    const region = screen.getByRole('region', { name: /Delhi.*air window/i });

    expect(within(region).getByText('Moderate')).toBeInTheDocument();
    expect(within(region).getByText('127')).toBeInTheDocument();
    expect(within(region).getByText('Indicative AQI')).toBeInTheDocument();
    expect(within(region).getByText('PM2.5')).toBeInTheDocument();
    expect(within(region).getByText('Representative sample')).toBeInTheDocument();
    expect(within(region).getByText('Sample generated')).toBeInTheDocument();
    expect(within(region).queryByText('Observation time')).not.toBeInTheDocument();
    expect(within(region).getByText(/29 Nov 2026/)).toBeInTheDocument();
    expect(within(region).getByText(/12:30 pm/)).toBeInTheDocument();
  });

  it.each([
    [500, '500+'],
    [450, '450'],
  ] as const)('displays severe AQI %s as %s without changing its numeric meaning', (value, label) => {
    render(
      <AqiSummary
        result={RESULT}
        aqi={{
          value,
          band: 'severe',
          dominantPollutant: 'pm2_5',
          subIndices: { pm2_5: value },
          message: '',
        }}
      />,
    );
    const region = screen.getByRole('region', { name: /Delhi.*air window/i });

    expect(within(region).getByText('Severe')).toBeInTheDocument();
    expect(within(region).getByText(label)).toBeInTheDocument();
    expect(within(region).getByText('Indicative AQI')).toBeInTheDocument();
  });

  it('explains that missing pollutants are excluded and marked unavailable', () => {
    render(<AqiSummary result={RESULT} aqi={AQI} />);
    const region = screen.getByRole('region', { name: /Delhi.*air window/i });

    expect(within(region).getByText(/Some pollutants have no reading/i)).toBeInTheDocument();
    expect(region).toHaveTextContent(/not used in this AQI/i);
  });

  it('uses written unavailable states and the live source label when AQI cannot be calculated', () => {
    const liveResult: AirQualityResult = {
      ...RESULT,
      source: 'open-meteo',
      mode: 'live',
      readings: {
        pm2_5: null,
        pm10: null,
        nitrogen_dioxide: null,
        ozone: null,
        carbon_monoxide: null,
        sulphur_dioxide: null,
        ammonia: null,
      },
    };
    render(
      <AqiSummary
        result={liveResult}
        aqi={{ value: null, band: 'unknown', dominantPollutant: null, subIndices: {}, message: '' }}
      />,
    );
    const region = screen.getByRole('region', { name: /Delhi.*air window/i });

    expect(within(region).getByText('AQI unavailable')).toBeInTheDocument();
    expect(within(region).getByText('Not available')).toBeInTheDocument();
    expect(within(region).getByText('Open-Meteo / CAMS')).toBeInTheDocument();
    expect(within(region).getByText('Observation time')).toBeInTheDocument();
    expect(within(region).queryByText('Sample generated')).not.toBeInTheDocument();
    expect(within(region).getByText(/Some pollutants have no reading/i)).toBeInTheDocument();
  });
});
