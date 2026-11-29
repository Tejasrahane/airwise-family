import { useId } from 'react';
import type { AqiBand, AqiResult, AirQualityResult, PollutantKey } from '../types';

interface AqiSummaryProps {
  result: AirQualityResult;
  aqi: AqiResult;
}

const BAND_LABELS: Record<AqiBand, string> = {
  good: 'Good',
  satisfactory: 'Satisfactory',
  moderate: 'Moderate',
  poor: 'Poor',
  'very-poor': 'Very Poor',
  severe: 'Severe',
  unknown: 'AQI unavailable',
};

const POLLUTANT_LABELS: Record<PollutantKey, string> = {
  pm2_5: 'PM2.5',
  pm10: 'PM10',
  nitrogen_dioxide: 'NO₂',
  ozone: 'O₃',
  carbon_monoxide: 'CO',
  sulphur_dioxide: 'SO₂',
  ammonia: 'NH₃',
};

function formatObservationTime(observedAt: string, timeZone: string): string {
  const localWallTime = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(observedAt);

  try {
    if (localWallTime) {
      const [, year, month, day, hour, minute, second = '0'] = localWallTime;
      const wallClock = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)));
      return new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(wallClock);
    }

    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    }).format(new Date(observedAt));
  } catch {
    return 'Observation time unavailable';
  }
}

export function AqiSummary({ result, aqi }: AqiSummaryProps) {
  const headingId = useId();
  const missingCount = Object.values(result.readings).filter((reading) => reading === null).length;
  const sourceLabel = result.mode === 'live' ? 'Open-Meteo / CAMS' : 'Representative sample';

  return (
    <section
      className="air-window"
      data-band={aqi.band}
      aria-labelledby={headingId}
    >
      <div className="air-window__topline">
        <p className="eyebrow">The air window</p>
        <span className="window-mode">
          <span aria-hidden="true" />
          {result.mode === 'live' ? 'Live model data' : 'Sample view'}
        </span>
      </div>
      <h2 id={headingId}>{result.city.name}’s air window</h2>
      <p className="air-window__location">
        {[result.city.admin1, result.city.country].filter(Boolean).join(', ')} · Winter smog watch
      </p>

      <div className="air-window__scene">
        <div className="window-sky" aria-hidden="true">
          <span className="haze haze--one" />
          <span className="haze haze--two" />
          <span className="haze haze--three" />
          <svg className="skyline" viewBox="0 0 600 190" preserveAspectRatio="none" focusable="false">
            <path d="M0 155h35v-45h30v45h20V95h44v60h18v-77h42v77h22V72h50v83h17v-54h35v54h20V89h58v66h18v-91h43v91h16V61h54v94h19v-49h34v49h19V92h44v63h17v-74h47v74h16v35H0Z" />
            <path className="skyline-detail" d="M246 61h54v94h-54zM390 72h42v83h-42zM485 89h58v66h-58z" />
            <path d="M281 153v-32a15 15 0 0 1 30 0v32M267 153h58M270 116h52M274 105h44" />
          </svg>
        </div>
        <div className="window-reading">
          <div className="window-reading__band">
            <span className="band-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M4 8h10c3.5 0 3.5-5 0-5-1.8 0-2.8 1-3.1 2.2" />
                <path d="M4 13h15c3.5 0 3.5 5 0 5-1.7 0-2.7-1-3-2.1" />
                <path d="M4 18h7" />
              </svg>
            </span>
            <p>
              <span className="utility-label">Written status</span>
              <strong>{BAND_LABELS[aqi.band]}</strong>
            </p>
          </div>
          <p className="aqi-number">
            <span className="aqi-number__value">
              {aqi.band === 'severe' && aqi.value === 500 ? '500+' : aqi.value ?? '—'}
            </span>
            <span className="aqi-number__label">Indicative AQI</span>
          </p>
        </div>
      </div>

      <dl className="air-window__facts">
        <div>
          <dt>Dominant pollutant</dt>
          <dd>{aqi.dominantPollutant ? POLLUTANT_LABELS[aqi.dominantPollutant] : 'Not available'}</dd>
        </div>
        <div>
          <dt>{result.mode === 'sample' ? 'Sample generated' : 'Observation time'}</dt>
          <dd><time dateTime={result.observedAt}>{formatObservationTime(result.observedAt, result.timezone)}</time></dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{sourceLabel}</dd>
        </div>
      </dl>
      <p className="air-window__note">
        {missingCount > 0
          ? `Some pollutants have no reading. They are marked “Not reported” in the breakdown and are not used in this AQI.`
          : 'All reported pollutants are included. The overall AQI uses the highest pollutant sub-index.'}
      </p>
    </section>
  );
}
