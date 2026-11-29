import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Footer } from './Footer';
import { Header } from './Header';
import { StatusBanner } from './StatusBanner';

describe('Header', () => {
  it('provides the brand and anchor navigation to both planning sections', () => {
    render(<Header />);

    expect(screen.getByRole('link', { name: 'AirWise Family home' })).toHaveAttribute('href', '#top');
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Household' })).toHaveAttribute('href', '#household');
    expect(screen.getByRole('link', { name: 'Today’s plan' })).toHaveAttribute('href', '#today-plan');
  });
});

describe('StatusBanner', () => {
  it('distinguishes representative data and announces it politely', () => {
    render(<StatusBanner mode="sample" />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Representative sample — live data unavailable');
    expect(status).toHaveTextContent(/not measurements for the selected city/i);
  });

  it('labels live data and exposes a retry action when supplied', () => {
    const onRetry = vi.fn();
    render(<StatusBanner mode="live" onRetry={onRetry} />);

    expect(screen.getByRole('status')).toHaveTextContent('Live air data');
    expect(screen.queryByText(/Representative sample/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry live data' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('Footer', () => {
  it('labels modelled live data without claiming it is a representative sample', () => {
    render(<Footer mode="live" />);
    const footer = screen.getByRole('contentinfo');

    expect(withinFooter('Open-Meteo')).toHaveAttribute('href', 'https://open-meteo.com/');
    expect(withinFooter('Copernicus Atmosphere Monitoring Service')).toHaveAttribute(
      'href',
      'https://www.copernicus.eu/en/cams',
    );
    expect(footer).toHaveTextContent(/CPCB-style methodology/i);
    expect(footer).toHaveTextContent(/air-quality data from/i);
    expect(footer).not.toHaveTextContent(/weather/i);
    expect(footer).toHaveTextContent(/indicative, not an official CPCB reading/i);
    expect(footer).toHaveTextContent(/not medical advice/i);
    expect(footer).toHaveTextContent(/Modelled data may differ from official station measurements/i);
    expect(footer).not.toHaveTextContent(/Preview data is representative/i);
  });

  it('clearly labels representative sample data', () => {
    render(<Footer mode="sample" />);
    const footer = screen.getByRole('contentinfo');

    expect(footer).toHaveTextContent(/Representative sample data is not a measurement for your selected city/i);
    expect(footer).not.toHaveTextContent(/Modelled data may differ from official station measurements/i);
    expect(footer).not.toHaveTextContent(/air-quality data from/i);
    expect(within(footer).queryByRole('link', { name: 'Open-Meteo' })).not.toBeInTheDocument();
    expect(within(footer).queryByRole('link', { name: 'Copernicus Atmosphere Monitoring Service' })).not.toBeInTheDocument();
    expect(footer).toHaveTextContent(/CPCB-style methodology/i);
  });
});

function withinFooter(name: string) {
  return screen.getByRole('link', { name });
}
