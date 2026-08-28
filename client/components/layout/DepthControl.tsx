'use client';

import { cn } from '@/lib/design';

/**
 * Traversal depth is a first-class control, not a hidden default: changing it
 * changes the `DEPENDS_ON` bound the database actually walks, and the user can
 * watch the blast radius grow.
 */
export function DepthControl({
  value,
  onChange,
  options = [0, 1, 2, 3, 4, 5],
  label = 'Supplier depth'
}: {
  value: number;
  onChange: (depth: number) => void;
  options?: number[];
  label?: string;
}) {
  return (
    <div>
      <span className="label-eyebrow mb-1.5 block">{label}</span>
      <div className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={value === option}
            className={cn(
              'tabular h-7 w-8 rounded-md text-xs font-semibold transition-colors',
              value === option ? 'bg-brand-600 text-white' : 'text-ink-muted hover:bg-canvas hover:text-ink'
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
