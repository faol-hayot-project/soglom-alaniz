import { CheckCircle2, Info, Sparkles, Star } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { DOMAIN_BY_KEY, LIFESTYLE_DOMAINS, type DomainKey } from '@shared/constants/domains';
import type { DiagnosticResultRow, RecommendationRow } from '@/lib/database.types';

interface RecommendationsViewProps {
  result: DiagnosticResultRow;
  recommendations: RecommendationRow[];
}

function getDomainLevel(pct: number | null): 'high' | 'medium' | 'needs_attention' {
  if (pct === null || pct < 50) return 'needs_attention';
  if (pct < 80) return 'medium';
  return 'high';
}

export function RecommendationsView({ result, recommendations }: RecommendationsViewProps) {
  const lowestSet = new Set<DomainKey>(result.lowest_domains);

  const generalRecs = recommendations.filter((r) => r.scope === 'general');
  const domainRecs = recommendations.filter((r) => r.scope === 'domain');

  // Sort domains: lowest 3 priority domains first, then remaining in ascending percentage order
  const orderedDomains = [...LIFESTYLE_DOMAINS].sort((a, b) => {
    const aPriority = result.lowest_domains.indexOf(a.key);
    const bPriority = result.lowest_domains.indexOf(b.key);
    if (aPriority !== -1 && bPriority !== -1) return aPriority - bPriority;
    if (aPriority !== -1) return -1;
    if (bPriority !== -1) return 1;
    return (result.domain_percentages[a.key] ?? 101) - (result.domain_percentages[b.key] ?? 101);
  });

  return (
    <div className="space-y-8">
      {/* Priority domain-driven recommendations */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Natijangizga mos shaxsiy yo&apos;nalish tavsiyalari
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Eng past ball olgan 3 ta yo&apos;nalish birinchi o&apos;ringa chiqarilgan.
            </p>
          </div>
          {result.lowest_domains.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {result.lowest_domains.map((dKey, idx) => (
                <Badge key={dKey} tone="amber">
                  <Star className="h-3 w-3" aria-hidden="true" />
                  Ustuvor #{idx + 1}: {DOMAIN_BY_KEY.get(dKey)?.shortNameUz ?? dKey}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {orderedDomains.map((domain) => {
            const pct = result.domain_percentages[domain.key];
            const score = result.domain_scores[domain.key];
            const targetLevel = getDomainLevel(pct);
            const isPriority = lowestSet.has(domain.key);

            const rec =
              domainRecs.find((r) => r.domain === domain.key && r.target_level === targetLevel) ??
              domainRecs.find((r) => r.domain === domain.key);

            const badgeTone =
              targetLevel === 'high' ? 'green' : targetLevel === 'medium' ? 'blue' : 'amber';
            const levelText =
              targetLevel === 'high'
                ? 'Yuqori'
                : targetLevel === 'medium'
                  ? "O'rta"
                  : "E'tibor talab";

            return (
              <Card
                key={domain.key}
                className={isPriority ? 'border-amber-300 ring-1 ring-amber-200/80' : ''}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{domain.nameUz}</span>
                    {isPriority ? <Badge tone="amber">Ustuvor</Badge> : null}
                  </div>
                  <Badge tone={badgeTone}>
                    {pct !== null ? `${pct}% (${score}/${domain.maxScore})` : "Ma'lumot yo'q"} · {levelText}
                  </Badge>
                </div>

                {rec ? (
                  <>
                    <h3 className="mt-3 text-base font-bold text-emerald-900">{rec.title_uz}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{rec.body_uz}</p>

                    {Array.isArray(rec.action_tips_uz) && rec.action_tips_uz.length > 0 ? (
                      <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                        {rec.action_tips_uz.map((tip) => (
                          <li key={tip} className="flex items-start gap-2">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {rec.medical_note_uz ? (
                      <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                        <span>{rec.medical_note_uz}</span>
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Ushbu yo&apos;nalish bo&apos;yicha tavsiya shabloni bazada topilmadi.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* General recommendations (6 areas from DB) */}
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          <h2 className="text-xl font-bold text-slate-900">
            6 ta asosiy yo&apos;nalish bo&apos;yicha umumiy tavsiyalar
          </h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {generalRecs.map((rec) => (
            <Card key={rec.id} className="bg-slate-50/50">
              <Badge tone="blue">{DOMAIN_BY_KEY.get(rec.domain)?.shortNameUz ?? rec.domain}</Badge>
              <h3 className="mt-2.5 text-sm font-bold text-slate-900">{rec.title_uz}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{rec.body_uz}</p>
              {Array.isArray(rec.action_tips_uz) && rec.action_tips_uz.length > 0 ? (
                <ul className="mt-3 space-y-1 text-xs text-slate-700">
                  {rec.action_tips_uz.map((tip) => (
                    <li key={tip} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ))}
        </div>
      </div>

      <DisclaimerBanner />
    </div>
  );
}
