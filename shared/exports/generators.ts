import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AdminDatasetRow } from '@/features/admin/adminApi';
import type { QuestionWithOptions } from '@/lib/database.types';
import {
  LIFESTYLE_DOMAINS,
  OBSERVATIONAL_CAVEAT_UZ,
  SPSS_MISSING_CODES,
} from '@shared/constants/domains';
import { AGE_GROUPS, SEX_OPTIONS, UZBEKISTAN_REGIONS } from '@shared/constants/regions';

export interface CodebookVariable {
  variable: string;
  label: string;
  type: 'string' | 'numeric';
  valueLabels: Record<string, string>;
  missingCodes?: number[];
}

export function buildSpssCodebook(questions: QuestionWithOptions[]): CodebookVariable[] {
  const vars: CodebookVariable[] = [
    {
      variable: 'anonymous_code',
      label: 'Respondent anonim identifikatori (PII yo‘q)',
      type: 'string',
      valueLabels: {},
    },
    {
      variable: 'methodology_code',
      label: 'Metodika versiyasi kodi',
      type: 'string',
      valueLabels: {},
    },
    {
      variable: 'completed_date',
      label: 'Test yakunlangan sana (YYYY-MM-DD)',
      type: 'string',
      valueLabels: {},
    },
    {
      variable: 'age',
      label: 'Yosh (yillarda)',
      type: 'numeric',
      valueLabels: {},
    },
    {
      variable: 'age_group_code',
      label: 'Yosh guruhi (6 ta kategoriya)',
      type: 'numeric',
      valueLabels: Object.fromEntries(AGE_GROUPS.map((g) => [String(g.spssCode), g.labelUz])),
    },
    {
      variable: 'sex_code',
      label: 'Jins',
      type: 'numeric',
      valueLabels: Object.fromEntries(SEX_OPTIONS.map((s) => [String(s.spssCode), s.labelUz])),
      missingCodes: [9],
    },
    {
      variable: 'region_num',
      label: 'Hudud (O‘zbekistonning 14 ta ma’muriy birligi)',
      type: 'numeric',
      valueLabels: Object.fromEntries(UZBEKISTAN_REGIONS.map((r) => [String(r.spssCode), r.nameUz])),
    },
    {
      variable: 'is_minor',
      label: 'Voyaga yetmagan (<18 yosh)',
      type: 'numeric',
      valueLabels: { '0': 'Yo‘q (18+)', '1': 'Ha (<18)' },
    },
    {
      variable: 'stti_score',
      label: 'Umumiy Sog‘lom turmush tarzi indeksi (STTI, 0–100)',
      type: 'numeric',
      valueLabels: {},
    },
    {
      variable: 'level_code',
      label: 'STTI natija darajasi',
      type: 'numeric',
      valueLabels: {
        '0': 'To‘liq emas',
        '1': 'E’tibor talab (0–49)',
        '2': 'O‘rta daraja (50–79)',
        '3': 'Yuqori daraja (80–100)',
      },
    },
    ...LIFESTYLE_DOMAINS.map((d) => ({
      variable: `pct_${d.key}`,
      label: `${d.nameUz} — normallangan foiz (0–100%)`,
      type: 'numeric' as const,
      valueLabels: {},
    })),
  ];

  for (const q of questions) {
    const valLabels: Record<string, string> = {};
    for (const o of q.answer_options) {
      valLabels[String(o.option_code)] = o.label_uz;
    }
    valLabels[String(SPSS_MISSING_CODES.SKIPPED)] = "O'tkazib yuborilgan (Skipped)";
    valLabels[String(SPSS_MISSING_CODES.PREFER_NOT_TO_ANSWER)] = 'Javob berishni xohlamayman';

    vars.push({
      variable: q.variable_name,
      label: `Q${q.question_number}: ${q.text_uz}`,
      type: 'numeric',
      valueLabels: valLabels,
      missingCodes: [SPSS_MISSING_CODES.SKIPPED, SPSS_MISSING_CODES.PREFER_NOT_TO_ANSWER],
    });
  }

  return vars;
}

