import { ArrowRight } from 'lucide-react';
import { NODE_ROUTES, NODE_STYLES, cn } from '@/lib/design';
import type { PathStep } from '@/lib/types';
import Link from 'next/link';

/**
 * One resolved dependency path, rendered as an ordered chain rather than a
 * graph. The relationship type is shown on each connector because that is the
 * part a reviewer wants to check against the Cypher.
 */
export function PathTrail({
  steps,
  hops,
  label
}: {
  steps: PathStep[];
  hops: number;
  /** Set on the primary result to distinguish it from the alternates. */
  label?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-card border bg-surface p-4 shadow-card',
        label ? 'border-brand-200 ring-1 ring-brand-100' : 'border-line'
      )}
    >
      <p className="label-eyebrow mb-3">
        {label ? <span className="text-brand-700">{label} · </span> : null}
        {hops} hop{hops === 1 ? '' : 's'}
      </p>
      <ol className="flex flex-wrap items-stretch gap-y-3">
        {steps.map((step, index) => {
          const style = NODE_STYLES[step.type] ?? NODE_STYLES.unknown;
          const route = NODE_ROUTES[step.type]?.(step.id);
          const content = (
            <span
              className={cn(
                'flex h-full flex-col justify-center rounded-lg px-3 py-2 ring-1 ring-inset transition-colors',
                style.chip,
                route && 'hover:brightness-95'
              )}
            >
              <span className="text-2xs font-semibold uppercase tracking-wide opacity-70">
                {style.label}
              </span>
              <span className="text-sm font-semibold leading-tight">{step.label}</span>
            </span>
          );

          return (
            <li key={`${step.id}-${index}`} className="flex items-stretch">
              {index > 0 && step.via ? (
                <span className="flex flex-col items-center justify-center px-2 text-ink-faint">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  <span className="mt-0.5 font-mono text-[9px] uppercase leading-none tracking-wide">
                    {step.via.type}
                  </span>
                </span>
              ) : null}
              {route ? <Link href={route}>{content}</Link> : content}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
