import { AlertTriangle, Info, ShieldCheck } from 'lucide-react';
import { MEDICAL_DISCLAIMER_UZ } from '@shared/constants/domains';

export interface DisclaimerBannerProps {
  text?: string;
  variant?: 'medical' | 'info' | 'privacy';
  className?: string;
}

export function DisclaimerBanner({
  text = MEDICAL_DISCLAIMER_UZ,
  variant = 'medical',
  className = '',
}: DisclaimerBannerProps) {
  const styles =
    variant === 'medical'
      ? 'border-amber-200 bg-amber-50/90 text-amber-950'
      : variant === 'privacy'
        ? 'border-emerald-200 bg-emerald-50/90 text-emerald-950'
        : 'border-blue-200 bg-blue-50/90 text-blue-950';

  const Icon =
    variant === 'medical' ? AlertTriangle : variant === 'privacy' ? ShieldCheck : Info;

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${styles} ${className}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
