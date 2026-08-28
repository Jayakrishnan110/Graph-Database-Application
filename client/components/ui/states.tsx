'use client';

import { AlertTriangle, DatabaseZap, PlugZap, RefreshCw, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiRequestError } from '@/lib/api';
import { cn } from '@/lib/design';
import { Button } from './primitives';

/* -------------------------------------------------------------------------- */
/* Loading                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Skeletons mirror the shape of the content they stand in for, so the layout
 * does not jump when data lands.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-md bg-line-subtle', className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
    </div>
  );
}

export function StatTileSkeleton() {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3.5 shadow-card">
      <Skeleton className="h-2.5 w-16" />
      <Skeleton className="mt-2.5 h-7 w-12" />
      <Skeleton className="mt-2 h-2.5 w-20" />
    </div>
  );
}

export function CardSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('card', className)}>
      <div className="card-header">
        <div className="w-full">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="mt-2 h-2.5 w-52" />
        </div>
      </div>
      <div className="card-body space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="mt-1.5 h-2.5 w-1/4" />
            </div>
            <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function GraphSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('relative grid place-items-center rounded-card border border-line bg-surface', className)}>
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-0.5 w-10" />
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-0.5 w-10" />
          <Skeleton className="h-9 w-9 rounded-full" />
        </div>
        <p className="text-xs text-ink-faint">Tracing dependency paths…</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty / error                                                               */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = SearchX,
  className
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: typeof SearchX;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-canvas text-ink-faint ring-1 ring-line">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className="mt-3.5 text-sm font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * A dead database is the failure the assignment cares about most, so it gets its
 * own copy and icon rather than a generic "something went wrong".
 */
export function ErrorState({
  error,
  onRetry,
  className
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const apiError = error instanceof ApiRequestError ? error : null;
  const isDatabaseDown = apiError?.isDatabaseUnavailable ?? false;
  const isApiDown = apiError?.isApiUnreachable ?? false;
  const isNotFound = apiError?.isNotFound ?? false;

  // The three failures are distinct and point at different layers, so each gets
  // its own copy rather than a single catch-all.
  const { title, description, Icon } = isDatabaseDown
    ? {
        title: 'We could not load the network',
        description:
          'CognoDB is currently unreachable, so supply-chain data cannot be traversed. The service retries automatically — try again in a moment.',
        Icon: DatabaseZap
      }
    : isApiDown
      ? {
          title: 'We could not reach the API',
          description:
            apiError?.message ??
            'The SupplyGraph API did not respond. Check that it is running and that this origin is allowed by its CLIENT_URL setting.',
          Icon: PlugZap
        }
      : isNotFound
        ? {
            title: 'Not found',
            description: apiError?.message ?? 'That record does not exist in the graph.',
            Icon: SearchX
          }
        : {
            title: 'Something went wrong',
            description: apiError?.message ?? 'The request could not be completed.',
            Icon: AlertTriangle
          };

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-line bg-surface px-6 py-14 text-center shadow-card',
        className
      )}
      role="alert"
    >
      <span
        className={cn(
          'grid h-11 w-11 place-items-center rounded-full ring-1',
          isDatabaseDown || isApiDown ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-red-50 text-red-700 ring-red-200'
        )}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className="mt-3.5 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-muted">{description}</p>
      {apiError?.code && apiError.code !== 'UNKNOWN' ? (
        <code className="mt-2.5 rounded bg-canvas px-2 py-1 font-mono text-2xs text-ink-faint ring-1 ring-line">
          {apiError.code}
        </code>
      ) : null}
      {onRetry ? (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  );
}
