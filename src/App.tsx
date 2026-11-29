import { useEffect, useMemo, useState } from 'react';
import { ActionPlan } from './components/ActionPlan';
import { AqiSummary } from './components/AqiSummary';
import { CitySearch } from './components/CitySearch';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HouseholdProfileForm } from './components/HouseholdProfileForm';
import { PollutantBreakdown } from './components/PollutantBreakdown';
import { StatusBanner } from './components/StatusBanner';
import { DEFAULT_CITY } from './data/cities';
import { useLocalStorage } from './hooks/useLocalStorage';
import { calculateAqi } from './lib/aqi';
import { getFallbackResult, loadAirQuality } from './lib/airQuality';
import { buildGuidance, buildHouseholdCautions, DEFAULT_HOUSEHOLD_PROFILE } from './lib/guidance';
import type { AirQualityResult, City, HouseholdProfile } from './types';

const CITY_STORAGE_KEY = 'airwise:selected-city';
const HOUSEHOLD_STORAGE_KEY = 'airwise:household-profile';
const COMPLETED_STORAGE_KEY = 'airwise:completed-actions';
const PLAN_SIGNATURE_STORAGE_KEY = 'airwise:plan-signature';
const LIVE_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const COMMUTE_MODES: readonly HouseholdProfile['commute'][] = [
  'walk',
  'cycle',
  'public',
  'car',
  'bike',
];
const COOKING_FUELS: readonly HouseholdProfile['cookingFuel'][] = [
  'electric',
  'lpg',
  'png',
  'biomass',
  'other',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCity(value: unknown): value is City {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === 'string' &&
    value.id.trim() !== '' &&
    typeof value.name === 'string' &&
    value.name.trim() !== '' &&
    typeof value.country === 'string' &&
    value.country.trim() !== '' &&
    (value.admin1 === undefined || typeof value.admin1 === 'string') &&
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

function isHouseholdProfile(value: unknown): value is HouseholdProfile {
  if (!isRecord(value)) return false;

  return (
    typeof value.children === 'boolean' &&
    typeof value.olderAdults === 'boolean' &&
    typeof value.respiratory === 'boolean' &&
    COMMUTE_MODES.includes(value.commute as HouseholdProfile['commute']) &&
    COOKING_FUELS.includes(value.cookingFuel as HouseholdProfile['cookingFuel'])
  );
}

function isCompletedActionIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string');
}

function isPlanSignature(value: unknown): value is string {
  return typeof value === 'string';
}

export default function App() {
  const [city, setCity] = useLocalStorage(CITY_STORAGE_KEY, DEFAULT_CITY, isCity);
  const [household, setHousehold] = useLocalStorage(
    HOUSEHOLD_STORAGE_KEY,
    DEFAULT_HOUSEHOLD_PROFILE,
    isHouseholdProfile,
  );
  const [completedIds, setCompletedIds] = useLocalStorage<string[]>(
    COMPLETED_STORAGE_KEY,
    [],
    isCompletedActionIds,
  );
  const [savedPlanSignature, setSavedPlanSignature] = useLocalStorage<string>(
    PLAN_SIGNATURE_STORAGE_KEY,
    '',
    isPlanSignature,
  );
  const [cityQuery, setCityQuery] = useState(city.name);
  const [result, setResult] = useState<AirQualityResult>(() => getFallbackResult(city));
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRefreshCount((count) => count + 1);
    }, LIVE_REFRESH_INTERVAL_MS);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        setRefreshCount((count) => count + 1);
      }
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);
    setResult(getFallbackResult(city));

    async function requestLiveData() {
      try {
        const nextResult = await loadAirQuality(city, controller.signal);
        if (controller.signal.aborted) return;
        setResult(nextResult);
        setIsLoading(false);
      } catch {
        if (controller.signal.aborted) return;
        setResult(getFallbackResult(city));
        setErrorMessage('Live air data could not be loaded. Please try again.');
        setIsLoading(false);
      }
    }

    void requestLiveData();
    return () => controller.abort();
  }, [city, retryCount, refreshCount]);

  const aqi = useMemo(() => calculateAqi(result.readings), [result.readings]);
  const actions = useMemo(
    () => buildGuidance(aqi.band, aqi.dominantPollutant, household),
    [aqi.band, aqi.dominantPollutant, household],
  );
  const planSignature = useMemo(
    () => JSON.stringify(actions.map((action) => ({
      id: action.id,
      category: action.category,
      title: action.title,
      description: action.description,
      reason: action.reason,
      priority: action.priority,
    }))),
    [actions],
  );
  const householdCautions = useMemo(
    () => buildHouseholdCautions(aqi.band, household),
    [aqi.band, household],
  );
  const completedActions = useMemo(() => new Set(completedIds), [completedIds]);

  useEffect(() => {
    if (isLoading) return;

    if (savedPlanSignature !== planSignature) {
      setCompletedIds([]);
      setSavedPlanSignature(planSignature);
      return;
    }

    const currentActionIds = new Set(actions.map((action) => action.id));
    const nextIds = [...new Set(completedIds)].filter((id) => currentActionIds.has(id));
    if (nextIds.length !== completedIds.length) {
      setCompletedIds(nextIds);
    }
  }, [
    actions,
    completedIds,
    isLoading,
    planSignature,
    savedPlanSignature,
    setCompletedIds,
    setSavedPlanSignature,
  ]);

  function selectCity(nextCity: City) {
    setCity(nextCity);
    setCityQuery(nextCity.name);
  }

  function toggleAction(id: string) {
    setCompletedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return [...next];
    });
  }

  const statusMessage = errorMessage
    ? `${errorMessage} ${result.message ?? ''}`
    : result.message;

  return (
    <div className="app-shell" id="top">
      <a className="skip-link" href="#main-content">Skip to today’s air</a>
      <Header />

      <main id="main-content" tabIndex={-1}>
        <div className="container preview-status">
          <StatusBanner
            mode={result.mode}
            message={statusMessage}
            onRetry={result.mode === 'sample' ? () => setRetryCount((count) => count + 1) : undefined}
            isLoading={isLoading}
          />
        </div>

        <section className="container hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <p className="eyebrow"><span aria-hidden="true" /> A calmer way through winter smog</p>
            <h1 id="page-title">Breathe easier,<br />{' '}<span>together.</span></h1>
            <p className="hero-copy__intro">
              See what’s in the air, understand who needs extra care, and leave with a practical plan for home.
            </p>
            <CitySearch
              value={cityQuery}
              onQueryChange={setCityQuery}
              onSelect={selectCity}
              selectedCity={city}
            />
            <a className="text-link" href="#today-plan">
              Go to today’s plan <span aria-hidden="true">↓</span>
            </a>
          </div>
          <AqiSummary result={result} aqi={aqi} />
        </section>

        <section className="container household-section" id="household" aria-labelledby="household-title">
          <div className="household-intro">
            <p className="eyebrow">Your household</p>
            <h2 id="household-title">Make the plan fit your home.</h2>
            <p className="section-copy">A little context turns general advice into a routine your family can actually follow.</p>
            <HouseholdProfileForm value={household} onChange={setHousehold} />
          </div>
          <div className="pollutant-panel">
            <p className="eyebrow">The details</p>
            <h2>Know what’s in the air.</h2>
            <p className="section-copy">Concentrations show how much is present. Sub-indices put each pollutant on a comparable AQI scale.</p>
            <PollutantBreakdown readings={result.readings} subIndices={aqi.subIndices} />
          </div>
        </section>

        <ActionPlan
          actions={actions}
          completedIds={completedActions}
          householdCautions={householdCautions}
          onToggle={toggleAction}
          onReset={() => setCompletedIds([])}
        />
      </main>

      <Footer mode={result.mode} />
    </div>
  );
}
