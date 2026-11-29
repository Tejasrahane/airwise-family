import { describe, expect, it } from 'vitest';
import type {
  AqiBand,
  GuidanceAction,
  HouseholdProfile,
  PollutantKey,
} from '../types';
import { buildGuidance, buildHouseholdCautions, DEFAULT_HOUSEHOLD_PROFILE } from './guidance';

const BASE_PROFILE: HouseholdProfile = {
  children: false,
  olderAdults: false,
  respiratory: false,
  commute: 'public',
  cookingFuel: 'lpg',
};

const BANDS: AqiBand[] = [
  'good',
  'satisfactory',
  'moderate',
  'poor',
  'very-poor',
  'severe',
  'unknown',
];
const COMMUTES: HouseholdProfile['commute'][] = ['walk', 'cycle', 'public', 'car', 'bike'];
const FUELS: HouseholdProfile['cookingFuel'][] = ['electric', 'lpg', 'png', 'biomass', 'other'];
const POLLUTANTS: Array<PollutantKey | null> = [
  null,
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'carbon_monoxide',
  'sulphur_dioxide',
  'ammonia',
];

function guidance(
  band: AqiBand,
  overrides: Partial<HouseholdProfile> = {},
  dominantPollutant: PollutantKey | null = null,
): GuidanceAction[] {
  return buildGuidance(band, dominantPollutant, { ...BASE_PROFILE, ...overrides });
}

function actionIn(
  actions: GuidanceAction[],
  category: GuidanceAction['category'],
): GuidanceAction {
  const action = actions.find((candidate) => candidate.category === category);
  if (!action) throw new Error(`Missing ${category} action`);
  return action;
}

function actionById(actions: GuidanceAction[], id: string): GuidanceAction {
  const action = actions.find((candidate) => candidate.id === id);
  if (!action) throw new Error(`Missing ${id} action`);
  return action;
}

function text(action: GuidanceAction): string {
  return `${action.title} ${action.description} ${action.reason}`;
}

function categoryText(
  actions: GuidanceAction[],
  category: GuidanceAction['category'],
): string {
  return actions
    .filter((action) => action.category === category)
    .map(text)
    .join(' ');
}

