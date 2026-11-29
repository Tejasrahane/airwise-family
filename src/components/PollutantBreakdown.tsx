import { useId, type CSSProperties } from 'react';
import type { AqiResult, PollutantKey, PollutantReadings } from '../types';

interface PollutantBreakdownProps {
  readings: PollutantReadings;
  subIndices: AqiResult['subIndices'];
}

const POLLUTANTS: Array<{ key: PollutantKey; name: string; symbol: string }> = [
  { key: 'pm2_5', name: 'Fine particles', symbol: 'PM2.5' },
  { key: 'pm10', name: 'Coarse particles', symbol: 'PM10' },
  { key: 'nitrogen_dioxide', name: 'Nitrogen dioxide', symbol: 'NO₂' },
  { key: 'ozone', name: 'Ground-level ozone', symbol: 'O₃' },
  { key: 'carbon_monoxide', name: 'Carbon monoxide', symbol: 'CO' },
  { key: 'sulphur_dioxide', name: 'Sulphur dioxide', symbol: 'SO₂' },
  { key: 'ammonia', name: 'Ammonia', symbol: 'NH₃' },
];

function formatConcentration(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value);
}

export function PollutantBreakdown({ readings, subIndices }: PollutantBreakdownProps) {
  const noteId = useId();

  return (
    <div className="pollutant-breakdown">
      <div className="table-scroll" role="region" aria-label="Pollutant concentrations" tabIndex={0}>
        <table aria-describedby={noteId}>
          <caption>Pollutant concentrations and CPCB-style sub-indices</caption>
          <thead>
            <tr>
              <th scope="col">Pollutant</th>
              <th scope="col">Concentration</th>
              <th scope="col">Sub-index</th>
            </tr>
          </thead>
          <tbody>
            {POLLUTANTS.map(({ key, name, symbol }) => {
              const reading = readings[key];
              const subIndex = subIndices[key];
              const hasReading = typeof reading === 'number' && Number.isFinite(reading) && reading >= 0;
              const hasIndex = typeof subIndex === 'number' && Number.isFinite(subIndex);
              const severity = hasIndex && subIndex > 400
                ? 'severe'
                : hasIndex && subIndex > 300
                  ? 'very-poor'
                  : hasIndex && subIndex > 200
                    ? 'poor'
                    : hasIndex && subIndex > 100
                      ? 'moderate'
                      : 'low';

              return (
                <tr key={key}>
                  <th scope="row">
                    <span>{name}</span>
                    <small>{symbol}</small>
                  </th>
                  <td>
                    {hasReading ? formatConcentration(reading) : 'Not reported'}
                    <small className="table-unit">{hasReading ? 'µg/m³' : '—'}</small>
                  </td>
                  <td>
                    {hasIndex ? (
                      <>
                        <span className="sub-index__value">{subIndex}</span>
                        <span className="sub-index__track" aria-hidden="true">
                          <span
                            className={`sub-index__bar sub-index__bar--${severity}`}
                            style={{ width: `${Math.min(100, Math.max(0, subIndex / 5))}%` } as CSSProperties}
                          />
                        </span>
                      </>
                    ) : (
                      <span className="missing-value">Not available</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="table-note" id={noteId}>
        Missing pollutants are excluded from the overall AQI. “Not reported” means the source did not provide a valid reading; it does not mean zero pollution.
      </p>
    </div>
  );
}
