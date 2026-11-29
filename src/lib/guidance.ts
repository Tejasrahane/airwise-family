import type {
  AqiBand,
  GuidanceAction,
  HouseholdProfile,
  PollutantKey,
} from '../types';

export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  children: false,
  olderAdults: false,
  respiratory: false,
  commute: 'public',
  cookingFuel: 'lpg',
};

const URGENCY: Record<AqiBand, number> = {
  good: 8,
  satisfactory: 7,
  moderate: 6,
  poor: 4,
  'very-poor': 3,
  severe: 2,
  unknown: 5,
};

function action(
  id: string,
  category: GuidanceAction['category'],
  title: string,
  description: string,
  reason: string,
  priority: number,
): GuidanceAction {
  return { id, category, title, description, reason, priority };
}

export function buildHouseholdCautions(
  band: AqiBand,
  profile: HouseholdProfile,
): string[] {
  const cautions: string[] = [];
  if (profile.children) {
    const indoorAdvice = band === 'poor' || band === 'very-poor' || band === 'severe'
      ? 'Children should stay indoors during poor or worse conditions'
      : 'Children should stay indoors when outdoor air is polluted';
    cautions.push(`${indoorAdvice} and must not rely on an ill-fitting adult N95 or KN95.`);
  }
  if (profile.olderAdults) {
    cautions.push('Older adults should minimize outdoor exposure.');
  }
  if (profile.respiratory) {
    cautions.push("People with respiratory conditions should follow their clinician's action plan.");
  }
  return cautions;
}

function outdoorActivity(band: AqiBand, priority: number): GuidanceAction {
  switch (band) {
    case 'good':
      return action(
        'outdoor-activity',
        'outdoor',
        'Enjoy outdoor activity',
        'Air quality is generally suitable for outdoor play, walks, and exercise.',
        'Fresh-air activity supports wellbeing when pollution levels are low.',
        priority,
      );
    case 'satisfactory':
      return action(
        'outdoor-activity',
        'outdoor',
        'Keep outdoor activity comfortable',
        'Most people can continue outdoor activity; choose comfortable routes and an easy pace if needed.',
        'Moderate activity is usually suitable, while an easier pace limits deep breathing.',
        priority,
      );
    case 'moderate':
      return action(
        'outdoor-activity',
        'outdoor',
        'Shorten strenuous outdoor activity',
        'Shorten hard exercise, shift it to a cleaner time, or choose an easier pace. Keep away from busy roads.',
        'Harder breathing draws pollutants deeper into the lungs, and roadside exhaust adds exposure.',
        priority,
      );
    case 'poor':
      return action(
        'outdoor-activity',
        'outdoor',
        'Limit outdoor exertion',
        'Limit strenuous activity and keep necessary outdoor trips short. Avoid busy roads and move workouts indoors when possible.',
        'Reducing time and effort lowers the amount of polluted air reaching your lungs.',
        priority,
      );
    case 'very-poor':
      return action(
        'outdoor-activity',
        'outdoor',
        'Move exercise indoors',
        'Move exercise and long outdoor play indoors. If going out is unavoidable, keep it brief and avoid busy roads.',
        'Indoor exercise avoids prolonged exposure while very poor outdoor air can irritate lungs and heart.',
        priority,
      );
    case 'severe':
      return action(
        'outdoor-activity',
        'outdoor',
        'Avoid non-essential outdoor exertion',
        'Move exercise indoors and avoid non-essential outdoor exertion. Postpone outdoor play, running, and workouts; keep any essential trip brief.',
        'Severe pollution can affect breathing and circulation, so avoiding exertion reduces health risk.',
        priority,
      );
    case 'unknown':
      return action(
        'outdoor-activity',
        'outdoor',
        'Use caution while AQI is unavailable',
        'Live AQI is unavailable, so this is not a risk rating. Retry live data; meanwhile keep activity gentle, choose lower-traffic places, and stop outdoor exertion if smoke or irritation appears.',
        'Without a current reading, limiting exposure is a cautious step. Follow local official advisories.',
        priority,
      );
  }
}

function outdoorMask(priority: number): GuidanceAction {
  return action(
    'outdoor-mask',
    'outdoor',
    'Wear a well-fitting N95 or KN95 outside',
    'When going out is unavoidable, wear a well-fitting N95 or KN95 and keep the trip short. It reduces particle exposure but does not protect against gases.',
    'A close-fitting respirator filters fine particles that can reach deep into the lungs.',
    priority,
  );
}

