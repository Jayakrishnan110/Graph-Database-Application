'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, TriangleAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { EXPOSURE_STYLES, cn } from '@/lib/design';
import { formatDepth, formatNumber, pluralise } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { Card, CardBody, CardHeader, Meter, PageHeading, StatTile } from '@/components/ui/primitives';
import { ExposureBadge, SeverityBadge, StatusBadge } from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState, StatTileSkeleton } from '@/components/ui/states';

export default function DashboardPage() {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', 3],
    queryFn: () => api.dashboard(3)
  });

  return (
    <Page>
      <PageHeading
        eyebrow="Overview"
        title="Supply network dashboard"
        description="Products ranked by exposure to active disruptions, and the suppliers the most of the catalogue depends on — both computed by traversing the graph to three supplier tiers."
      />

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {isPending
              ? Array.from({ length: 6 }).map((_, index) => <StatTileSkeleton key={index} />)
              : [
                  { label: 'Products', value: data.stats.products, accent: 'bg-node-product' },
                  { label: 'Parts', value: data.stats.parts, accent: 'bg-node-part' },
                  { label: 'Suppliers', value: data.stats.suppliers, accent: 'bg-node-supplier' },
                  { label: 'Countries', value: data.stats.countries, accent: 'bg-node-country' },
                  {
                    label: 'Active risks',
                    value: data.stats.activeRisks,
                    accent: 'bg-node-risk',
                    hint: `${data.stats.risks} tracked`
                  },
                  {
                    label: 'Relationships',
                    value: data.stats.relationships,
                    hint: `${data.relationshipBreakdown.length} types`
                  }
                ].map((stat) => (
                  <StatTile
                    key={stat.label}
                    label={stat.label}
                    value={formatNumber(stat.value)}
                    hint={stat.hint}
                    accent={stat.accent}
                  />
                ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {/* ------------------------------------------- highest exposure */}
            {isPending ? (
              <CardSkeleton rows={6} />
            ) : (
              <Card>
                <CardHeader
                  eyebrow="Blast radius"
                  title="Highest product exposure"
                  description="Scored across every active risk event."
                  action={
                    <Link href="/products" className="link-quiet text-xs">
                      All products →
                    </Link>
                  }
                />
                {data.highRiskProducts.length === 0 ? (
                  <EmptyState
                    title="No exposed products"
                    description="No active risk event currently reaches a product within three supplier tiers."
                  />
                ) : (
                  <ul className="divide-y divide-line-subtle">
                    {data.highRiskProducts.map((product) => (
                      <li key={product.id}>
                        <Link
                          href={`/products/${product.id}`}
                          className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-canvas"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{product.name}</p>
                            <p className="tabular mt-0.5 truncate text-xs text-ink-faint">
                              {product.sku} · {pluralise(product.riskCount, 'active risk')}
                              {product.topRisk ? (
                                <>
                                  {' · driven by '}
                                  <span className="font-medium text-ink-muted">{product.topRisk.title}</span>
                                </>
                              ) : null}
                            </p>
                          </div>
                          <div className="w-24 shrink-0">
                            <Meter
                              value={product.exposureScore}
                              tone={EXPOSURE_STYLES[product.exposure].bar}
                            />
                          </div>
                          <ExposureBadge exposure={product.exposure} score={product.exposureScore} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {/* --------------------------------------- critical suppliers */}
            {isPending ? (
              <CardSkeleton rows={6} />
            ) : (
              <Card>
                <CardHeader
                  eyebrow="Concentration"
                  title="Critical suppliers"
                  description="Ranked by products reachable through them, including indirect tiers."
                  action={
                    <Link href="/suppliers" className="link-quiet text-xs">
                      All suppliers →
                    </Link>
                  }
                />
                <ul className="divide-y divide-line-subtle">
                  {data.criticalSuppliers.map((supplier) => (
                    <li key={supplier.id}>
                      <Link
                        href={`/suppliers/${supplier.id}`}
                        className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-canvas"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                            {supplier.name}
                            {supplier.singlePointOfFailure ? (
                              <TriangleAlert
                                className="h-3.5 w-3.5 shrink-0 text-orange-600"
                                aria-label="Sole source for at least one part"
                              />
                            ) : null}
                          </p>
                          <p className="tabular mt-0.5 text-xs text-ink-faint">
                            {supplier.country} · {formatDepth(supplier.closestTier)} · reliability{' '}
                            {supplier.reliabilityScore}
                          </p>
                        </div>
                        <span className="tabular shrink-0 text-right text-sm font-semibold text-ink">
                          {supplier.affectedProducts}
                          <span className="ml-1 text-xs font-normal text-ink-faint">products</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          {/* --------------------------------------------------- risk feed */}
          <div className="mt-6">
            {isPending ? (
              <CardSkeleton rows={5} />
            ) : (
              <Card>
                <CardHeader
                  eyebrow="Watchlist"
                  title="Tracked disruptions"
                  action={
                    <Link href="/risks" className="link-quiet text-xs">
                      All risks →
                    </Link>
                  }
                />
                <div className="scroll-x">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-b border-line-subtle text-left">
                        <th className="label-eyebrow px-5 py-2 font-semibold">Event</th>
                        <th className="label-eyebrow px-5 py-2 font-semibold">Severity</th>
                        <th className="label-eyebrow px-5 py-2 font-semibold">Status</th>
                        <th className="label-eyebrow px-5 py-2 text-right font-semibold">Suppliers</th>
                        <th className="label-eyebrow px-5 py-2 text-right font-semibold">Components</th>
                        <th className="label-eyebrow px-5 py-2 text-right font-semibold">Products</th>
                        <th className="px-5 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle">
                      {data.risks.map((risk) => (
                        <tr key={risk.id} className="transition-colors hover:bg-canvas">
                          <td className="px-5 py-3">
                            <p className="font-medium text-ink">{risk.title}</p>
                            <p className="mt-0.5 text-xs text-ink-faint">
                              {risk.countries.map((c) => c.name).join(', ')}
                            </p>
                          </td>
                          <td className="px-5 py-3">
                            <SeverityBadge severity={risk.severity} />
                          </td>
                          <td className="px-5 py-3">
                            <StatusBadge status={risk.status} />
                          </td>
                          <td className="tabular px-5 py-3 text-right text-ink-muted">
                            {risk.impact.supplierDependencies}
                          </td>
                          <td className="tabular px-5 py-3 text-right text-ink-muted">
                            {risk.impact.affectedParts}
                          </td>
                          <td
                            className={cn(
                              'tabular px-5 py-3 text-right font-semibold',
                              risk.impact.affectedProducts > 0 ? 'text-ink' : 'text-ink-faint'
                            )}
                          >
                            {risk.impact.affectedProducts}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Link
                              href={`/risks/${risk.id}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                            >
                              Analyse
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>

          {/* ------------------------------------------- relationship mix */}
          {!isPending ? (
            <Card className="mt-6">
              <CardHeader
                eyebrow="Graph shape"
                title="Relationships by type"
                description="What the seeded network actually contains."
              />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.relationshipBreakdown.map((relationship) => {
                  const max = Math.max(...data.relationshipBreakdown.map((r) => r.count));
                  return (
                    <div key={relationship.type}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <code className="font-mono text-xs text-ink-muted">{relationship.type}</code>
                        <span className="tabular text-xs font-semibold text-ink">{relationship.count}</span>
                      </div>
                      <Meter value={(relationship.count / max) * 100} tone="bg-brand-500" />
                    </div>
                  );
                })}
              </CardBody>
            </Card>
          ) : null}
        </>
      )}
    </Page>
  );
}
