import { useId } from 'react';
import type { GuidanceAction } from '../types';

interface ActionPlanProps {
  actions: GuidanceAction[];
  completedIds: ReadonlySet<string>;
  householdCautions?: readonly string[];
  onToggle: (id: string) => void;
  onReset: () => void;
}

const CATEGORY_LABELS: Record<GuidanceAction['category'], string> = {
  outdoor: 'Outdoor air',
  commute: 'Commute',
  indoor: 'Indoor air',
  cooking: 'Cooking',
  emissions: 'Emissions',
};

export function ActionPlan({
  actions,
  completedIds,
  householdCautions = [],
  onToggle,
  onReset,
}: ActionPlanProps) {
  const headingId = useId();
  const completedCount = actions.filter((action) => completedIds.has(action.id)).length;

  return (
    <section className="container action-plan" id="today-plan" aria-labelledby={headingId}>
      <div className="action-plan__header">
        <div>
          <p className="eyebrow">One practical plan</p>
          <h2 id={headingId}>Today’s household plan</h2>
          <p className="section-copy">Start at the top. Check off what your household has done, then reset when the day begins again.</p>
        </div>
        <div className="plan-progress">
          <p className="plan-progress__count" aria-live="polite" aria-atomic="true">
            {completedCount} of {actions.length} actions complete
          </p>
          {actions.length > 0 ? (
            <progress max={actions.length} value={completedCount} aria-label="Household plan progress" />
          ) : null}
          <button
            className="button button--quiet"
            type="button"
            disabled={completedCount === 0}
            onClick={onReset}
          >
            Reset checklist
          </button>
        </div>
      </div>

      {householdCautions.length > 0 ? (
        <aside className="household-cautions" aria-label="Extra care for your household">
          <h3>Extra care for your household</h3>
          <ul>
            {householdCautions.map((caution) => <li key={caution}>{caution}</li>)}
          </ul>
        </aside>
      ) : null}

      {actions.length > 0 ? (
        <ol className="action-list">
          {actions.map((action) => {
            const isComplete = completedIds.has(action.id);
            return (
              <li
                className={`action-item action-item--${action.category}${isComplete ? ' is-complete' : ''}`}
                key={action.id}
              >
                <label>
                  <input
                    className="action-checkbox"
                    type="checkbox"
                    checked={isComplete}
                    onChange={() => onToggle(action.id)}
                  />
                  <span className="check-visual" aria-hidden="true">
                    <svg viewBox="0 0 20 20" focusable="false"><path d="m4 10 4 4 8-9" /></svg>
                  </span>
                  <span className="action-content">
                    <span className="action-meta">
                      <span className="category-label">{CATEGORY_LABELS[action.category]}</span>
                      <span className="priority-label">Priority {action.priority}</span>
                    </span>
                    <span className="action-title">{action.title}</span>
                    <span className="action-description">{action.description}</span>
                    <span className="action-reason">
                      <strong>Why this matters:</strong> {action.reason}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="empty-plan">No actions are available yet. Try another city or household profile.</p>
      )}
    </section>
  );
}