function commutePlan(band: AqiBand, profile: HouseholdProfile, priority: number): GuidanceAction {
  const mode = profile.commute;
  const activeMode = mode === 'walk' ? 'walking' : 'cycling';
  let title = 'Choose a lower-exposure commute';
  let description: string;

  if (mode === 'walk' || mode === 'cycle') {
    switch (band) {
      case 'good':
      case 'satisfactory':
        description = `${activeMode === 'walking' ? 'Walking' : 'Cycling'} is a lower-emission choice when conditions allow; choose a comfortable, low-traffic route.`;
        break;
      case 'moderate':
        description = `Shift ${activeMode} to a cleaner time or lighter-traffic route, avoid busy roads, and use an easier pace for hard efforts.`;
        break;
      case 'poor':
        description = `Reduce time and effort on necessary ${activeMode} trips, avoid busy roads, and travel when traffic is lighter if possible.`;
        break;
      case 'very-poor':
        description = `Postpone ${activeMode} trips where possible. If travel is unavoidable, keep it short, avoid traffic, and do not push the pace.`;
        break;
      case 'severe':
        description = `Avoid non-essential ${activeMode} trips. For essential travel, choose the shortest low-traffic route and keep exertion minimal.`;
        break;
      case 'unknown':
        description = `For necessary ${activeMode}, choose a low-traffic route and a gentle pace. Retry live data before longer or harder trips.`;
        break;
    }
  } else if (mode === 'public') {
    title = 'Wait away from traffic';
    switch (band) {
      case 'good':
      case 'satisfactory':
        description = 'Public transport can reduce per-person emissions; wait away from traffic where possible.';
        break;
      case 'moderate':
        description = 'Wait away from traffic, avoid busy roads around stops, and choose less crowded entrances when practical.';
        break;
      case 'poor':
        description = 'Minimize waiting beside traffic, avoid busy stops, and keep necessary public transport journeys short.';
        break;
      case 'very-poor':
        description = 'Limit public transport waits and wait away from traffic; keep journeys essential and avoid busy stops.';
        break;
      case 'severe':
        description = 'Avoid unnecessary public transport trips. When travel is essential, wait away from traffic and minimize time at busy stops.';
        break;
      case 'unknown':
        description = 'Wait away from traffic and retry live data before longer public transport journeys.';
        break;
    }
  } else {
    const vehicle = mode === 'car' ? 'car' : 'motorbike';
    title = `Reduce ${vehicle} exhaust`;
    switch (band) {
      case 'good':
      case 'satisfactory':
        description = `For necessary ${vehicle} trips, avoid idling by switching off the engine when stopped, and combine trips to cut exhaust.`;
        break;
      case 'moderate':
        description = `Avoid busy roads in the ${vehicle} where possible. Avoid idling and combine trips to reduce exhaust.`;
        break;
      case 'poor':
        description = `Keep ${vehicle} trips necessary and short, avoid idling, and combine trips. Keep windows closed and use recirculation around traffic.`;
        break;
      case 'very-poor':
      case 'severe':
        description = `Limit ${vehicle} trips to essential journeys. Avoid idling, combine trips, and keep windows closed with recirculation in traffic.`;
        break;
      case 'unknown':
        description = `For necessary ${vehicle} trips, avoid idling and combine trips; retry live data before setting out.`;
        break;
    }
  }

  return action(
    'commute-plan',
    'commute',
    title,
    description,
    'Lower traffic exposure protects breathing, while fewer trips and less idling reduce exhaust emissions.',
    priority,
  );
}

function indoorVentilation(band: AqiBand, priority: number): GuidanceAction {
  switch (band) {
    case 'good':
    case 'satisfactory':
      return action(
        'indoor-ventilation',
        'indoor',
        'Open windows for fresh air',
        'Open windows when outdoor air is comfortable to dilute indoor pollution and cooking fumes.',
        'Fresh-air exchange removes pollutants that can build up indoors.',
        priority,
      );
    case 'moderate':
      return action(
        'indoor-ventilation',
        'indoor',
        'Ventilate selectively',
        'Ventilate when outdoor air is clearer or traffic is lighter; close windows if smoke or exhaust drifts in.',
        'Selective ventilation brings in fresh air without drawing in traffic pollution.',
        priority,
      );
    case 'poor':
      return action(
        'indoor-ventilation',
        'indoor',
        'Keep windows closed during poor outdoor air',
        'Keep windows closed when outdoor air is polluted or smoky. Ventilate briefly only when conditions improve.',
        'Closing windows keeps outdoor particles and gases from accumulating inside.',
        priority,
      );
    case 'very-poor':
    case 'severe':
      return action(
        'indoor-ventilation',
        'indoor',
        'Keep windows closed',
        'Keep windows closed during polluted periods. Open them briefly only if outdoor conditions clearly improve.',
        'A closed indoor space can reduce exposure to polluted outdoor air.',
        priority,
      );
    case 'unknown':
      return action(
        'indoor-ventilation',
        'indoor',
        'Ventilate cautiously while data is unavailable',
        'Use fresh air when it seems clear, but close windows if smoke or exhaust enters; retry live data before prolonged ventilation.',
        'Matching ventilation to current conditions avoids bringing obvious pollution indoors.',
        priority,
      );
  }
}

