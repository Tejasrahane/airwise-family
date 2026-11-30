# Challenge 06: Urban Air Quality Assistant

AirWise Family is a static web assistant that helps Indian households understand indicative current air quality and turn it into a practical, prioritized daily plan. It combines Open-Meteo/CAMS pollutant data, CPCB-style AQI calculations, and local deterministic guidance tailored to household vulnerabilities, commuting, and cooking fuel—without accounts, a backend, API keys, or hosted AI.

## User flow

1. Search for an Indian city and select a result from the curated catalog or Open-Meteo geocoding.
2. View the city's indicative AQI, written band, dominant pollutant, observation time, source, and pollutant-by-pollutant concentrations and sub-indices.
3. Set household vulnerabilities (children, older adults, or respiratory conditions), usual commute, and cooking fuel.
4. Follow the plan from the highest-priority action downward, checking off completed actions as you go.

## Features

- Live current pollutant data from Open-Meteo, with CAMS model-data attribution.
- A curated catalog of ten major Indian cities, plus geocoded search with Indian results prioritized.
- Clearly labeled representative fallback values when live data cannot be loaded.
- Local, deterministic household guidance; no hosted AI or generated medical advice.
- Saved selected city, household profile, checklist progress, and a guidance-scoped plan signature in the browser.
- Responsive layouts and an accessible, keyboard-operable interface.

## Architecture and project structure

This is a static Vite + React + TypeScript single-page application. The browser calls Open-Meteo directly and calculates AQI and guidance locally. There is no application backend, database, authentication service, or API-key configuration.

```text
.
├── index.html                  # Vite entry document
├── package.json                # Scripts and dependencies
├── vite.config.ts              # Vite and Vitest configuration
├── public/
│   └── favicon.svg             # Original window/air motif
└── src/
    ├── main.tsx                # React entry point
    ├── App.tsx                 # State integration and user flow
    ├── types.ts                # Shared data contracts
    ├── styles.css              # Responsive UI, palette, and motion preferences
    ├── data/
    │   └── cities.ts           # Curated Indian city catalog
    ├── lib/
    │   ├── aqi.ts              # CPCB-style AQI calculation
    │   ├── airQuality.ts       # Open-Meteo API, geocoding, and fallback
    │   └── guidance.ts         # Deterministic prioritized action plan
    ├── hooks/
    │   └── useLocalStorage.ts  # Validated browser persistence
    ├── components/             # Search, summary, profile, pollutant, and plan UI
    └── test/
        └── setup.ts            # Vitest and Testing Library setup
```

AQI calculation, API/fallback handling, guidance, storage, and UI are separate modules. `App.tsx` connects them: it loads data for the selected city, derives the AQI and plan, and keeps the four persisted state values in sync.

## Local setup

Node.js 24 is recommended. From the project directory:

```bash
npm install
npm run dev

# In a second terminal while the dev server is running:
npm test
npm run build

# Serve the production build locally:
npm run preview
```

Vite prints the local development or preview address in the terminal.

## Data sources and attribution