describe('guidance coverage and AQI escalation', () => {
  it('exports the requested cautious household defaults', () => {
    expect(DEFAULT_HOUSEHOLD_PROFILE).toEqual({
      children: false,
      olderAdults: false,
      respiratory: false,
      commute: 'public',
      cookingFuel: 'lpg',
    });
  });

  it.each(BANDS)('covers all five everyday categories for %s', (band) => {
    const actions = guidance(band);

    for (const category of ['outdoor', 'commute', 'indoor', 'cooking', 'emissions'] as const) {
      expect(actions.some((action) => action.category === category)).toBe(true);
    }
    for (const action of actions) {
      expect(action.id.trim()).not.toBe('');
      expect(action.title.trim()).not.toBe('');
      expect(action.description.trim()).not.toBe('');
      expect(action.reason.trim().length).toBeGreaterThan(15);
      expect(Number.isInteger(action.priority)).toBe(true);
      expect(action.priority).toBeGreaterThan(0);
    }
    expect(actions.length).toBeLessThanOrEqual(11);
  });

  it.each(['good', 'satisfactory'] as const)(
    'encourages outdoor activity and fresh-air ventilation for %s',
    (band) => {
      const actions = guidance(band);

      expect(categoryText(actions, 'outdoor')).toMatch(/enjoy|safe|suitable|normal/i);
      expect(categoryText(actions, 'indoor')).toMatch(/open (the )?windows|ventilat/i);
      expect(categoryText(actions, 'indoor')).toMatch(/fresh air/i);
    },
  );

  it('moderates strenuous activity, avoids busy roads, and ventilates selectively', () => {
    const actions = guidance('moderate');
    const outdoor = categoryText(actions, 'outdoor');
    const commute = categoryText(actions, 'commute');
    const indoor = categoryText(actions, 'indoor');

    expect(outdoor).toMatch(/shorten|reduce|shift/i);
    expect(outdoor).toMatch(/strenuous|hard exercise|intense/i);
    expect(commute).toMatch(/busy roads|high-traffic|heavy traffic/i);
    expect(indoor).toMatch(/ventilat|windows/i);
    expect(indoor).toMatch(/when|if|selective/i);
  });

  it('tightens outdoor activity and closes windows as conditions become poor', () => {
    const actions = guidance('poor');

    expect(categoryText(actions, 'outdoor')).toMatch(/limit|reduce|shorten/i);
    expect(categoryText(actions, 'outdoor')).toMatch(/strenuous|hard exercise|intense/i);
    expect(categoryText(actions, 'indoor')).toMatch(/close (the )?windows|keep (the )?windows closed/i);
  });

  it.each(['very-poor', 'severe'] as const)(
    'moves exercise indoors and requires a well-fitting N95/KN95 for unavoidable trips in %s',
    (band) => {
      const outdoor = categoryText(guidance(band), 'outdoor');

      expect(outdoor).toMatch(/(exercise|workout).*(indoors|inside)|indoors.*(exercise|workout)/i);
      expect(outdoor).toMatch(/well[- ]fitting (N95|KN95)|(N95|KN95).*well[- ]fitting/i);
      expect(outdoor).toMatch(/unavoidable|must go out|essential/i);
    },
  );

  it('advises against non-essential outdoor exertion in severe conditions', () => {
    const outdoor = categoryText(guidance('severe'), 'outdoor');

    expect(outdoor).toMatch(/non-essential.*(outdoor|exertion)|avoid.*non-essential/i);
    expect(outdoor).toMatch(/postpone|avoid/i);
  });

  it('raises the urgency of outdoor precautions as AQI worsens', () => {
    const outdoorPriority = (band: AqiBand) => actionIn(guidance(band), 'outdoor').priority;

    expect(outdoorPriority('poor')).toBeLessThan(outdoorPriority('moderate'));
    expect(outdoorPriority('very-poor')).toBeLessThanOrEqual(outdoorPriority('poor'));
    expect(outdoorPriority('severe')).toBeLessThanOrEqual(outdoorPriority('very-poor'));
  });

});

