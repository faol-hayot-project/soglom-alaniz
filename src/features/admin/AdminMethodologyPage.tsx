import { useCallback, useEffect, useState } from 'react';
import { History, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import {
  fetchAllMethodologyVersions,
  fetchMethodologyVersionFull,
  publishMethodologyVersion,
  recomputeSessionAsAdmin,
} from '@/features/admin/adminApi';
import type {
  MethodologyVersionRow,
  QuestionWithOptions,
  RecommendationRow,
} from '@/lib/database.types';
import { LIFESTYLE_DOMAINS, type DomainKey } from '@shared/constants/domains';
import { AGE_GROUPS, type AgeGroupCode } from '@shared/constants/regions';

type EditorTab = 'settings' | 'questions' | 'q10_matrix' | 'recommendations' | 'versions';

const Q10_OPTION_LABELS: Record<string, string> = {
  '1': '5 soatdan kam',
  '2': '5–6 soat',
  '3': '6–7 soat',
  '4': '7–8 soat',
  '5': '8–9 soat',
  '6': '9–10 soat',
  '7': '10 soatdan ko‘p',
};

export function AdminMethodologyPage() {
  const [versions, setVersions] = useState<MethodologyVersionRow[]>([]);
  const [activeTab, setActiveTab] = useState<EditorTab>('settings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Draft state cloned from active version
  const [labelUz, setLabelUz] = useState('');
  const [notesUz, setNotesUz] = useState('');
  const [highMin, setHighMin] = useState(80);
  const [mediumMin, setMediumMin] = useState(50);
  const [minTotalRatio, setMinTotalRatio] = useState(0.7);
  const [minDomainRatio, setMinDomainRatio] = useState(0.5);
  const [minorConfig, setMinorConfig] = useState<MethodologyVersionRow['minor_consent_config']>({
    required: true,
    minAge: 15,
    adultAge: 18,
    titleUz: 'Ota-ona yoki qonuniy vakil roziligi',
    bodyUz: '',
  });
  const [ageMatrix, setAgeMatrix] = useState<MethodologyVersionRow['age_scoring_rules']>({});
  const [questions, setQuestions] = useState<QuestionWithOptions[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationRow[]>([]);

  // Historical recompute tool
  const [recomputeSessionId, setRecomputeSessionId] = useState('');
  const [recomputeResult, setRecomputeResult] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllMethodologyVersions();
      setVersions(list);
      const active = list.find((v) => v.status === 'active') ?? list[0];
      if (active) {
        const full = await fetchMethodologyVersionFull(active.id);
        setLabelUz(`STTI Metodikasi v${active.version_number + 1}.0`);
        setNotesUz('');
        setHighMin(full.version.thresholds.highMin ?? 80);
        setMediumMin(full.version.thresholds.mediumMin ?? 50);
        setMinTotalRatio(full.version.completeness_rules.minTotalRatio ?? 0.7);
        setMinDomainRatio(full.version.completeness_rules.minDomainRatio ?? 0.5);
        setMinorConfig(full.version.minor_consent_config);
        setAgeMatrix(full.version.age_scoring_rules);
        setQuestions(full.questions);
        setRecommendations(full.recommendations);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Metodikani yuklashda xato");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function addNewQuestion() {
    const nextNum = questions.reduce((m, q) => Math.max(m, q.question_number), 0) + 1;
    const newQ: QuestionWithOptions = {
      id: -Date.now(),
      methodology_version_id: 0,
      question_number: nextNum,
      variable_name: `q${String(nextNum).padStart(2, '0')}_custom_item`,
      domain: 'physical_activity',
      domain_order: 1,
      text_uz: "Yangi savol matnini kiriting...",
      methodological_note_uz: 'Metodologik izoh',
      is_sensitive: false,
      allow_skip: true,
      is_age_adjusted: false,
      weight: 1,
      max_score: 5,
      display_order: nextNum,
      answer_options: [
        { id: -1, methodology_version_id: 0, question_id: 0, option_code: 5, label_uz: "A'lo", score: 5, is_prefer_not_to_answer: false, display_order: 1 },
        { id: -2, methodology_version_id: 0, question_id: 0, option_code: 3, label_uz: "O'rtacha", score: 3, is_prefer_not_to_answer: false, display_order: 2 },
        { id: -3, methodology_version_id: 0, question_id: 0, option_code: 0, label_uz: 'Past', score: 0, is_prefer_not_to_answer: false, display_order: 3 },
        { id: -4, methodology_version_id: 0, question_id: 0, option_code: 99, label_uz: 'Javob berishni xohlamayman', score: null, is_prefer_not_to_answer: true, display_order: 4 },
      ],
    };
    setQuestions((prev) => [...prev, newQ]);
  }

  async function handlePublishNewVersion() {
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (highMin <= mediumMin) {
        setError("Yuqori daraja chegarasi (highMin) o'rta daraja chegarasidan katta bo'lishi kerak.");
        return;
      }

      const published = await publishMethodologyVersion({
        labelUz,
        notesUz: notesUz.trim() || "Admin panel orqali metodika yangilandi",
        thresholds: { highMin, mediumMin },
        completenessRules: { minTotalRatio, minDomainRatio },
        ageScoringRules: ageMatrix,
        minorConsentConfig: minorConfig,
        questions,
        recommendations,
      });

      setSuccessMsg(
        `Yangi metodika versiyasi (${published.code} — "${published.label_uz}") muvaffaqiyatli nashr etildi va audit jurnaliga yozildi! Eski sessiyalar o'z asl versiyasida saqlanib qoldi.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Versiyani nashr etishda xato");
    } finally {
      setSaving(false);
    }
  }

  async function handleRecomputeSession() {
    const id = Number(recomputeSessionId);
    if (!Number.isInteger(id) || id <= 0) return;
    setRecomputeResult(null);
    try {
      const res = (await recomputeSessionAsAdmin(id)) as {
        result?: { stti_score?: number; level?: string; methodology_version_id?: number };
      };
      setRecomputeResult(
        `Sessiya #${id} asl metodika versiyasi (#${res?.result?.methodology_version_id}) bo'yicha qayta hisoblandi: STTI=${res?.result?.stti_score ?? 'NULL'}, daraja=${res?.result?.level}.`,
      );
    } catch (err) {
      setRecomputeResult(err instanceof Error ? err.message : 'Qayta hisoblash xatosi');
    }
  }

  if (loading) {
    return (
      <Card className="py-16 text-center">
        <Spinner label="Metodika va versiyalar yuklanmoqda..." />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Metodika, savollar va tavsiyalar boshqaruvi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Har bir saqlash yangi <code>methodology_versions</code> versiyasini yaratadi va{' '}
            <code>admin_audit_log</code> ga yoziladi — eski test natijalari o&apos;zgarmaydi.
          </p>
        </div>

        <Button variant="primary" onClick={() => void handlePublishNewVersion()} disabled={saving}>
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving ? 'Nashr etilmoqda...' : 'Yangi versiya sifatida saqlash'}
        </Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {successMsg ? <Alert tone="success">{successMsg}</Alert> : null}

      {/* Publish metadata bar */}
      <Card className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Yangi versiya nomi</label>
          <input
            type="text"
            value={labelUz}
            onChange={(e) => setLabelUz(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">
            O&apos;zgarish izohi (audit jurnali uchun)
          </label>
          <input
            type="text"
            value={notesUz}
            onChange={(e) => setNotesUz(e.target.value)}
            placeholder="Masalan: Chegaralar va Q10 uyqu jadvali yangilandi"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ['settings', 'Chegaralar va Voyaga yetmaganlar'],
            ['questions', `Savollar va ballar (${questions.length})`],
            ['q10_matrix', 'Q10 Uyqu yosh jadvali'],
            ['recommendations', `Tavsiya matnlari (${recommendations.length})`],
            ['versions', `Versiyalar tarixi (${versions.length})`],
          ] as [EditorTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === id
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Thresholds + Minor consent */}
      {activeTab === 'settings' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              STTI daraja chegaralari va to&apos;liqlik mezonlari
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Yuqori daraja (min ball)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={highMin}
                  onChange={(e) => setHighMin(Number(e.target.value))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  O&apos;rta daraja (min ball)
                </label>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={mediumMin}
                  onChange={(e) => setMediumMin(Number(e.target.value))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Minimal umumiy javob ulushi (0.1–1.0)
                </label>
                <input
                  type="number"
                  step={0.05}
                  min={0.1}
                  max={1}
                  value={minTotalRatio}
                  onChange={(e) => setMinTotalRatio(Number(e.target.value))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Har domenda minimal javob ulushi (0.1–1.0)
                </label>
                <input
                  type="number"
                  step={0.05}
                  min={0.1}
                  max={1}
                  value={minDomainRatio}
                  onChange={(e) => setMinDomainRatio(Number(e.target.value))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Voyaga yetmaganlar (18 yoshdan kichik) rozilik sozlamasi
            </h2>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={minorConfig.required}
                onChange={(e) => setMinorConfig((p) => ({ ...p, required: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              18 yoshdan kichiklar uchun ota-ona/qonuniy vakil roziligini majburiy qilish
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Minimal yosh</label>
                <input
                  type="number"
                  min={10}
                  max={18}
                  value={minorConfig.minAge}
                  onChange={(e) => setMinorConfig((p) => ({ ...p, minAge: Number(e.target.value) }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Voyaga yetish yoshi</label>
                <input
                  type="number"
                  min={16}
                  max={21}
                  value={minorConfig.adultAge}
                  onChange={(e) => setMinorConfig((p) => ({ ...p, adultAge: Number(e.target.value) }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Sarlavha</label>
              <input
                type="text"
                value={minorConfig.titleUz}
                onChange={(e) => setMinorConfig((p) => ({ ...p, titleUz: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Huquqiy rozilik matni</label>
              <textarea
                rows={3}
                value={minorConfig.bodyUz}
                onChange={(e) => setMinorConfig((p) => ({ ...p, bodyUz: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </Card>
        </div>
      ) : null}

      {/* Tab 2: Questions & Answer Options Editor */}
      {activeTab === 'questions' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={addNewQuestion}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Yangi savol qo&apos;shish
            </Button>
          </div>
          {questions.map((q, qIdx) => (
            <Card key={`${q.variable_name}-${qIdx}`} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="blue">Q{q.question_number}</Badge>
                  <code className="text-xs text-slate-500">{q.variable_name}</code>
                </div>
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> O&apos;chirish
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600">Yo&apos;nalish</label>
                  <select
                    value={q.domain}
                    onChange={(e) => {
                      const domainKey = e.target.value as DomainKey;
                      const dMeta = LIFESTYLE_DOMAINS.find((d) => d.key === domainKey);
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx
                            ? { ...item, domain: domainKey, domain_order: dMeta?.order ?? 1 }
                            : item,
                        ),
                      );
                    }}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {LIFESTYLE_DOMAINS.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.nameUz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Vazn (weight)</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.1}
                    value={q.weight}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, weight: Number(e.target.value) } : item,
                        ),
                      )
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Maks. ball</label>
                  <input
                    type="number"
                    step={0.5}
                    min={1}
                    value={q.max_score}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, max_score: Number(e.target.value) } : item,
                        ),
                      )
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Savol matni</label>
                <textarea
                  rows={2}
                  value={q.text_uz}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) => (i === qIdx ? { ...item, text_uz: e.target.value } : item)),
                    )
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={q.is_sensitive}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, is_sensitive: e.target.checked } : item,
                        ),
                      )
                    }
                  />
                  Sezgir savol (`is_sensitive`)
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={q.allow_skip}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, allow_skip: e.target.checked } : item,
                        ),
                      )
                    }
                  />
                  O&apos;tkazib yuborish mumkin (`allow_skip`)
                </label>
              </div>

              {/* Answer options mini-table */}
              <div className="space-y-1.5 border-t border-slate-100 pt-2">
                <p className="text-[11px] font-bold uppercase text-slate-500">Javob variantlari</p>
                {q.answer_options.map((opt, oIdx) => (
                  <div key={`${opt.option_code}-${oIdx}`} className="grid grid-cols-12 gap-2 items-center">
                    <span className="col-span-1 text-center text-xs font-mono text-slate-500">
                      #{opt.option_code}
                    </span>
                    <input
                      type="text"
                      value={opt.label_uz}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === qIdx
                              ? {
                                  ...item,
                                  answer_options: item.answer_options.map((o, j) =>
                                    j === oIdx ? { ...o, label_uz: e.target.value } : o,
                                  ),
                                }
                              : item,
                          ),
                        )
                      }
                      className="col-span-8 rounded border border-slate-200 px-2 py-1 text-xs"
                    />
                    <div className="col-span-3">
                      {opt.is_prefer_not_to_answer ? (
                        <span className="text-[11px] font-semibold text-amber-800">
                          NULL (rad etish)
                        </span>
                      ) : (
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          value={opt.score ?? 0}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx
                                  ? {
                                      ...item,
                                      answer_options: item.answer_options.map((o, j) =>
                                        j === oIdx ? { ...o, score: Number(e.target.value) } : o,
                                      ),
                                    }
                                  : item,
                              ),
                            )
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Tab 3: Q10 Sleep Age Lookup Matrix */}
      {activeTab === 'q10_matrix' ? (
        <Card>
          <h2 className="text-base font-bold text-slate-900">
            Q10 (Uyqu davomiyligi) yosh guruhlari bo&apos;yicha ball jadvali
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Har bir yosh guruhi uchun uyqu soati variantining ballini (0–5) moslashtiring.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-3 text-left">Uyqu davomiyligi</th>
                  {AGE_GROUPS.map((g) => (
                    <th key={g.code} className="px-2 py-2 text-center">
                      {g.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(Q10_OPTION_LABELS).map(([optCode, optLabel]) => (
                  <tr key={optCode}>
                    <td className="py-2 pr-3 font-medium text-slate-800">
                      [{optCode}] {optLabel}
                    </td>
                    {AGE_GROUPS.map((g) => {
                      const val = ageMatrix.q10_sleep_duration?.[g.code]?.[optCode] ?? 0;
                      return (
                        <td key={g.code} className="px-2 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={5}
                            step={0.5}
                            value={val}
                            onChange={(e) => {
                              const nextNum = Number(e.target.value);
                              setAgeMatrix((prev) => ({
                                ...prev,
                                q10_sleep_duration: {
                                  ...(prev.q10_sleep_duration ?? ({} as Record<AgeGroupCode, Record<string, number>>)),
                                  [g.code]: {
                                    ...(prev.q10_sleep_duration?.[g.code] ?? {}),
                                    [optCode]: nextNum,
                                  },
                                },
                              }));
                            }}
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* Tab 4: Recommendations Editor */}
      {activeTab === 'recommendations' ? (
        <div className="space-y-4">
          {recommendations.map((rec, idx) => (
            <Card key={`${rec.id}-${idx}`} className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={rec.scope === 'general' ? 'green' : 'blue'}>{rec.scope}</Badge>
                <Badge tone="slate">{rec.domain}</Badge>
                <Badge tone="amber">{rec.target_level}</Badge>
              </div>
              <input
                type="text"
                value={rec.title_uz}
                onChange={(e) =>
                  setRecommendations((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, title_uz: e.target.value } : r)),
                  )
                }
                className="block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
              />
              <textarea
                rows={2}
                value={rec.body_uz}
                onChange={(e) =>
                  setRecommendations((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, body_uz: e.target.value } : r)),
                  )
                }
                className="block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </Card>
          ))}
        </div>
      ) : null}

      {/* Tab 5: Version History + Recompute Session */}
      {activeTab === 'versions' ? (
        <div className="space-y-5">
          <Card>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Metodika versiyalari tarixi
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {versions.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {v.code} — {v.label_uz}
                      </span>
                      <Badge tone={v.status === 'active' ? 'green' : 'slate'}>{v.status}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Chegaralar: Yuqori ≥ {v.thresholds.highMin}, O&apos;rta ≥ {v.thresholds.mediumMin} ·
                      Voyaga yetmaganlar roziligi: {v.minor_consent_config.required ? 'Majburiy' : "O'chirilgan"}
                    </p>
                    {v.notes_uz ? <p className="mt-0.5 text-xs text-slate-600">{v.notes_uz}</p> : null}
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(v.created_at).toLocaleString('uz-UZ')}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-bold text-slate-900">
              Tarixiy sessiyani o&apos;z metodika versiyasida qayta hisoblash
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Har bir sessiya o&apos;zining <code>methodology_version_id</code> versiyasi bo&apos;yicha
              qayta hisoblanadi va audit jurnaliga yoziladi.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                type="number"
                min={1}
                value={recomputeSessionId}
                onChange={(e) => setRecomputeSessionId(e.target.value)}
                placeholder="Sessiya ID (masalan, 1)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <Button variant="outline" size="sm" onClick={() => void handleRecomputeSession()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Qayta hisoblash
              </Button>
            </div>
            {recomputeResult ? (
              <Alert tone="info" className="mt-3">
                {recomputeResult}
              </Alert>
            ) : null}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