- [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api): current pollutant concentrations. Open-Meteo's air-quality offering uses pollutant modelling from the [Copernicus Atmosphere Monitoring Service (CAMS)](https://www.copernicus.eu/en/cams).
- [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api): city-name search, coordinates, region, and country information.
- [CPCB National Air Quality Index](https://cpcb.nic.in/National-Air-Quality-Index/): official AQI bands and the National AQI framework.
- [AQI breakpoint reference](https://ies.gov.in/arthapedia/concept/national-air-quality-index): published concentration-band breakpoints used as the calculation reference.

## AQI methodology

Current concentrations for PM2.5, PM10, nitrogen dioxide, ozone, carbon monoxide, sulphur dioxide, and ammonia are converted into pollutant sub-indices using published band breakpoints. The overall indicative AQI is the maximum available sub-index.

- Carbon monoxide is converted from µg/m³ to mg/m³ by dividing by 1,000 before sub-index calculation; the pollutant breakdown continues to show the source concentration unit.
- Within each finite concentration band, the index is linearly interpolated between the published lower and upper index values, then rounded to the nearest integer.
- The open-ended Severe ranges have no finite upper concentration, so numeric AQI values and pollutant sub-indices are conservatively capped at 500. The interface displays **500+** only when the overall severe numeric AQI is exactly 500; the severe methodology message likewise uses **CPCB AQI 500+**.
- Missing, negative, or non-finite readings are excluded rather than treated as zero.

**This is not official CPCB 24-hour AQI.** Open-Meteo current values are modelled current concentrations, not official 24-hour averages from CPCB monitoring stations. The result is an indicative CPCB-style estimate and can differ from official station readings.

## Fallback behavior

A complete set of representative sample values is shown while live data loads and remains visible if the request fails, times out, or returns unusable data. This includes responses whose observation is more than three hours old, more than five minutes in the future, missing required metadata, or from a different city. The interface labels the fallback **“Representative sample — live data unavailable”**, labels its timestamp **“Sample generated”**, and states that the values are not measurements for the selected city. Live timestamps are labelled **“Observation time”**. A **Retry live data** action is available after loading finishes in sample mode.

Live responses are accepted only when their coordinates are finite and within `0.25` degrees of the selected city in both latitude and longitude, allowing for API grid snapping. The response timezone must be a recognized IANA timezone, and `utc_offset_seconds` must be a safe integer from `-43,200` to `50,400` (UTC−12 to UTC+14) that matches the timezone's offset at the observation instant. `current.time` is parsed as `YYYY-MM-DDTHH:mm` with optional seconds; its epoch is calculated as `Date.UTC(parts) - utc_offset_seconds * 1000` so the API's local wall-clock time and UTC offset are interpreted consistently. Invalid coordinates, offset, timezone, calendar values, or timestamp formats are rejected.

Live data is refreshed every 15 minutes and whenever the tab becomes visible. Request cleanup aborts superseded or stale requests so a delayed response cannot replace newer city data.

## Household guidance and saved progress

Household vulnerabilities produce one accessible **“Extra care for your household”** aside before the action list. Its caution text is not repeated in, or included in the accessible name of, every action checkbox.

Completed action IDs are scoped to the current guidance through the persisted `airwise:plan-signature` string. The signature deterministically includes each ordered action's `id`, `category`, `title`, `description`, `reason`, and `priority`. A mismatch clears stale completion and stores the new signature; a match retains completion while still deduplicating and pruning IDs that are no longer in the plan. AQI-driven, commute, or cooking-fuel guidance changes therefore reset stale completion, while identical guidance retains it. Vulnerability flags are outside the actions and signature, so changing only those flags need not clear completion.

## Privacy

The selected city, household profile, completed action IDs, and guidance signature are stored only in this browser's `localStorage`, under `airwise:selected-city`, `airwise:household-profile`, `airwise:completed-actions`, and `airwise:plan-signature`. Stored values are validated before use; if browser storage is unavailable, the interface explains that persistence is conditional. There are no accounts, analytics, tracking scripts, or server-side storage.

The browser contacts Open-Meteo directly for air-quality and geocoding data; city search queries or the selected city's coordinates are included in those API requests as needed. The app also requests Google Fonts CSS from `fonts.googleapis.com` and font files from `fonts.gstatic.com`.

## Accessibility

- Semantic header, navigation, main, section, form, table, aside, and footer landmarks, plus a skip link.
- Labeled controls and fieldsets, an ARIA combobox/listbox for city search, and Arrow Up/Down, Enter, and Escape keyboard support.
- Visible keyboard focus styles.
- A written overall AQI band, numeric pollutant sub-indices, and missing-reading labels (such as “Not available” and “Not reported”), plus loading/error messages and checklist progress instead of relying on color alone; dynamic status uses polite live regions.
- Responsive desktop, tablet, and mobile layouts.
- Animation and smooth scrolling respect `prefers-reduced-motion`.

## Testing

The Vitest + Testing Library suite covers:

- **Unit logic:** AQI breakpoints, interpolation, CO conversion, missing readings, saturation labeling, maximum sub-index selection, guidance priorities and cautions, geocoding/API validation, freshness, future skew, location tolerance, timezone/offset consistency, timeouts, refresh scheduling, fallback, plan signatures, and storage validation.
- **Components:** keyboard city search, delayed-response dismissal, AQI source/time labels, saturated severe labeling, pollutant table, household form, the single household-caution region, checklist interactions, live/sample status, navigation, and attribution.
- **Integration:** live loading, fallback and retry, city selection, profile-driven guidance, guidance-scoped persistence across remounts, checklist reset/pruning, malformed stored data, and stale-request cancellation.

Current verified result: **258 tests passed across 11 test files**.

```bash
npm test
npm run build
```

## Live deployment

The production app is deployed as a public static site on Vercel with no login requirement:

**https://airwise-family.vercel.app/**

- **Previous public deployment:** https://airwise-family-8wmxw7k864b.qoder.website/
- **Public repository:** https://github.com/Tejasrahane/airwise-family
- **Demo video:** https://github.com/Tejasrahane/airwise-family/releases/download/demo-v1/airwise-demo.mp4
- **LinkedIn project post:** https://lnkd.in/p/gVxxsN5b

## Static deployment

### Vercel

1. Import the repository into Vercel.
2. Select **Vite** as the framework preset.
3. Set build command to `npm run build` and output directory to `dist`.
4. Add no environment variables or secrets.
5. Deploy as a public site without a login wall or deployment-access restriction.

### Netlify

1. Create a new site from the Git repository.
2. Select **Vite** when prompted, or configure the settings manually.
3. Set build command to `npm run build` and publish/output directory to `dist`.
4. Add no environment variables or secrets.
5. Deploy with public access and no password or login wall.

The current single-page app uses anchor navigation, so neither host needs backend functions or SPA rewrite rules.

## Submission checklist

- [x] The live URL loads without requiring a login.
- [x] The repository is accessible to reviewers.
- [x] This README explains how to install, run, test, build, and deploy the project.
- [x] Run `npm test` and `npm run build` and confirm both pass.
- [x] Verify the representative fallback label and live-data retry.
- [x] Verify the mobile layout and complete the keyboard flow.

## Limitations and health disclaimer

This tool provides indicative information, not official monitoring or medical advice. Model coverage, pollutant availability, update timing, and spatial resolution can differ from local conditions and CPCB station measurements. Representative fallback values are examples only.

Follow local official advisories and official station measurements when available. For symptoms, existing conditions, or a personal action plan, consult a qualified clinician; do not delay urgent care based on this app.
