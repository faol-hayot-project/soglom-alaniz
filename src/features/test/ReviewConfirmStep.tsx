import { ArrowLeft, CheckCircle2, Edit3, Send } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { DOMAIN_BY_KEY, LIFESTYLE_DOMAINS } from '@shared/constants/domains';
import { REGION_BY_CODE, SEX_BY_VALUE } from '@shared/constants/regions';
import type {
  CompletenessRules,
  DemographicsRow,
  QuestionWithOptions,
  UserAnswerRow,
} from '@/lib/database.types';

interface ReviewConfirmStepProps {
  anonymousCode: string;
  demographics: DemographicsRow;
  questions: QuestionWithOptions[];
  answersByQuestionId: Map<number, UserAnswerRow>;
  completenessRules: CompletenessRules;
  submitting: boolean;
  submitError: string | null;
  submitNotice: string | null;
  onEditQuestion: (index: number) => void;
  onBackToLast: () => void;
  onConfirmSubmit: () => Promise<void>;
}

export function ReviewConfirmStep({
  anonymousCode,
  demographics,
  questions,
  answersByQuestionId,
  completenessRules,
  submitting,
  submitError,
  submitNotice,
  onEditQuestion,
  onBackToLast,
  onConfirmSubmit,
}: ReviewConfirmStepProps) {
  let scoredCount = 0;
  let preferNotCount = 0;
  let skippedOrMissingCount = 0;

  const domainCounts = new Map<string, { answered: number; total: number }>();
  for (const d of LIFESTYLE_DOMAINS) {
    domainCounts.set(d.key, { answered: 0, total: 0 });
  }

  for (const q of questions) {
    const dc = domainCounts.get(q.domain) ?? { answered: 0, total: 0 };
    dc.total += 1;

    const ans = answersByQuestionId.get(q.id);
    if (!ans || ans.is_skipped) {
      skippedOrMissingCount += 1;
    } else if (ans.is_prefer_not_to_answer) {
      preferNotCount += 1;
    } else {
      scoredCount += 1;
      dc.answered += 1;
    }

    domainCounts.set(q.domain, dc);
  }

  const totalRatio = questions.length > 0 ? scoredCount / questions.length : 0;
  const insufficientDomains = LIFESTYLE_DOMAINS.filter((d) => {
    const dc = domainCounts.get(d.key);
    if (!dc || dc.total === 0) return false;
    return dc.answered / dc.total < completenessRules.minDomainRatio;
  });

  const willBeIncomplete =
    totalRatio < completenessRules.minTotalRatio || insufficientDomains.length > 0;

  const regionName = REGION_BY_CODE.get(demographics.region_code)?.nameUz ?? demographics.region_code;
  const sexName = SEX_BY_VALUE.get(demographics.sex)?.labelUz ?? demographics.sex;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="green">Yakuniy tekshiruv va tasdiqlash</Badge>
          <span className="text-xs font-semibold text-slate-600">Anonim ID: {anonymousCode}</span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
          Javoblaringizni tasdiqlang
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Istalgan savolning ustiga bosib javobingizni o&apos;zgartirishingiz mumkin. Tasdiqlagandan
          so&apos;ng natija serverda hisoblanadi.
        </p>

        {/* Summary KPIs */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center">
            <div className="text-2xl font-extrabold text-emerald-800">{scoredCount}</div>
            <div className="mt-0.5 text-xs font-medium text-emerald-900">Javob berilgan</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-center">
            <div className="text-2xl font-extrabold text-amber-900">{preferNotCount}</div>
            <div className="mt-0.5 text-xs font-medium text-amber-900">Aytishni xohlamadim</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
            <div className="text-2xl font-extrabold text-slate-700">{skippedOrMissingCount}</div>
            <div className="mt-0.5 text-xs font-medium text-slate-600">O&apos;tkazib yuborilgan</div>
          </div>
        </div>

        {/* Demographics summary */}
        <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
          <span>
            <strong>Yosh:</strong> {demographics.age} ({demographics.age_group})
          </span>
          <span>·</span>
          <span>
            <strong>Jins:</strong> {sexName}
          </span>
          <span>·</span>
          <span>
            <strong>Hudud:</strong> {regionName}
            {demographics.district ? `, ${demographics.district}` : ''}
          </span>
          {demographics.is_minor && demographics.guardian_consent_given ? (
            <>
              <span>·</span>
              <span className="font-semibold text-blue-700">Qonuniy vakil roziligi tasdiqlangan</span>
            </>
          ) : null}
        </div>

        {willBeIncomplete ? (
          <Alert tone="warning" title="Diqqat: Natija «To'liq emas» deb belgilanishi mumkin" className="mt-4">
            To&apos;liq STTI indeksi uchun kamida {Math.ceil(questions.length * completenessRules.minTotalRatio)} ta
            savolga va har bir yo&apos;nalishda kamida {Math.round(completenessRules.minDomainRatio * 100)}%
            savolga javob berilishi zarur.
            {insufficientDomains.length > 0 ? (
              <span className="mt-1 block">
                Yetarli javob berilmagan yo&apos;nalishlar:{' '}
                <strong>{insufficientDomains.map((d) => d.nameUz).join(', ')}</strong>.
              </span>
            ) : null}
          </Alert>
        ) : null}

        {submitError ? (
          <Alert tone="error" className="mt-4">
            {submitError}
          </Alert>
        ) : null}

        {submitNotice ? (
          <Alert tone="info" className="mt-4">
            {submitNotice}
          </Alert>
        ) : null}

        {/* Answer review list */}
        <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {questions.map((q, idx) => {
            const ans = answersByQuestionId.get(q.id);
            const selectedOpt = ans?.answer_option_id
              ? q.answer_options.find((o) => o.id === ans.answer_option_id)
              : null;
            const domainName = DOMAIN_BY_KEY.get(q.domain)?.shortNameUz ?? q.domain;

            let answerLabel = 'Javob berilmagan (o‘tkazib yuboriladi)';
            let statusTone = 'text-slate-500';
            if (ans?.is_skipped) {
              answerLabel = "O'tkazib yuborilgan (0 ball qilinmaydi)";
              statusTone = 'text-amber-800';
            } else if (ans?.is_prefer_not_to_answer) {
              answerLabel = 'Javob berishni xohlamayman (0 ball qilinmaydi)';
              statusTone = 'text-amber-800';
            } else if (selectedOpt) {
              answerLabel = selectedOpt.label_uz;
              statusTone = 'text-emerald-800 font-medium';
            }

            return (
              <div
                key={q.id}
                className="flex items-start justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-700">
                    Q{q.question_number} · {domainName}
                  </p>
                  <p className="mt-0.5 text-slate-900">{q.text_uz}</p>
                  <p className={`mt-1 flex items-center gap-1.5 text-xs ${statusTone}`}>
                    {selectedOpt && !ans?.is_prefer_not_to_answer ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : null}
                    <span>{answerLabel}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEditQuestion(idx)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Tahrirlash
                </button>
              </div>
            );
          })}
        </div>

        <DisclaimerBanner className="mt-5" />

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button type="button" variant="outline" onClick={onBackToLast} disabled={submitting}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Savollarga qaytish
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={submitting}
            onClick={() => void onConfirmSubmit()}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Hisoblanmoqda...' : 'Testni yakunlash va natijani hisoblash'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
