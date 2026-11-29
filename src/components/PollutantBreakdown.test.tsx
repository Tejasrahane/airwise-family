import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PollutantReadings } from '../types';
import { PollutantBreakdown } from './PollutantBreakdown';

const READINGS: PollutantReadings = {
  pm2_5: 68,
  pm10: null,
  nitrogen_dioxide: 32,
  ozone: 41,
  carbon_monoxide: 720,
  sulphur_dioxide: 18,
  ammonia: 56,
};

describe('PollutantBreakdown', () => {
  it('provides an accessible pollutant table with concentrations, units, and sub-indices', () => {
    render(<PollutantBreakdown readings={READINGS} subIndices={{ pm2_5: 127 }} />);
    const table = screen.getByRole('table', { name: /Pollutant concentrations/i });

    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    const fineParticles = within(table).getByRole('row', { name: /PM2.5/i });
    expect(within(fineParticles).getByText('68')).toBeInTheDocument();
    expect(within(fineParticles).getByText('µg/m³')).toBeInTheDocument();
    expect(within(fineParticles).getByText('127')).toBeInTheDocument();
  });

  it('marks missing values explicitly and explains their treatment', () => {
    render(<PollutantBreakdown readings={READINGS} subIndices={{ pm2_5: 127 }} />);
    const table = screen.getByRole('table', { name: /Pollutant concentrations/i });
    const coarseParticles = within(table).getByRole('row', { name: /PM10/i });

    expect(within(coarseParticles).getByText('Not reported')).toBeInTheDocument();
    expect(within(coarseParticles).getByText('Not available')).toBeInTheDocument();
    expect(screen.getByText(/Missing pollutants are excluded from the overall AQI/i)).toBeInTheDocument();
  });
});