function indoorFiltration(priority: number): GuidanceAction {
  return action(
    'indoor-filtration',
    'indoor',
    'Use HEPA filtration if available',
    'Run a HEPA air purifier in a frequently used room if you have one; keep doors to cleaner rooms closed where practical.',
    'HEPA filters capture fine particles that can reach deep into the lungs.',
    priority,
  );
}

function smokeFreeIndoors(priority: number): GuidanceAction {
  return action(
    'indoor-smoke',
    'indoor',
    'Keep indoor air smoke-free',
    'Avoid indoor smoking, incense, mosquito coils, and other smoke-producing products; use safer alternatives.',
    'Indoor smoke adds fine particles and irritants, increasing the burden on lungs and heart.',
    priority,
  );
}

function mechanicalVentilationAdvice(
  band: AqiBand,
  activity: 'cooking' | 'cleaning',
): string | null {
  if (band === 'poor' || band === 'very-poor' || band === 'severe') {
    return `Use a mechanical kitchen exhaust or ventilation system that vents outdoors while ${activity}. Use fresh-air ventilation only when outdoor air is acceptable or has clearly improved.`;
  }
  return null;
}

function cookingVentilation(
  fuel: HouseholdProfile['cookingFuel'],
  band: AqiBand,
  priority: number,
): GuidanceAction {
  const ventilation = mechanicalVentilationAdvice(band, 'cooking');

  switch (fuel) {
    case 'biomass':
      return action(
        'cooking-ventilation',
        'cooking',
        ventilation ? 'Use mechanical exhaust for biomass cooking' : 'Vent biomass cooking outdoors',
        ventilation
          ? `${ventilation} Avoid biomass smoke indoors and keep children away from it; move cooking outdoors only when outdoor air is acceptable or has clearly improved.`
          : 'Move cooking outdoors or use a functioning chimney or exhaust that vents outdoors; keep children away from smoke.',
        'Solid-fuel smoke contains fine particles and irritants that harm indoor air.',
        priority,
      );
    case 'lpg':
    case 'png':
      return action(
        'cooking-ventilation',
        'cooking',
        'Vent combustion fumes outdoors',
        ventilation
          ? `${ventilation} Never use an unvented ${fuel.toUpperCase()} stove for heating.`
          : `Use a kitchen chimney or exhaust vented outdoors while cooking with ${fuel.toUpperCase()}; never use an unvented stove for heating.`,
        'Combustion produces pollutants and moisture that can accumulate indoors without ventilation.',
        priority,
      );
    case 'electric':
      return action(
        'cooking-ventilation',
        'cooking',
        ventilation ? 'Use mechanical kitchen exhaust when cooking' : 'Air the kitchen briefly after cooking',
        ventilation
          ? `Electric cooking avoids fuel smoke at the stove. ${ventilation}`
          : 'Electric cooking avoids fuel smoke at the stove; ventilate briefly during and after cooking to clear food fumes and moisture.',
        ventilation
          ? 'Mechanical extraction removes cooking fumes and moisture without drawing polluted outdoor air indoors.'
          : 'Short fresh-air breaks remove cooking fumes and moisture without adding combustion pollution.',
        priority,
      );
    case 'other':
      return action(
        'cooking-ventilation',
        'cooking',
        'Check and ventilate other cooking fuels',
        ventilation
          ? `${ventilation} Follow appliance instructions and check for safe exhaust for other cooking fuels.`
          : 'For other fuels, follow appliance instructions, check for safe exhaust, and ventilate cooking fumes outdoors.',
        'Unknown fuels may release combustion pollutants, so checking and venting protects indoor air.',
        priority,
      );
  }
}

