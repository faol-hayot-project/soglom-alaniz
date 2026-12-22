import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Lock,
  SkipForward,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DOMAIN_BY_KEY } from '@shared/constants/domains';
import type { AnswerOptionRow, QuestionWithOptions, UserAnswerRow } from '@/lib/database.types';

interface QuestionRunnerStepProps {
  anonymousCode: string;
  questions: QuestionWithOptions[];
  currentIndex: number;
  answersByQuestionId: Map<number, UserAnswerRow>;
  savingState: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  onSelectOption: (question: QuestionWithOptions, option: AnswerOptionRow) => Promise<void>;
  onSkipQuestion: (question: QuestionWithOptions) => Promise<void>;
  onNavigate: (nextIndex: number) => void;
  onFinishToReview: () => void;
}

export function QuestionRunnerStep({
  anonymousCode,
  questions,
  currentIndex,
  answersByQuestionId,
  savingState,
  saveError,
  onSelectOption,
  onSkipQuestion,
  onNavigate,
  onFinishToReview,
}: QuestionRunnerStepProps) {
  const [showMethodNote, setShowMethodNote] = useState(false);

  const question = questions[currentIndex];
  if (!question) return null;

  const domainMeta = DOMAIN_BY_KEY.get(question.domain);
  const currentAnswer = answersByQuestionId.get(question.id);
  const totalQuestions = questions.length;
  const handledCount = answersByQuestionId.size;
  const progressPct = Math.round((handledCount / totalQuestions) * 100);

  const standardOptions = question.answer_options.filter((o) => !o.is_prefer_not_to_answer);
  const preferNotOption = question.answer_options.find((o) => o.is_prefer_not_to_answer) ?? null;

  const isLast = currentIndex === totalQuestions - 1;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Top status bar */}
      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">Anonim ID: {anonymousCode}</Badge>
            <span className="font-semibold text-slate-600">
              Savol {currentIndex + 1} / {totalQuestions}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-medium">
            {savingState === 'saving' ? (
              <span className="inline-flex items-center gap-1 text-blue-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saqlanmoqda...
              </span>
            ) : savingState === 'saved' ? (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Avtomatik saqlandi
              </span>
            ) : savingState === 'error' ? (
              <span className="text-red-600">Saqlashda xato</span>
            ) : (
              <span className="text-slate-500">
                Belgilangan: {handledCount}/{totalQuestions} ({progressPct}%)
              </span>
            )}
          </div>
        </div>

        <ProgressBar
          value={handledCount}
          max={totalQuestions}
          label={`Umumiy bajarilish (${handledCount} / ${totalQuestions} savol)`}
          className="mt-3"
        />

        {/* Quick jump navigator 1..20 */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="navigation" aria-label="Savollar ro'yxati">
          {questions.map((q, idx) => {
            const ans = answersByQuestionId.get(q.id);
            const isCurrent = idx === currentIndex;
            const isScored = ans && !ans.is_skipped && !ans.is_prefer_not_to_answer;
            const isMutedAns = ans && (ans.is_skipped || ans.is_prefer_not_to_answer);

            let pillClass = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100';
            if (isCurrent) {
              pillClass = 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-600/20';
            } else if (isScored) {
              pillClass = 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
            } else if (isMutedAns) {
              pillClass = 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setShowMethodNote(false);
                  onNavigate(idx);
                }}
                aria-label={`${idx + 1}-savol`}
                aria-current={isCurrent ? 'step' : undefined}
                className={`h-8 w-8 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${pillClass}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </Card>

      {saveError ? <Alert tone="error">{saveError}</Alert> : null}

      {/* Active Question Card */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">{domainMeta?.nameUz ?? question.domain}</Badge>
            {question.is_age_adjusted ? (
              <Badge tone="green">Yoshga mos baholanadi</Badge>
            ) : null}
            {question.is_sensitive ? (
              <Badge tone="amber">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Sezgir savol · Anonim
              </Badge>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setShowMethodNote((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Metodologik izoh
          </button>
        </div>

        <h2 className="mt-4 text-xl font-bold leading-snug text-slate-900 sm:text-2xl">
          {question.question_number}. {question.text_uz}
        </h2>

        {showMethodNote ? (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-blue-950">
            <strong>Metodologik izoh:</strong> {question.methodological_note_uz}
          </div>
        ) : null}

        {question.is_sensitive ? (
          <p className="mt-2.5 text-xs text-slate-500">
            Bu savol maxfiy va anonim tarzda saqlanadi. Xohlasangiz «Javob berishni xohlamayman»
            tanlashingiz mumkin — bu 0 ball sifatida hisoblanmaydi.
          </p>
        ) : null}

        {/* Standard answer options */}
        <div className="mt-6 space-y-2.5" role="radiogroup" aria-label={question.text_uz}>
          {standardOptions.map((opt) => {
            const isSelected =
              currentAnswer &&
              !currentAnswer.is_skipped &&
              currentAnswer.answer_option_id === opt.id;

            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={Boolean(isSelected)}
                onClick={() => void onSelectOption(question, opt)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-600/20'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:bg-slate-50'
                }`}
              >
                <span className="leading-snug">{opt.label_uz}</span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Prefer not to answer + Skip row (never counts as 0) */}
        <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {preferNotOption ? (
              <button
                type="button"
                onClick={() => void onSelectOption(question, preferNotOption)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  currentAnswer?.is_prefer_not_to_answer
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {currentAnswer?.is_prefer_not_to_answer ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                ) : null}
                {preferNotOption.label_uz}
              </button>
            ) : null}

            {question.allow_skip ? (
              <button
                type="button"
                onClick={() => void onSkipQuestion(question)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  currentAnswer?.is_skipped
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Savolni o&apos;tkazib yuborish
              </button>
            ) : null}
          </div>

          <span className="text-[11px] text-slate-500">
            O&apos;tkazib yuborilgan javoblar 0 ball qilinmaydi
          </span>
        </div>

        {/* Footer Back / Next navigation */}
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <Button
            type="button"
            variant="outline"
            disabled={currentIndex === 0}
            onClick={() => {
              setShowMethodNote(false);
              onNavigate(currentIndex - 1);
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Oldingi savol
          </Button>

          {isLast ? (
            <Button type="button" variant="primary" onClick={onFinishToReview}>
              Tekshirish va tasdiqlash
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              variant={currentAnswer ? 'primary' : 'secondary'}
              onClick={() => {
                setShowMethodNote(false);
                onNavigate(currentIndex + 1);
              }}
            >
              Keyingi savol
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
