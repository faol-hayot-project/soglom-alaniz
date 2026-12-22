import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { clientEnv } from '@/lib/env';
import { useAuth } from '@/features/auth/AuthProvider';
import { DemographicsStep, type DemographicsFormValues } from '@/features/test/DemographicsStep';
import { MinorConsentStep, type GuardianRole } from '@/features/test/MinorConsentStep';
import { QuestionRunnerStep } from '@/features/test/QuestionRunnerStep';
import { ReviewConfirmStep } from '@/features/test/ReviewConfirmStep';
import {
  abandonSession,
  createDemographicsAndSession,
  fetchActiveMethodology,
  fetchInProgressSession,
  saveUserAnswer,
  submitSessionForBackendScoring,
  updateSessionStep,
  type ActiveMethodologyBundle,
  type ResumableSessionBundle,
} from '@/features/test/testApi';
import type {
  AnswerOptionRow,
  DemographicsRow,
  QuestionWithOptions,
  TestSessionRow,
  UserAnswerRow,
} from '@/lib/database.types';

type FlowStep = 'loading' | 'resume_prompt' | 'demographics' | 'minor_consent' | 'questions' | 'review';

export function TestPage() {
  const navigate = useNavigate();
  const { user, profile, loading: authLoading, ensureAnonymousSession } = useAuth();

  const [step, setStep] = useState<FlowStep>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeMethodology, setActiveMethodology] = useState<ActiveMethodologyBundle | null>(null);
  const [resumable, setResumable] = useState<ResumableSessionBundle | null>(null);

  const [pendingDemo, setPendingDemo] = useState<DemographicsFormValues | null>(null);
  const [session, setSession] = useState<TestSessionRow | null>(null);
  const [demographics, setDemographics] = useState<DemographicsRow | null>(null);
  const [sessionMethodology, setSessionMethodology] = useState<ActiveMethodologyBundle | null>(null);
  const [answersByQuestionId, setAnswersByQuestionId] = useState<Map<number, UserAnswerRow>>(
    () => new Map(),
  );
  const [currentIndex, setCurrentIndex] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  const initialize = useCallback(async () => {
    if (!clientEnv.isSupabaseConfigured) {
      setLoadError("Supabase muhit o'zgaruvchilari sozlanmagan.");
      setStep('demographics');
      return;
    }

    setStep('loading');
    setLoadError(null);
    try {
      const [methodology, inProgress] = await Promise.all([
        fetchActiveMethodology(),
        user ? fetchInProgressSession(user.id) : Promise.resolve(null),
      ]);

      setActiveMethodology(methodology);
      if (inProgress) {
        setResumable(inProgress);
        setStep('resume_prompt');
      } else {
        setStep('demographics');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Testni yuklashda xatolik yuz berdi");
      setStep('demographics');
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void initialize();
    }
  }, [authLoading, initialize]);

  async function startSessionWithDemographics(
    values: DemographicsFormValues,
    isMinor: boolean,
    guardianConsentGiven: boolean,
    guardianRole: GuardianRole | null,
  ) {
    if (!activeMethodology) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const { user: activeUser } = await ensureAnonymousSession();
      const created = await createDemographicsAndSession({
        userId: activeUser.id,
        methodologyVersionId: activeMethodology.version.id,
        age: values.age,
        sex: values.sex,
        regionCode: values.regionCode,
        district: values.district,
        researchConsent: true,
        isMinor,
        guardianConsentGiven,
        guardianRole,
      });

      setDemographics(created.demographics);
      setSession(created.session);
      setSessionMethodology(activeMethodology);
      setAnswersByQuestionId(new Map());
      setCurrentIndex(0);
      setStep('questions');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Sessiyani yaratib bo'lmadi");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDemographicsSubmit(values: DemographicsFormValues) {
    if (!activeMethodology) return;
    const cfg = activeMethodology.version.minor_consent_config;
    const adultAge = cfg.adultAge ?? 18;
    const isMinor = values.age < adultAge;

    if (isMinor && cfg.required) {
      setPendingDemo(values);
      setFormError(null);
      setStep('minor_consent');
      return;
    }

    void startSessionWithDemographics(values, isMinor, false, null);
  }

  function handleMinorConfirm(guardianRole: GuardianRole) {
    if (!pendingDemo) return;
    void startSessionWithDemographics(pendingDemo, true, true, guardianRole);
  }

  function handleResumeExisting() {
    if (!resumable) return;
    setSession(resumable.session);
    setDemographics(resumable.demographics);
    setSessionMethodology(resumable.methodology);

    const map = new Map<number, UserAnswerRow>();
    for (const ans of resumable.answers) {
      map.set(ans.question_id, ans);
    }
    setAnswersByQuestionId(map);

    const safeIdx = Math.min(
      Math.max(0, resumable.session.current_step - 1),
      Math.max(0, resumable.methodology.questions.length - 1),
    );
    setCurrentIndex(safeIdx);
    setStep('questions');
  }

  async function handleStartFresh() {
    if (!resumable) {
      setStep('demographics');
      return;
    }
    setSubmitting(true);
    try {
      await abandonSession(resumable.session.id);
      setResumable(null);
      setStep('demographics');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Sessiyani bekor qilib bo'lmadi");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelectOption(question: QuestionWithOptions, option: AnswerOptionRow) {
    if (!session || !user) return;
    setSavingState('saving');
    setSaveError(null);
    try {
      const saved = await saveUserAnswer({
        sessionId: session.id,
        userId: user.id,
        questionId: question.id,
        option,
        currentStep: currentIndex + 1,
      });
      setAnswersByQuestionId((prev) => {
        const next = new Map(prev);
        next.set(question.id, saved);
        return next;
      });
      setSavingState('saved');
    } catch (err) {
      setSavingState('error');
      setSaveError(err instanceof Error ? err.message : "Javobni saqlashda xatolik yuz berdi");
    }
  }

  async function handleSkipQuestion(question: QuestionWithOptions) {
    if (!session || !user) return;
    setSavingState('saving');
    setSaveError(null);
    try {
      const saved = await saveUserAnswer({
        sessionId: session.id,
        userId: user.id,
        questionId: question.id,
        option: null,
        currentStep: currentIndex + 1,
      });
      setAnswersByQuestionId((prev) => {
        const next = new Map(prev);
        next.set(question.id, saved);
        return next;
      });
      setSavingState('saved');
      if (sessionMethodology && currentIndex < sessionMethodology.questions.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      }
    } catch (err) {
      setSavingState('error');
      setSaveError(err instanceof Error ? err.message : "O'tkazib yuborishni saqlab bo'lmadi");
    }
  }

  function handleNavigate(nextIndex: number) {
    setCurrentIndex(nextIndex);
    if (session) {
      void updateSessionStep(session.id, nextIndex + 1);
    }
  }

  async function handleConfirmSubmit() {
    if (!session) return;
    setSubmitting(true);
    setFormError(null);
    setSubmitNotice(null);
    try {
      await submitSessionForBackendScoring(session.id);
      navigate(`/cabinet?session=${session.id}`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Natijani serverda hisoblashda xatolik yuz berdi',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {loadError ? (
        <Alert tone="error" title="Yuklashda xatolik" className="mx-auto mb-6 max-w-2xl">
          <p>{loadError}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => void initialize()}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Qayta urinish
          </Button>
        </Alert>
      ) : null}

      {step === 'loading' ? (
        <Card className="mx-auto flex max-w-xl flex-col items-center justify-center py-16">
          <Spinner label="Faol metodika va savollar yuklanmoqda..." />
        </Card>
      ) : null}

      {step === 'resume_prompt' && resumable ? (
        <Card className="mx-auto max-w-xl">
          <h1 className="text-xl font-bold text-slate-900">
            Tugallanmagan test sessiyasi topildi
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Siz avvalroq testni boshlab, <strong>{resumable.answers.length}</strong> /{' '}
            <strong>{resumable.methodology.questions.length}</strong> ta savolga javob bergansiz
            (oxirgi saqlangan qadam: {resumable.session.current_step}). Davom ettirasizmi yoki
            yangidan boshlaysizmi?
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button variant="primary" onClick={handleResumeExisting} disabled={submitting}>
              Kelgan joyidan davom ettirish
            </Button>
            <Button variant="outline" onClick={() => void handleStartFresh()} disabled={submitting}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Yangidan boshlash
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 'demographics' && activeMethodology ? (
        <DemographicsStep
          minorConsentConfig={activeMethodology.version.minor_consent_config}
          initialValues={pendingDemo ?? undefined}
          submitting={submitting}
          errorMessage={formError}
          onSubmit={handleDemographicsSubmit}
        />
      ) : null}

      {step === 'minor_consent' && activeMethodology && pendingDemo ? (
        <MinorConsentStep
          age={pendingDemo.age}
          config={activeMethodology.version.minor_consent_config}
          submitting={submitting}
          errorMessage={formError}
          onBack={() => setStep('demographics')}
          onConfirm={handleMinorConfirm}
        />
      ) : null}

      {step === 'questions' && session && sessionMethodology ? (
        <QuestionRunnerStep
          anonymousCode={profile?.anonymous_code ?? 'Anonim'}
          questions={sessionMethodology.questions}
          currentIndex={currentIndex}
          answersByQuestionId={answersByQuestionId}
          savingState={savingState}
          saveError={saveError}
          onSelectOption={handleSelectOption}
          onSkipQuestion={handleSkipQuestion}
          onNavigate={handleNavigate}
          onFinishToReview={() => setStep('review')}
        />
      ) : null}

      {step === 'review' && session && demographics && sessionMethodology ? (
        <ReviewConfirmStep
          anonymousCode={profile?.anonymous_code ?? 'Anonim'}
          demographics={demographics}
          questions={sessionMethodology.questions}
          answersByQuestionId={answersByQuestionId}
          completenessRules={sessionMethodology.version.completeness_rules}
          submitting={submitting}
          submitError={formError}
          submitNotice={submitNotice}
          onEditQuestion={(idx) => {
            setCurrentIndex(idx);
            setStep('questions');
          }}
          onBackToLast={() => setStep('questions')}
          onConfirmSubmit={handleConfirmSubmit}
        />
      ) : null}
    </div>
  );
}
