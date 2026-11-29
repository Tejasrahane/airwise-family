import type { DataMode } from '../types';

export function Footer({ mode }: { mode: DataMode }) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <p className="footer-brand">AirWise Family</p>
            <p className="footer-tagline">Clearer air decisions for Indian homes through winter smog.</p>
          </div>
          <div>
            <h2>Data &amp; method</h2>
            {mode === 'live' ? (
              <p>
                Air-quality data from{' '}
                <a href="https://open-meteo.com/">Open-Meteo</a>, with pollutant modelling from the{' '}
                <a href="https://www.copernicus.eu/en/cams">Copernicus Atmosphere Monitoring Service</a> (CAMS).
              </p>
            ) : null}
            <p>
              CPCB-style methodology: pollutant concentrations are mapped to sub-index bands, and the highest available sub-index becomes the overall AQI.
            </p>
          </div>
          <div>
            <h2>Use with care</h2>
            <p>
              This AQI is indicative, not an official CPCB reading. Follow local official advisories and station measurements when available.
            </p>
            <p>
              General household information only, not medical advice. For symptoms or a personal action plan, speak with a qualified clinician.
            </p>
          </div>
        </div>
        <div className="footer-bottom">
          <p>
            {mode === 'sample'
              ? 'Representative sample data is not a measurement for your selected city.'
              : 'Modelled data may differ from official station measurements.'}
          </p>
          <a href="#top">Back to top</a>
        </div>
      </div>
    </footer>
  );
}
