'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { formatDate, pluralise } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { Card, PageHeading } from '@/components/ui/primitives';
import { RiskScoreBadge, SeverityBadge, StatusBadge } from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/states';

export default function RisksPage() {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['risks'],
    queryFn: () => api.risks()
  });

  return (
    <Page>
      <PageHeading
        eyebrow="Watchlist"
        title="Risk events"
        description="Disruptions are attached to the regions they affect. The impact figures on each card are produced by walking outward from those regions through supplier dependencies to finished products."
      />

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <CardSkeleton key={index} rows={3} />
          ))}
        </div>
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="No risk events tracked"
            description="Seed the database to populate the risk watchlist."
          />
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.map((risk) => (
            <Card key={risk.id} className="flex flex-col transition-shadow hover:shadow-raised">
              <div className="flex-1 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={risk.severity} />
                  <StatusBadge status={risk.status} />
                  <span className="label-eyebrow">{risk.type.replace(/_/g, ' ')}</span>
                  <span className="ml-auto text-xs text-ink-faint">{formatDate(risk.startedOn)}</span>
                </div>

                <h2 className="mt-3 text-base font-semibold leading-snug tracking-tight text-ink">
                  {risk.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{risk.description}</p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {risk.countries.map((country) => (
                    <RiskScoreBadge key={country.code} score={country.riskScore} label={country.name} />
                  ))}
                </div>

                <dl className="tabular mt-4 grid grid-cols-3 divide-x divide-line-subtle rounded-md bg-canvas py-2.5 text-center">
                  {[
                    { label: 'Suppliers', value: risk.impact.supplierDependencies },
                    { label: 'Components', value: risk.impact.affectedParts },
                    { label: 'Products', value: risk.impact.affectedProducts }
                  ].map((stat) => (
                    <div key={stat.label}>
                      <dd className="text-lg font-semibold text-ink">{stat.value}</dd>
                      <dt className="text-2xs uppercase tracking-wide text-ink-faint">{stat.label}</dt>
                    </div>
                  ))}
                </dl>
              </div>

              <Link
                href={`/risks/${risk.id}`}
                className="flex items-center justify-between border-t border-line-subtle px-5 py-3 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50"
              >
                Analyse impact · {pluralise(risk.impact.affectedProducts, 'product')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}
