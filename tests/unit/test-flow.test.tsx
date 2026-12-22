import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DemographicsStep } from '@/features/test/DemographicsStep';
import { MinorConsentStep } from '@/features/test/MinorConsentStep';
import type { MinorConsentConfig } from '@/lib/database.types';

const MINOR_CONFIG: MinorConsentConfig = {
  required: true,
  minAge: 15,
  adultAge: 18,
  titleUz: 'Ota-ona yoki qonuniy vakil roziligi',
  bodyUz: '18 yoshga to‘lmaganlar uchun ota-ona yoki qonuniy vakil roziligi zarur.',
};

describe('Phase 3 — Respondent flow components', () => {
  it('validates demographics form without collecting name or phone and signals minor consent under 18', () => {
    const onSubmit = vi.fn();
    render(
      <MemoryRouter>
        <DemographicsStep
          minorConsentConfig={MINOR_CONFIG}
          submitting={false}
          errorMessage={null}
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    );

    // Ensure zero PII fields (name/phone)
    expect(screen.queryByLabelText(/ism/i)).toBeNull();
    expect(screen.queryByLabelText(/telefon/i)).toBeNull();

    // Enter minor age 16 -> notice appears
    fireEvent.change(screen.getByLabelText(/Yoshingiz/i), { target: { value: '16' } });
    expect(screen.getByText(/ota-ona yoki qonuniy vakil roziligi tasdiqlanadi/i)).toBeTruthy();

    // Select sex, region, consent
    fireEvent.click(screen.getByText('Erkak'));
    fireEvent.change(screen.getByLabelText(/Hududingiz/i), { target: { value: 'TS' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /roziligiga o'tish/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      age: 16,
      sex: 'male',
      regionCode: 'TS',
      district: '',
      researchConsent: true,
    });
  });

  it('requires guardian role and confirmation checkbox on minor consent step', () => {
    const onConfirm = vi.fn();
    const onBack = vi.fn();

    render(
      <MinorConsentStep
        age={16}
        config={MINOR_CONFIG}
        submitting={false}
        errorMessage={null}
        onBack={onBack}
        onConfirm={onConfirm}
      />,
    );

    // Submitting without role fails validation
    fireEvent.click(screen.getByRole('button', { name: /Rozilikni tasdiqlash/i }));
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Ona'));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Rozilikni tasdiqlash/i }));

    expect(onConfirm).toHaveBeenCalledWith('ona');
  });
});
