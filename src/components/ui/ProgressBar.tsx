export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  tone?: 'green' | 'blue';
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'green',
  className = '',
}: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  const barColor = tone === 'blue' ? 'bg-blue-600' : 'bg-emerald-600';

  return (
    <div className={className}>
      {label ? (
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
          <span>{label}</span>
          <span className="font-semibold text-slate-900">{pct}%</span>
        </div>
      ) : null}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
