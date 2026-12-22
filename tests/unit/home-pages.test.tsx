import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from '@/features/home/HomePage';
import { PrivacyPage } from '@/features/home/PrivacyPage';
import { ConsentPage } from '@/features/home/ConsentPage';
import { PLATFORM_SLOGAN_UZ } from '@shared/constants/domains';

describe('Phase 1 — Public pages rendering', () => {
  it('renders homepage with exact Uzbek slogan, CTA button, and medical disclaimer', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByText(new RegExp(PLATFORM_SLOGAN_UZ))).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Testni boshlash/i }).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText(/tibbiy tashxis hisoblanmaydi/i)).toBeTruthy();
    expect(screen.getAllByText(/Jismoniy faollik/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Ovqatlanish madaniyati/i).length).toBeGreaterThanOrEqual(2);
  });

  it('renders privacy policy emphasizing zero PII collection', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Maxfiylik/i })).toBeTruthy();
    expect(screen.getByText(/Row Level Security/i)).toBeTruthy();
    expect(screen.getByText(/ism,\s*familiya/i)).toBeTruthy();
  });

  it('renders informed research consent page with minor consent and observational note', () => {
    render(
      <MemoryRouter>
        <ConsentPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /xabardor rozilik/i })).toBeTruthy();
    expect(screen.getByText(/18 yoshga/i)).toBeTruthy();
    expect(screen.getByText(/sabab-oqibat/i)).toBeTruthy();
  });
});
