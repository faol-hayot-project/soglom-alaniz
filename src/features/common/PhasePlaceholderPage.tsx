import { ArrowLeft, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export interface PhasePlaceholderPageProps {
  title: string;
  description: string;
  phaseLabel: string;
}

export function PhasePlaceholderPage({
  title,
  description,
  phaseLabel,
}: PhasePlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 lg:px-8">
      <Card className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
          <Wrench className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="mt-4">
          <Badge tone="blue">{phaseLabel}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6 flex justify-center">
          <ButtonLink to="/" variant="outline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Bosh sahifaga qaytish
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
