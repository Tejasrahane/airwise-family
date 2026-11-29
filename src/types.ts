export type PollutantKey =
  | 'pm2_5'
  | 'pm10'
  | 'nitrogen_dioxide'
  | 'ozone'
  | 'carbon_monoxide'
  | 'sulphur_dioxide'
  | 'ammonia';

/** Pollutant concentrations in µg/m³. */
export type PollutantReadings = Record<PollutantKey, number | null>;

export type AqiBand =
  | 'good'
  | 'satisfactory'
  | 'moderate'
  | 'poor'
  | 'very-poor'
  | 'severe'
  | 'unknown';

export interface AqiResult {
  value: number | null;
  band: AqiBand;
  dominantPollutant: PollutantKey | null;
  subIndices: Partial<Record<PollutantKey, number>>;
  message: string;
}

export interface City {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
}

export type DataMode = 'live' | 'sample';

export interface AirQualityResult {
  city: City;
  readings: PollutantReadings;
  observedAt: string;
  timezone: string;
  source: 'open-meteo' | 'sample';
  mode: DataMode;
  message?: string;
}

export type CommuteMode = 'walk' | 'cycle' | 'public' | 'car' | 'bike';

export type CookingFuel = 'electric' | 'lpg' | 'png' | 'biomass' | 'other';

export interface HouseholdProfile {
  children: boolean;
  olderAdults: boolean;
  respiratory: boolean;
  commute: CommuteMode;
  cookingFuel: CookingFuel;
}

export interface GuidanceAction {
  id: string;
  category: 'outdoor' | 'commute' | 'indoor' | 'cooking' | 'emissions';
  title: string;
  description: string;
  reason: string;
  priority: number;
}
