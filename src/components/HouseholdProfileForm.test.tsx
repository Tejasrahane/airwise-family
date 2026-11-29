import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_HOUSEHOLD_PROFILE } from '../lib/guidance';
import { HouseholdProfileForm } from './HouseholdProfileForm';

describe('HouseholdProfileForm', () => {
  it('renders controlled household fields with labeled groups', () => {
    render(<HouseholdProfileForm value={DEFAULT_HOUSEHOLD_PROFILE} onChange={vi.fn()} />);

    expect(screen.getByRole('group', { name: 'Who is at home?' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Children/i })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Older adults/i })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Respiratory vulnerability/i })).not.toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Usual commute' })).toHaveValue('public');
    expect(screen.getByRole('combobox', { name: 'Cooking fuel' })).toHaveValue('lpg');
  });

  it('explains instant plan updates and conditional on-device storage', () => {
    render(<HouseholdProfileForm value={DEFAULT_HOUSEHOLD_PROFILE} onChange={vi.fn()} />);

    expect(
      screen.getByText(
        'Changes update your plan instantly and stay on this device when browser storage is available.',
      ),
    ).toBeInTheDocument();
  });

  it('emits a new controlled profile when a vulnerability checkbox changes', () => {
    const onChange = vi.fn();
    render(<HouseholdProfileForm value={DEFAULT_HOUSEHOLD_PROFILE} onChange={onChange} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Children/i }));

    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_HOUSEHOLD_PROFILE, children: true });
  });

  it('emits controlled commute and cooking fuel selections', () => {
    const onChange = vi.fn();
    render(<HouseholdProfileForm value={DEFAULT_HOUSEHOLD_PROFILE} onChange={onChange} />);

    fireEvent.change(screen.getByRole('combobox', { name: 'Usual commute' }), {
      target: { value: 'cycle' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Cooking fuel' }), {
      target: { value: 'biomass' },
    });

    expect(onChange).toHaveBeenNthCalledWith(1, { ...DEFAULT_HOUSEHOLD_PROFILE, commute: 'cycle' });
    expect(onChange).toHaveBeenNthCalledWith(2, { ...DEFAULT_HOUSEHOLD_PROFILE, cookingFuel: 'biomass' });
  });
});
