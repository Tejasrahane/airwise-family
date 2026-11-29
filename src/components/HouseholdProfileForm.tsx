import type { HouseholdProfile } from '../types';

interface HouseholdProfileFormProps {
  value: HouseholdProfile;
  onChange: (profile: HouseholdProfile) => void;
}

export function HouseholdProfileForm({ value, onChange }: HouseholdProfileFormProps) {
  return (
    <form
      className="household-form"
      onSubmit={(event) => event.preventDefault()}
      aria-label="Household profile"
    >
      <p className="form-intro">
        Changes update your plan instantly and stay on this device when browser storage is available.
      </p>

      <fieldset>
        <legend>Who is at home?</legend>
        <div className="vulnerability-options">
          <label className="check-card">
            <input
              type="checkbox"
              name="children"
              checked={value.children}
              onChange={(event) => onChange({ ...value, children: event.target.checked })}
            />
            <span>
              <strong>Children</strong>
              <small>Add extra care for play and school trips.</small>
            </span>
          </label>
          <label className="check-card">
            <input
              type="checkbox"
              name="olderAdults"
              checked={value.olderAdults}
              onChange={(event) => onChange({ ...value, olderAdults: event.target.checked })}
            />
            <span>
              <strong>Older adults</strong>
              <small>Reduce exposure for older family members.</small>
            </span>
          </label>
          <label className="check-card">
            <input
              type="checkbox"
              name="respiratory"
              checked={value.respiratory}
              onChange={(event) => onChange({ ...value, respiratory: event.target.checked })}
            />
            <span>
              <strong>Respiratory vulnerability</strong>
              <small>Include asthma or other respiratory conditions.</small>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Your day-to-day choices</legend>
        <div className="select-grid">
          <div className="select-field">
            <label htmlFor="household-commute">Usual commute</label>
            <select
              id="household-commute"
              name="commute"
              value={value.commute}
              onChange={(event) => onChange({ ...value, commute: event.target.value as HouseholdProfile['commute'] })}
            >
              <option value="walk">Walk</option>
              <option value="cycle">Cycle</option>
              <option value="public">Public transport</option>
              <option value="car">Car</option>
              <option value="bike">Motorbike</option>
            </select>
          </div>
          <div className="select-field">
            <label htmlFor="household-cooking-fuel">Cooking fuel</label>
            <select
              id="household-cooking-fuel"
              name="cookingFuel"
              value={value.cookingFuel}
              onChange={(event) => onChange({ ...value, cookingFuel: event.target.value as HouseholdProfile['cookingFuel'] })}
            >
              <option value="electric">Electric</option>
              <option value="lpg">LPG</option>
              <option value="png">Piped natural gas (PNG)</option>
              <option value="biomass">Biomass / solid fuel</option>
              <option value="other">Other fuel</option>
            </select>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
