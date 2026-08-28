'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, TriangleAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { EXPOSURE_STYLES } from '@/lib/design';
import { formatDate, formatDepth, formatNumber } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { DepthControl } from '@/components/layout/DepthControl';
import { Card, CardHeader, Meter, StatTile } from '@/components/ui/primitives';
import { ExposureBadge, RiskScoreBadge, SeverityBadge, StatusBadge } from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState, GraphSkeleton, StatTileSkeleton } from '@/components/ui/states';
import { GraphViewer } from '@/components/graph/GraphViewer';
import { GraphLegend } from '@/components/graph/GraphLegend';

export default function RiskImpactPage() {
  const params = useParams<{ id: string }>();
  const riskId = params.id;
  const [depth, setDepth] = useState(3);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['risk-impact', riskId, depth],
    queryFn: () => api.riskImpact(riskId, depth),
    enabled: Boolean(riskId)
  });

  return (
    <Page>
      <Link href="/risks" className="link-quiet mb-4 inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Risk events
      </Link>

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <>
          <div className="mb-6 h-20 w-full max-w-2xl animate-pulse rounded-md bg-line-subtle" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <StatTileSkeleton key={index} />
            ))}
          </div>
          <GraphSkeleton className="mt-6 h-[480px]" />
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <CardSkeleton rows={5} />
            <CardSkeleton rows={5} />
          </div>
        </>
      ) : (
        <>
          {/* -------------------------------------------------------- header */}
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <SeverityBadge severity={data.risk.severity} />
                <StatusBadge status={data.risk.status} />
                <span className="label-eyebrow">{data.risk.type.replace(/_/g, ' ')}</span>
                <span className="text-xs text-ink-faint">· since {formatDate(data.risk.startedOn)}</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{data.risk.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{data.risk.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {data.countries.map((country) => (
                  <RiskScoreBadge key={country.code} score={country.riskScore} label={country.name} />
                ))}
              </div>
            </div>
            <DepthControl value={depth} onChange={setDepth} />
          </div>

          {/* --------------------------------------------- impact summary */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile
              label="Products affected"
              value={formatNumber(data.summary.affectedProducts)}
              hint={`${data.summary.highExposureProducts} at high exposure`}
              accent="bg-node-product"
            />
            <StatTile
              label="Supplier dependencies"
              value={formatNumber(data.summary.supplierDependencies)}
              accent="bg-node-supplier"
            />
            <StatTile
              label="Critical suppliers"
              value={formatNumber(data.summary.criticalSuppliers)}
              hint="sole source for a part"
            />
            <StatTile
              label="Dependency paths"
              value={formatNumber(data.summary.dependencyPaths)}
              hint={`≤ ${depth} supplier hops`}
            />
            <StatTile
              label="Regions affected"
              value={formatNumber(data.countries.length)}
              accent="bg-node-country"
            />
          </div>

          {/* ------------------------------------------------ blast radius */}
          <Card className="mt-6 overflow-hidden">
            <CardHeader
              eyebrow="Blast radius"
              title="How the disruption reaches finished products"
              description="Risk → region → exposed supplier → dependent suppliers → components → products, in one traversal."
              action={
                <Link
                  href={`/explorer?risk=${data.risk.id}&depth=${depth}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
                >
                  Open in explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            />
            <GraphViewer
              graph={data.graph}
              height={520}
              className="rounded-none border-0 border-t border-line-subtle"
              emptyMessage="This risk event has no path to any product within the selected depth."
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3">
              <GraphLegend />
              <p className="tabular text-xs text-ink-faint">
                {data.graph.nodes.length} nodes · {data.graph.edges.length} relationships
              </p>
            </div>
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* ------------------------------------------ exposed products */}
            <Card>
              <CardHeader
                eyebrow="Ranked"
                title="Highest exposure"
                description="Scored on severity, region risk, part criticality, allocation share and distance."
              />
              {data.products.length === 0 ? (
                <EmptyState
                  title="No affected products"
                  description={`This risk event has no path to any product within ${depth} supplier tiers. Try increasing the depth.`}
                />
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {data.products.map((product) => (
                    <li key={product.id}>
                      <Link
                        href={`/products/${product.id}`}
                        className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-canvas"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                            {product.name}
                            {product.soleSourced ? (
                              <TriangleAlert
                                className="h-3.5 w-3.5 shrink-0 text-orange-600"
                                aria-label="Includes a sole-sourced part"
                              />
                            ) : null}
                          </p>
                          <p className="tabular mt-0.5 text-xs text-ink-faint">
                            {product.sku} · {formatDepth(product.minDepth)} · {product.partCount} part
                            {product.partCount === 1 ? '' : 's'} · {product.pathCount} path
                            {product.pathCount === 1 ? '' : 's'}
                          </p>
                        </div>
                        <div className="w-20 shrink-0">
                          <Meter value={product.exposureScore} tone={EXPOSURE_STYLES[product.exposure].bar} />
                        </div>
                        <ExposureBadge exposure={product.exposure} score={product.exposureScore} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* ----------------------------------------- exposed suppliers */}
            <Card>
              <CardHeader
                eyebrow="Origin"
                title="Suppliers in the affected regions"
                description="The entry points of the disruption into the network."
              />
              {data.suppliers.length === 0 ? (
                <EmptyState
                  title="No suppliers in these regions"
                  description="No supplier is recorded as LOCATED_IN an affected country."
                />
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {data.suppliers.map((supplier) => (
                    <li key={supplier.id}>
                      <Link
                        href={`/suppliers/${supplier.id}`}
                        className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-canvas"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                            {supplier.name}
                            {supplier.singlePointOfFailure ? (
                              <span className="rounded bg-orange-50 px-1.5 py-0.5 text-2xs font-bold uppercase text-orange-800 ring-1 ring-inset ring-orange-200">
                                SPOF
                              </span>
                            ) : null}
                          </p>
                          <p className="tabular mt-0.5 text-xs text-ink-faint">
                            {supplier.country} · {supplier.specialisation} · reliability{' '}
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
              )}
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}
