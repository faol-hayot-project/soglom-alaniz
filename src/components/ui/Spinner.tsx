export interface SpinnerProps {
  label?: string;
  className?: string;
}

export function Spinner({ label = 'Yuklanmoqda...', className = '' }: SpinnerProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 text-sm text-slate-600 ${className}`} role="status">
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}