export function buildSpssSyntaxScript(codebook: CodebookVariable[]): string {
  const lines: string[] = [
    '* =============================================================================',
    '* SPSS Syntax — "Sog\'lom turmush tarzi" (STTI) Anonymized Dataset',
    '* Missing codes: 98 = O\'tkazib yuborilgan, 99 = Javob berishni xohlamayman',
    '* =============================================================================',
    '',
    'VARIABLE LABELS',
  ];

  for (const v of codebook) {
    const safeLabel = v.label.replace(/'/g, "''");
    lines.push(`  ${v.variable} '${safeLabel}'`);
  }
  lines.push('.');
  lines.push('');

  for (const v of codebook) {
    const entries = Object.entries(v.valueLabels);
    if (entries.length === 0) continue;
    lines.push(`VALUE LABELS ${v.variable}`);
    for (const [code, label] of entries) {
      lines.push(`  ${code} '${label.replace(/'/g, "''")}'`);
    }
    lines.push('.');
  }

  lines.push('');
  for (const v of codebook) {
    if (v.missingCodes && v.missingCodes.length > 0) {
      lines.push(`MISSING VALUES ${v.variable} (${v.missingCodes.join(', ')}).`);
    }
  }
  lines.push('EXECUTE.');
  return lines.join('\n');
}

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildDatasetTableMatrix(
  rows: AdminDatasetRow[],
  questions: QuestionWithOptions[],
  mode: 'human' | 'spss',
): { headers: string[]; records: Array<Array<string | number>> } {
  const qVars = questions.map((q) => q.variable_name);
  const headers =
    mode === 'spss'
      ? [
          'anonymous_code',
          'methodology_code',
          'completed_date',
          'age',
          'age_group_code',
          'sex_code',
          'region_num',
          'is_minor',
          'stti_score',
          'level_code',
          'pct_physical_activity',
          'pct_nutrition',
          'pct_sleep',
          'pct_harmful_habits',
          'pct_mental_wellbeing',
          'pct_motivation',
          ...qVars,
        ]
      : [
          'anonymous_code',
          'methodology_code',
          'completed_date',
          'age',
          'age_group',
          'sex',
          'region_code',
          'district',
          'stti_score',
          'level',
          'completeness_status',
          'pct_physical_activity',
          'pct_nutrition',
          'pct_sleep',
          'pct_harmful_habits',
          'pct_mental_wellbeing',
          'pct_motivation',
          ...qVars,
        ];

  const records = rows.map((r) => {
    const qCells = qVars.map((vName) => {
      const cell = r.answers?.[vName];
      if (!cell) return SPSS_MISSING_CODES.SKIPPED;
      return mode === 'spss' ? cell.spss_code : (cell.score ?? '');
    });

    if (mode === 'spss') {
      return [
        r.anonymous_code,
        r.methodology_code,
        r.completed_at.slice(0, 10),
        r.age,
        r.age_group_code,
        r.sex_code,
        r.region_num,
        r.is_minor ? 1 : 0,
        r.stti_score ?? '',
        r.level_code,
        r.pct_physical_activity ?? '',
        r.pct_nutrition ?? '',
        r.pct_sleep ?? '',
        r.pct_harmful_habits ?? '',
        r.pct_mental_wellbeing ?? '',
        r.pct_motivation ?? '',
        ...qCells,
      ];
    }

    return [
      r.anonymous_code,
      r.methodology_code,
      r.completed_at.slice(0, 10),
      r.age,
      r.age_group,
      r.sex,
      r.region_code,
      r.district ?? '',
      r.stti_score ?? '',
      r.level,
      r.completeness_status,
      r.pct_physical_activity ?? '',
      r.pct_nutrition ?? '',
      r.pct_sleep ?? '',
      r.pct_harmful_habits ?? '',
      r.pct_mental_wellbeing ?? '',
      r.pct_motivation ?? '',
      ...qCells,
    ];
  });

  return { headers, records };
}

export function buildCsvString(
  rows: AdminDatasetRow[],
  questions: QuestionWithOptions[],
  mode: 'human' | 'spss',
): string {
  const { headers, records } = buildDatasetTableMatrix(rows, questions, mode);
  const lines = [
    headers.map(csvEscape).join(','),
    ...records.map((rec) => rec.map(csvEscape).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildCodebookCsv(codebook: CodebookVariable[]): string {
  const headers = ['variable', 'label', 'type', 'missing_codes', 'value_labels'];
  const lines = [
    headers.join(','),
    ...codebook.map((v) =>
      [
        v.variable,
        v.label,
        v.type,
        v.missingCodes?.join(';') ?? '',
        Object.entries(v.valueLabels)
          .map(([k, val]) => `${k}=${val}`)
          .join(' | '),
      ]
        .map(csvEscape)
        .join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

// -----------------------------------------------------------------------------
// Clean Zero-Vulnerability Multi-Sheet OOXML (.xlsx) Generator using JSZip
// -----------------------------------------------------------------------------
function xmlEsc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetters(idx: number): string {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(sheetRows: Array<Array<string | number | null>>): string {
  const rowsXml = sheetRows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colLetters(cIdx)}${rIdx + 1}`;
          if (cell === null || cell === undefined || cell === '') return '';
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(String(cell))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

export async function buildMultiSheetXlsx(
  sheets: Array<{ name: string; rows: Array<Array<string | number | null>> }>,
): Promise<Uint8Array> {
  const zip = new JSZip();

  const contentTypeOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${contentTypeOverrides}
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  );

  const sheetDefs = sheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEsc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('');

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetDefs}</sheets>
</workbook>`,
  );

  const wbRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('');

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRels}
</Relationships>`,
  );

  sheets.forEach((s, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, buildWorksheetXml(s.rows));
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function buildResearchWorkbookXlsx(
  rows: AdminDatasetRow[],
  questions: QuestionWithOptions[],
): Promise<Uint8Array> {
  const human = buildDatasetTableMatrix(rows, questions, 'human');
  const spss = buildDatasetTableMatrix(rows, questions, 'spss');
  const codebook = buildSpssCodebook(questions);

  const codebookRows: Array<Array<string | number>> = [
    ['variable', 'label', 'type', 'missing_codes', 'value_labels'],
    ...codebook.map((v) => [
      v.variable,
      v.label,
      v.type,
      v.missingCodes?.join(';') ?? '',
      Object.entries(v.valueLabels)
        .map(([k, val]) => `${k}=${val}`)
        .join(' | '),
    ]),
  ];

  return buildMultiSheetXlsx([
    { name: 'Data_Anonymized', rows: [human.headers, ...human.records] },
    { name: 'SPSS_Numeric', rows: [spss.headers, ...spss.records] },
    { name: 'Codebook', rows: codebookRows },
  ]);
}

// -----------------------------------------------------------------------------
// Clean Structured PDF Report Generator (jsPDF + autotable)
// -----------------------------------------------------------------------------
function pdfSafe(text: string): string {
  // Replace curly quotes / special dashes / Greek letters with crisp Latin ASCII for standard Helvetica PDF fonts
  return text
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, '-')
    .replace(/η²/g, 'eta^2')
    .replace(/ε²/g, 'eps^2')
    .replace(/α/g, 'alpha')
    .replace(/ω/g, 'omega')
    .replace(/ρ/g, 'rho')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=');
}

export function buildStructuredReportPdf(params: {
  title: string;
  subtitle: string;
  summaryText: string;
  kpis: Array<[string, string]>;
  tables: Array<{
    heading: string;
    head: string[];
    body: Array<Array<string | number>>;
  }>;
}): Uint8Array {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(21, 128, 61);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(pdfSafe(params.title), 14, 12);
  doc.setFontSize(9);
  doc.text(pdfSafe(params.subtitle), 14, 19);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  const splitSummary = doc.splitTextToSize(pdfSafe(params.summaryText), 182);
  doc.text(splitSummary, 14, 32);

  let nextY = 36 + splitSummary.length * 4.5;

  if (params.kpis.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [['Korsatkich', 'Qiymat']],
      body: params.kpis.map(([k, v]) => [pdfSafe(k), pdfSafe(v)]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [29, 78, 216] },
    });
    nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 20;
    nextY += 8;
  }

  for (const tbl of params.tables) {
    if (nextY > 250) {
      doc.addPage();
      nextY = 18;
    }
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(tbl.heading), 14, nextY);
    autoTable(doc, {
      startY: nextY + 3,
      head: [tbl.head.map(pdfSafe)],
      body: tbl.body.map((r) => r.map((c) => pdfSafe(String(c)))),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [21, 128, 61] },
    });
    nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 25) +
      8;
  }

  // Observational caveat footer
  if (nextY > 265) {
    doc.addPage();
    nextY = 20;
  }
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(doc.splitTextToSize(pdfSafe(`Eslatma: ${OBSERVATIONAL_CAVEAT_UZ}`), 182), 14, nextY);

  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}