describe('household cautions', () => {
  it.each(BANDS)('does not change action text or priority for vulnerability flags in %s', (band) => {
    const standard = guidance(band, { cookingFuel: 'biomass' }, 'ammonia');

    for (const overrides of [
      { children: true },
      { olderAdults: true },
      { respiratory: true },
      { children: true, olderAdults: true, respiratory: true },
    ]) {
      expect(guidance(band, { cookingFuel: 'biomass', ...overrides }, 'ammonia')).toEqual(standard);
    }
  });

  it('returns no cautions when no vulnerable household groups are selected', () => {
    expect(buildHouseholdCautions('poor', BASE_PROFILE)).toEqual([]);
  });

  it.each([
    ['children', { children: true }, /children should stay indoors/i],
    ['older adults', { olderAdults: true }, /older adults should minimize outdoor exposure/i],
    ['respiratory vulnerability', { respiratory: true }, /respiratory conditions.*clinician's action plan/i],
  ] as const)('returns only the selected %s warning once', (_label, overrides, warning) => {
    const cautions = buildHouseholdCautions('moderate', { ...BASE_PROFILE, ...overrides });

    expect(cautions).toHaveLength(1);
    expect(cautions[0]).toMatch(warning);
  });

  it.each(['moderate', 'poor'] as const)('preserves each safety warning once for %s', (band) => {
    const cautions = buildHouseholdCautions(band, {
      ...BASE_PROFILE,
      children: true,
      olderAdults: true,
      respiratory: true,
    });
    const childAdvice = band === 'poor'
      ? 'Children should stay indoors during poor or worse conditions'
      : 'Children should stay indoors when outdoor air is polluted';

    expect(cautions).toEqual([
      `${childAdvice} and must not rely on an ill-fitting adult N95 or KN95.`,
      'Older adults should minimize outdoor exposure.',
      "People with respiratory conditions should follow their clinician's action plan.",
    ]);
    expect(new Set(cautions).size).toBe(cautions.length);
  });
});

describe('guidance commute and cooking choices', () => {
  it.each([
    ['walk', /walking|on foot/i, /busy roads|high-traffic|heavy traffic/i],
    ['cycle', /cycling|cycle/i, /busy roads|high-traffic|heavy traffic/i],
    ['public', /wait|platform|stop/i, /away from|back from|clear of/i],
  ] as const)('tailors %s travel to route and timing', (commute, modePattern, routePattern) => {
    const commuteText = categoryText(guidance('moderate', { commute }), 'commute');

    expect(commuteText).toMatch(modePattern);
    expect(commuteText).toMatch(routePattern);
  });

  it.each(['car', 'bike'] as const)(
    'reduces idling and trips for %s travel',
    (commute) => {
      const commuteText = categoryText(guidance('poor', { commute }), 'commute');

      expect(commuteText).toMatch(/avoid idling|switch off (the )?engine|turn off (the )?engine/i);
      expect(commuteText).toMatch(/combine trips|fewer trips/i);
    },
  );

  it.each(['walk', 'cycle'] as const)(
    'shifts active-travel timing and reduces exertion as %s conditions worsen',
    (commute) => {
      const moderate = categoryText(guidance('moderate', { commute }), 'commute');
      const severe = categoryText(guidance('severe', { commute }), 'commute');

      expect(moderate).toMatch(/shift|cleaner time|lighter traffic|easier pace/i);
      expect(severe).toMatch(/postpone|avoid/i);
      expect(severe).toMatch(/essential|unavoidable/i);
      expect(severe).toMatch(/short|reduce/i);
    },
  );

  it('gives biomass households a clear move away from solid fuel', () => {
    const cooking = categoryText(guidance('moderate', { cookingFuel: 'biomass' }), 'cooking');

    expect(cooking).toMatch(/switch|stop|move away/i);
    expect(cooking).toMatch(/solid fuel|biomass|wood|dung|crop residue/i);
    expect(cooking).toMatch(/cleaner|LPG|PNG|electric/i);
  });

  it.each(['lpg', 'png', 'other'] as const)(
    'explains exhaust and ventilation for %s cooking',
    (cookingFuel) => {
      const cooking = categoryText(guidance('satisfactory', { cookingFuel }), 'cooking');

      expect(cooking).toMatch(/exhaust|chimney|hood|ventilat/i);
      expect(cooking).toMatch(/outside|outdoors/i);
    },
  );

  it('gives electric cooking a brief ventilation reminder', () => {
    const cooking = categoryText(guidance('good', { cookingFuel: 'electric' }), 'cooking');

    expect(cooking).toMatch(/ventilat|fresh air/i);
    expect(cooking).toMatch(/brief|short|while cooking/i);
  });

  it.each(['poor', 'very-poor', 'severe'] as const)(
    'uses outdoor-vented exhaust and guards fresh air for every cooking fuel in %s',
    (band) => {
      for (const cookingFuel of FUELS) {
        const cooking = actionById(
          guidance(band, { cookingFuel }),
          'cooking-ventilation',
        );

        expect(text(cooking)).toMatch(
          /mechanical kitchen (?:exhaust|ventilation)[^.]*(?:outdoors|outside)/i,
        );
        expect(text(cooking)).toMatch(
          /fresh[- ]air[^.]*only when[^.]*outdoor air[^.]*(?:acceptable|clearly improved)/i,
        );
        expect(text(cooking)).not.toMatch(
          /(?:improv\w*|better|clearer)[^.]*\bindoor air\b|\bindoor air\b[^.]*(?:improv\w*|better|clearer)/i,
        );
        if (cookingFuel === 'biomass') {
          expect(text(cooking)).toMatch(
            /move cooking outdoors[^.]*only when[^.]*outdoor air[^.]*(?:acceptable|clearly improved)/i,
          );
        }
      }
    },
  );
});

describe('indoor air and dominant pollutants', () => {
  it.each(BANDS)('avoids indoor smoke, incense, and mosquito coils for %s', (band) => {
    expect(categoryText(guidance(band), 'indoor')).toMatch(/smoke|incense|mosquito coils/i);
  });

  it.each(['poor', 'very-poor', 'severe'] as const)(
    'keeps windows closed and offers HEPA filtration when available in %s',
    (band) => {
      const indoor = categoryText(guidance(band), 'indoor');

      expect(indoor).toMatch(/close (the )?windows|keep (the )?windows closed/i);
      expect(indoor).toMatch(/HEPA|air purifier/i);
      expect(indoor).toMatch(/if available|if you have|if possible/i);
    },
  );

  it.each(['pm2_5', 'pm10'] as const)(
    'adds practical dust cleaning and particle-mask advice for %s',
    (pollutant) => {
      const pollutantAction = actionById(
        guidance('poor', {}, pollutant),
        'pollutant-particulate',
      );
      const pollutantText = text(pollutantAction);

      expect(pollutantText).toMatch(/wet|damp/i);
      expect(pollutantText).toMatch(/dust|clean/i);
      expect(pollutantText).toMatch(/N95|KN95|mask/i);
    },
  );

  it('moves ozone exposure away from sunny, high-ozone periods', () => {
    const pollutantText = text(actionById(
      guidance('moderate', {}, 'ozone'),
      'pollutant-ozone',
    ));

    expect(pollutantText).toMatch(/ozone/i);
    expect(pollutantText).toMatch(/morning|evening|cooler/i);
    expect(pollutantText).toMatch(/afternoon|midday|sunshine|heat/i);
  });

  it.each(['nitrogen_dioxide', 'carbon_monoxide', 'sulphur_dioxide'] as const)(
    'targets traffic and combustion sources and appliance checks for %s',
    (pollutant) => {
      const pollutantText = text(actionById(
        guidance('poor', {}, pollutant),
        'pollutant-combustion-gases',
      ));

      expect(pollutantText).toMatch(/traffic|combustion|exhaust/i);
      expect(pollutantText).toMatch(/check|service|inspect/i);
      expect(pollutantText).toMatch(/appliance|stove|heater|boiler/i);
    },
  );

  it('targets ammonia cleaners and fresh air for ammonia dominance', () => {
    const pollutantText = text(actionById(
      guidance('moderate', {}, 'ammonia'),
      'pollutant-ammonia',
    ));

    expect(pollutantText).toMatch(/ammonia/i);
    expect(pollutantText).toMatch(/cleaner|cleaning/i);
    expect(pollutantText).toMatch(/ventilat|fresh air/i);
  });

  it.each(['poor', 'very-poor', 'severe'] as const)(
    'uses outdoor-vented extraction and guards fresh air for ammonia cleaning in %s',
    (band) => {
      const actionText = text(actionById(
        guidance(band, {}, 'ammonia'),
        'pollutant-ammonia',
      ));

      expect(actionText).toMatch(/mechanical kitchen (?:exhaust|ventilation)/i);
      expect(actionText).toMatch(/(?:exhaust|ventilation)[^.]*(?:outdoors|outside)/i);
      expect(actionText).toMatch(
        /fresh[- ]air[^.]*only when[^.]*outdoor air[^.]*(?:acceptable|clearly improved)/i,
      );
      expect(actionText).not.toMatch(
        /(?:improv\w*|better|clearer)[^.]*\bindoor air\b|\bindoor air\b[^.]*(?:improv\w*|better|clearer)/i,
      );
    },
  );

  it('does not invent pollutant-specific advice when dominance is null', () => {
    expect(guidance('poor').some((action) => action.id.startsWith('pollutant-'))).toBe(false);
  });
});

describe('guidance identity, deduplication, priority, and uncertainty', () => {
  it('keeps checklist IDs stable as AQI, vulnerability, commute, fuel, and pollutant change', () => {
    const stableIds = {
      outdoor: 'outdoor-activity',
      commute: 'commute-plan',
      indoor: 'indoor-ventilation',
      cooking: 'cooking-ventilation',
      emissions: 'emissions-routine',
    } as const;

    for (const band of BANDS) {
      const actions = guidance(band);
      for (const id of Object.values(stableIds)) {
        expect(actions.some((action) => action.id === id)).toBe(true);
      }
    }

    for (const commute of COMMUTES) {
      expect(guidance('moderate', { commute }).some((action) => action.id === 'commute-plan')).toBe(true);
    }
    for (const cookingFuel of FUELS) {
      expect(guidance('moderate', { cookingFuel }).some((action) => action.id === 'cooking-ventilation')).toBe(true);
    }
    expect(guidance('moderate', { children: true }).some((action) => action.id === 'outdoor-activity')).toBe(true);

    const particulateId = (band: AqiBand) =>
      guidance(band, {}, 'pm2_5').find((action) => action.id.startsWith('pollutant-'))?.id;
    expect(particulateId('moderate')).toBeDefined();
    expect(particulateId('severe')).toBe(particulateId('moderate'));
  });

  it('deduplicates IDs and content across household and pollution combinations', () => {
    for (const band of BANDS) {
      for (const commute of COMMUTES) {
        for (const cookingFuel of FUELS) {
          for (const dominantPollutant of POLLUTANTS) {
            const actions = guidance(band, { commute, cookingFuel }, dominantPollutant);
            const ids = actions.map((action) => action.id);
            const content = actions.map((action) =>
              `${action.category}|${action.title}|${action.description}|${action.reason}`,
            );

            expect(new Set(ids).size).toBe(ids.length);
            expect(new Set(content).size).toBe(content.length);
          }
        }
      }
    }
  });

  it('sorts actions by urgency and puts exposure reduction ahead of low-emission chores', () => {
    const actions = guidance('severe', { commute: 'car', cookingFuel: 'biomass' }, 'pm2_5');
    const priorities = actions.map((action) => action.priority);

    expect(priorities).toEqual([...priorities].sort((left, right) => left - right));
    expect(actionIn(actions, 'emissions').priority).toBeGreaterThan(actionIn(actions, 'outdoor').priority);
    expect(actionIn(actions, 'emissions').reason).toMatch(/emission|pollut|fuel|air quality/i);
  });

  it('gives unknown AQI a distinct, conservative urgency', () => {
    const outdoorPriority = (band: AqiBand) => actionIn(guidance(band), 'outdoor').priority;

    expect(outdoorPriority('unknown')).toBeLessThan(outdoorPriority('satisfactory'));
    expect(outdoorPriority('unknown')).toBeGreaterThan(outdoorPriority('poor'));
  });

  it('gives cautious general advice for unknown AQI without inventing a risk level', () => {
    const actions = guidance('unknown');
    const allText = actions.map(text).join(' ');

    expect(allText).toMatch(/retry.*live data|live data.*retry/i);
    expect(allText).toMatch(/unavailable|unknown/i);
    expect(allText).toMatch(/official advisories/i);
    expect(allText).not.toMatch(/\b(good|satisfactory|moderate|poor|very poor|severe)\b/i);
    expect(allText).not.toMatch(/\b(diagnos\w*|prescri\w*|cure)\b/i);
  });
});
