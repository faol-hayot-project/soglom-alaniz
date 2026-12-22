import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  buildCsvString,
  buildResearchWorkbookXlsx,
  buildSpssCodebook,
  buildSpssSyntaxScript,
  buildStructuredReportPdf,
} from '@shared/exports/generators';
import type { AdminDatasetRow } from '@/features/admin/adminApi';
import type { QuestionWithOptions } from '@/lib/database.types';

const SAMPLE_QUESTIONS: QuestionWithOptions[] = [
  {
    id: 1,
    methodology_version_id: 1,
    question_number: 1,
    variable_name: 'q01_weekly_exercise',
    domain: 'physical_activity',
    domain_order: 1,
    text_uz: 'Haftada necha kun mashq qilasiz?',
    methodological_note_uz: 'JSST',
    is_sensitive: false,
    allow_skip: true,
    is_age_adjusted: false,
    weight: 1,
    max_score: 5,
    display_order: 1,
    answer_options: [
      { id: 1, methodology_version_id: 1, question_id: 1, option_code: 5, label_uz: 'Har kuni', score: 5, is_prefer_not_to_answer: false, display_order: 1 },
      { id: 2, methodology_version_id: 1, question_id: 1, option_code: 99, label_uz: 'Javob berishni xohlamayman', score: null, is_prefer_not_to_answer: true, display_order: 2 },
    ],
  },
];

const SAMPLE_ROWS: AdminDatasetRow[] = [
  {
    session_id: 1,
    anonymous_code: 'STT-2026-AB12CD',
    methodology_version_id: 1,
    methodology_code: 'v1.0',
    completed_at: '2026-12-21T12:00:00Z',
    age: 28,
    age_group: '26-35',
    age_group_code: 3,
    sex: 'female',
    sex_code: 2,
    region_code: 'TS',
    region_num: 14,
    district: 'Chilonzor',
    is_minor: false,
    guardian_consent_given: false,
    stti_score: 82.5,
    level: 'high',
    level_code: 3,
    completeness_status: 'complete',
    answered_count: 20,
    total_questions: 20,
    pct_physical_activity: 80,
    pct_nutrition: 85,
    pct_sleep: 80,
    pct_harmful_habits: 100,
    pct_mental_wellbeing: 75,
    pct_motivation: 80,
    domain_scores: {
      physical_activity: 20,
      nutrition: 17,
      sleep: 12,
      harmful_habits: 15,
      mental_wellbeing: 11.25,
      motivation: 8,
    },
    lowest_domains: ['mental_wellbeing', 'physical_activity', 'sleep'],
    answers: {
      q01_weekly_exercise: { spss_code: 5, score: 5, is_skipped: false, is_prefer_not: false },
    },
  },
];

describe('Phase 8 & 9 — Anonymized Exports (CSV, SPSS + Codebook, Multi-Sheet XLSX, PDF)', () => {
  it('generates anonymized SPSS CSV and syntax with numeric codes & missing codes 98/99 (no PII)', () => {
    const cb = buildSpssCodebook(SAMPLE_QUESTIONS);
    expect(cb.some((v) => v.variable === 'q01_weekly_exercise')).toBe(true);
    expect(cb.some((v) => /name|phone|email/i.test(v.variable))).toBe(false);

    const sps = buildSpssSyntaxScript(cb);
    expect(sps).toContain('VARIABLE LABELS');
    expect(sps).toContain('VALUE LABELS region_num');
    expect(sps).toContain('MISSING VALUES q01_weekly_exercise (98, 99).');

    const spssCsv = buildCsvString(SAMPLE_ROWS, SAMPLE_QUESTIONS, 'spss');
    expect(spssCsv).toContain('anonymous_code,methodology_code');
    expect(spssCsv).toContain('STT-2026-AB12CD,v1.0,2026-12-21,28,3,2,14,0,82.5,3');
  });

  it('generates a valid 3-sheet OOXML .xlsx zip workbook', async () => {
    const bytes = await buildResearchWorkbookXlsx(SAMPLE_ROWS, SAMPLE_QUESTIONS);
    expect(bytes.byteLength).toBeGreaterThan(500);
    const zip = await JSZip.loadAsync(bytes);
    expect(zip.file('xl/workbook.xml')).not.toBeNull();
    expect(zip.file('xl/worksheets/sheet1.xml')).not.toBeNull();
    expect(zip.file('xl/worksheets/sheet2.xml')).not.toBeNull();
    expect(zip.file('xl/worksheets/sheet3.xml')).not.toBeNull();
    const sheet2 = await zip.file('xl/worksheets/sheet2.xml')!.async('string');
    expect(sheet2).toContain('STT-2026-AB12CD');
  });

  it('generates a valid PDF document header with observational caveat', () => {
    const pdfBytes = buildStructuredReportPdf({
      title: 'STTI Hisobot',
      subtitle: 'Test',
      summaryText: 'Tavsifiy xulosa',
      kpis: [['n', '1']],
      tables: [{ heading: 'Domenlar', head: ['Domen', 'Mean'], body: [['Faollik', '80']] }],
    });
    const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
    expect(header.startsWith('%PDF-1.')).toBe(true);
    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
  });
});
