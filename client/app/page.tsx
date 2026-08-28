'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, GitBranch, Layers, ShieldAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { formatNumber, pluralise } from '@/lib/format';
import { Container } from '@/components/layout/Container';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { ButtonLink, Card, StatTile } from '@/components/ui/primitives';
import { SeverityBadge } from '@/components/ui/badges';
import { CardSkeleton, ErrorState, StatTileSkeleton } from '@/components/ui/states';

const VALUE_PROPS = [
  {
    icon: ShieldAlert,
    title: 'Blast radius, not a spreadsheet',
    body: 'Pick a disruption and see every product it can reach, however many supplier tiers sit in between.'
  },
  {
    icon: GitBranch,
    title: 'Dependency paths you can read',
    body: 'Trace the exact chain that links a finished product to an upstream supplier it never buys from directly.'
  },
  {
    icon: Layers,
    title: 'Single points of failure',
    body: 'Rank suppliers by how much of the catalogue quietly depends on them, including indirect tiers.'
  }
];

export default function HomePage() {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', 3],
    queryFn: () => api.dashboard(3)
  });

  const activeRisks = (data?.risks ?? []).filter((risk) => risk.status === 'ACTIVE').slice(0, 3);

  return (
    <>
      {/* ---------------------------------------------------------------- hero */}
      <section className="border-b border-line bg-surface">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <span className="label-eyebrow inline-flex items-center gap-2 rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
              Graph-powered supply chain intelligence
            </span>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">
              Understand your supply-chain dependencies before disruptions become problems.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
              A product can look perfectly healthy while one of its component suppliers depends on another
              supplier in a region that just went offline. SupplyGraph models those dependencies as a graph and
              lets you walk them.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="w-full sm:max-w-md">
                <GlobalSearch size="lg" placeholder="Search a product or supplier…" />
              </div>
              <ButtonLink href="/explorer" size="lg" className="shrink-0">
                Explore network
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>

      <Container className="py-10">
        {/* ------------------------------------------------------------ overview */}
        <h2 className="label-eyebrow mb-3">Network overview</h2>
        {isError ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {isPending
                ? Array.from({ length: 5 }).map((_, index) => <StatTileSkeleton key={index} />)
                : [
                    { label: 'Products', value: data.stats.products, accent: 'bg-node-product' },
                    { label: 'Parts', value: data.stats.parts, accent: 'bg-node-part' },
                    { label: 'Suppliers', value: data.stats.suppliers, accent: 'bg-node-supplier' },
                    { label: 'Countries', value: data.stats.countries, accent: 'bg-node-country' },
                    { label: 'Risk events', value: data.stats.risks, accent: 'bg-node-risk' }
                  ].map((stat) => (
                    <StatTile
                      key={stat.label}
                      label={stat.label}
                      value={formatNumber(stat.value)}
                      accent={stat.accent}
                    />
                  ))}
            </div>

            {/* ------------------------------------------------------ active risks */}
            <div className="mt-10">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-ink">Active supply chain risks</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    Each figure below is a live traversal, not a stored rollup.
                  </p>
                </div>
                <Link href="/risks" className="link-quiet shrink-0 text-sm">
                  All risks →
                </Link>
              </div>

              {isPending ? (
                <div className="grid gap-3 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <CardSkeleton key={index} rows={2} />
                  ))}
                </div>
              ) : (
                <div className="grid gap-3 lg:grid-cols-3">
                  {activeRisks.map((risk) => (
                    <Card key={risk.id} className="flex flex-col transition-shadow hover:shadow-raised">
                      <div className="flex-1 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <SeverityBadge severity={risk.severity} />
                          <span className="text-2xs uppercase tracking-wide text-ink-faint">
                            {risk.countries.map((c) => c.code).join(' · ')}
                          </span>
                        </div>
                        <h3 className="mt-3 text-sm font-semibold leading-snug text-ink">{risk.title}</h3>
                        <p className="tabular mt-2 text-sm text-ink-muted">
                          {pluralise(risk.impact.directSuppliers, 'supplier')} →{' '}
                          {pluralise(risk.impact.affectedParts, 'component')} →{' '}
                          <span className="font-semibold text-ink">
                            {pluralise(risk.impact.affectedProducts, 'product')}
                          </span>{' '}
                          affected
                        </p>
                      </div>
                      <Link
                        href={`/risks/${risk.id}`}
                        className="flex items-center justify-between border-t border-line-subtle px-5 py-3 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50"
                      >
                        Explore impact
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ------------------------------------------------------- value props */}
        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {VALUE_PROPS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-card border border-line bg-surface p-5 shadow-card">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-700">
                <Icon className="h-4.5 w-4.5" aria-hidden />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{body}</p>
            </div>
          ))}
        </div>
      </Container>
    </>
  );
}
