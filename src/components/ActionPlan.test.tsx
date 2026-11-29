import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { GuidanceAction } from '../types';
import { ActionPlan } from './ActionPlan';

const ACTIONS: GuidanceAction[] = [
  {
    id: 'outdoor-activity',
    category: 'outdoor',
    title: 'Limit outdoor exertion',
    description: 'Keep necessary outdoor trips short.',
    reason: 'Less time outside lowers exposure.',
    priority: 1,
  },
  {
    id: 'indoor-ventilation',
    category: 'indoor',
    title: 'Keep windows closed',
    description: 'Close windows during polluted periods.',
    reason: 'Closed windows keep particles outside.',
    priority: 2,
  },
];

function PlanHarness({
  onToggle,
  onReset,
  householdCautions,
}: {
  onToggle: (id: string) => void;
  onReset: () => void;
  householdCautions?: readonly string[];
}) {
  const [completed, setCompleted] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <ActionPlan
      actions={ACTIONS}
      completedIds={completed}
      householdCautions={householdCautions}
      onToggle={(id) => {
        onToggle(id);
        setCompleted((current) => {
          const next = new Set(current);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }}
      onReset={() => {
        onReset();
        setCompleted(new Set());
      }}
    />
  );
}

describe('ActionPlan', () => {
  it('preserves supplied priority order with category labels and reasons', () => {
    render(<PlanHarness onToggle={vi.fn()} onReset={vi.fn()} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Limit outdoor exertion')).toBeInTheDocument();
    expect(within(items[0]).getByText('Outdoor air')).toBeInTheDocument();
    expect(within(items[0]).getByText(/Less time outside lowers exposure/)).toBeInTheDocument();
    expect(within(items[1]).getByText('Keep windows closed')).toBeInTheDocument();
    expect(within(items[1]).getByText('Indoor air')).toBeInTheDocument();
  });

  it('shows an empty plan without rendering zero-max progress', () => {
    render(
      <ActionPlan
        actions={[]}
        completedIds={new Set()}
        onToggle={vi.fn()}
        onReset={vi.fn()}
      />,
    );

    expect(screen.getByText('No actions are available yet. Try another city or household profile.')).toBeInTheDocument();
    expect(screen.getByText('0 of 0 actions complete')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('renders one household caution region before the actions without changing checkbox names', () => {
    const cautions = [
      'Children should stay indoors when outdoor air is polluted and must not rely on an ill-fitting adult N95 or KN95.',
      'Older adults should minimize outdoor exposure.',
    ];
    render(
      <PlanHarness
        onToggle={vi.fn()}
        onReset={vi.fn()}
        householdCautions={cautions}
      />,
    );

    const aside = screen.getByRole('complementary', { name: 'Extra care for your household' });
    expect(screen.getAllByRole('complementary', { name: 'Extra care for your household' })).toHaveLength(1);
    expect(within(aside).getByRole('heading', { name: 'Extra care for your household' })).toBeInTheDocument();
    expect(within(aside).getAllByRole('listitem')).toHaveLength(2);
    for (const caution of cautions) {
      expect(within(aside).getByText(caution)).toBeInTheDocument();
      expect(screen.getAllByText(caution)).toHaveLength(1);
    }
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).not.toHaveAccessibleName(/children|older adults|N95|KN95/i);
    }
    const actionList = screen.getByRole('checkbox', { name: /Limit outdoor exertion/i }).closest('ol');
    expect(actionList).not.toBeNull();
    expect(aside.compareDocumentPosition(actionList!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('toggles controlled checkboxes, announces progress, and resets completion', () => {
    const onToggle = vi.fn();
    const onReset = vi.fn();
    render(<PlanHarness onToggle={onToggle} onReset={onReset} />);

    expect(screen.getByText('0 of 2 actions complete')).toBeInTheDocument();
    const outdoor = screen.getByRole('checkbox', { name: /Limit outdoor exertion/i });
    fireEvent.click(outdoor);

    expect(onToggle).toHaveBeenCalledWith('outdoor-activity');
    expect(outdoor).toBeChecked();
    expect(screen.getByText('1 of 2 actions complete')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset checklist' }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(outdoor).not.toBeChecked();
    expect(screen.getByText('0 of 2 actions complete')).toBeInTheDocument();
  });
});
