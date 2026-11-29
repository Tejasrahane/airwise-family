import type { DataMode } from '../types';

interface StatusBannerProps {
  mode: DataMode;
  message?: string;
  onRetry?: () => void;
  isLoading?: boolean;
}

const SAMPLE_MESSAGE =
  'These representative values make the full plan visible. They are not measurements for the selected city.';
const LIVE_MESSAGE =
  'Showing the latest available Open-Meteo air-quality data and CAMS pollutant modelling.';
const LOADING_MESSAGE =
  'Fetching the latest available air-quality readings for your selected city.';

export function StatusBanner({
  mode,
  message,
  onRetry,
  isLoading = false,
}: StatusBannerProps) {
  const isSample = mode === 'sample';

  return (
    <div
      className={`status-banner status-banner--${mode}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="status-banner__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          {isSample ? (
            <>
              <path d="M12 3 2.8 19h18.4L12 3Z" />
              <path d="M12 9v5" />
              <path d="M12 17h.01" />
            </>
          ) : (
            <>
              <path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5" />
              <path d="M20 3v5.5h-5.5" />
              <path d="M20 12a8 8 0 0 1-13.7 5.7L4 15.5" />
              <path d="M4 21v-5.5h5.5" />
            </>
          )}
        </svg>
      </span>
      <div className="status-banner__copy">
        <strong>
          {isLoading
            ? 'Refreshing live air data…'
            : isSample
              ? 'Representative sample — live data unavailable'
              : 'Live air data'}
        </strong>
        <p>{isLoading ? LOADING_MESSAGE : message ?? (isSample ? SAMPLE_MESSAGE : LIVE_MESSAGE)}</p>
      </div>
      {onRetry && !isLoading ? (
        <button className="button button--small" type="button" onClick={onRetry}>
          Retry live data
        </button>
      ) : null}
    </div>
  );
}