function switchFromBiomass(priority: number): GuidanceAction {
  return action(
    'cooking-fuel-switch',
    'cooking',
    'Switch away from solid fuel',
    'Switch from biomass, wood, dung, or crop residue to cleaner LPG, PNG, or electric cooking as soon as practical.',
    'Cleaner fuels reduce household smoke, health-damaging particles, and climate-warming emissions.',
    priority,
  );
}

function lowEmissionRoutine(priority: number): GuidanceAction {
  return action(
    'emissions-routine',
    'emissions',
    'Choose one lower-emission routine',
    'Combine errands into fewer trips, share rides, or walk or cycle short routes when conditions allow; avoid unnecessary driving.',
    'Fewer fuel-burning trips reduce exhaust and climate-warming emissions.',
    priority,
  );
}

function pollutantAction(
  pollutant: PollutantKey,
  band: AqiBand,
  priority: number,
): GuidanceAction {
  switch (pollutant) {
    case 'pm2_5':
    case 'pm10':
      return action(
        'pollutant-particulate',
        'indoor',
        'Damp-clean dust and filter particles',
        'Use a damp cloth or mop for dusty surfaces and a HEPA-filter vacuum if available. Outside, use a well-fitting N95 or KN95 when pollution is high or masks are advised.',
        'Fine particles can stay airborne and penetrate deep into the lungs; damp cleaning avoids stirring dust back up.',
        priority,
      );
    case 'ozone':
      return action(
        'pollutant-ozone',
        'outdoor',
        'Avoid high-ozone hours',
        'Ozone often peaks on sunny afternoons. Shift outdoor activity to cooler morning or evening hours and check local hourly ozone guidance when available.',
        'Ozone can irritate airways and make breathing harder, especially during exercise.',
        priority,
      );
    case 'nitrogen_dioxide':
    case 'sulphur_dioxide':
    case 'carbon_monoxide':
      return action(
        'pollutant-combustion-gases',
        'commute',
        'Avoid exhaust and check fuel appliances',
        `Stay away from traffic, idling vehicles, and combustion hotspots. Have fuel-burning stoves, heaters, and boilers checked and serviced.${pollutant === 'carbon_monoxide' ? ' Never use a generator or charcoal grill indoors; if a carbon monoxide alarm sounds, leave for fresh air and get urgent help.' : ''}`,
        'These gases can harm breathing and circulation; N95 and KN95 masks do not protect against them.',
        priority,
      );
    case 'ammonia': {
      const ventilation = mechanicalVentilationAdvice(band, 'cleaning');
      return action(
        'pollutant-ammonia',
        'indoor',
        'Avoid ammonia-based cleaners',
        ventilation
          ? `Avoid ammonia-based cleaners and use unscented or lower-irritant alternatives. ${ventilation} Keep children away from strong fumes.`
          : 'Avoid ammonia-based cleaners and use unscented or lower-irritant alternatives. Ventilate while cleaning and keep children away from strong fumes.',
        ventilation
          ? 'Ammonia can irritate eyes and airways; reducing the source and venting fumes outdoors lowers exposure without drawing polluted air inside.'
          : 'Ammonia can irritate eyes and airways; reducing the source and adding fresh air lowers exposure.',
        priority,
      );
    }
  }
}

export function buildGuidance(
  aqi: AqiBand,
  dominantPollutant: PollutantKey | null,
  profile: HouseholdProfile,
): GuidanceAction[] {
  const urgency = URGENCY[aqi];
  const actions: GuidanceAction[] = [
    outdoorActivity(aqi, urgency),
    commutePlan(aqi, profile, urgency + 1),
    indoorVentilation(aqi, urgency + 1),
    smokeFreeIndoors(urgency + 2),
    cookingVentilation(profile.cookingFuel, aqi, urgency + 1),
    lowEmissionRoutine(10),
  ];

  if (aqi === 'poor' || aqi === 'very-poor' || aqi === 'severe' || aqi === 'unknown') {
    actions.push(indoorFiltration(Math.max(2, urgency)));
  }
  if (aqi === 'very-poor' || aqi === 'severe') {
    actions.push(outdoorMask(Math.max(2, urgency)));
  }
  if (profile.cookingFuel === 'biomass') {
    actions.push(switchFromBiomass(Math.max(2, urgency)));
  }
  if (dominantPollutant !== null) {
    actions.push(pollutantAction(dominantPollutant, aqi, Math.max(2, urgency)));
  }

  const deduplicated = new Map(actions.map((item) => [item.id, item]));
  return [...deduplicated.values()]
    .sort((left, right) => left.priority - right.priority);
}
