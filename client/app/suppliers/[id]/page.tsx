'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, ExternalLink } from 'lucide-react';

import { api } from '@/lib/api';
import { EXPOSURE_STYLES } from '@/lib/design';
import { formatDepth, formatNumber, formatPercent } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { DepthControl } from '@/components/layout/DepthControl';
import { Card, CardBody, CardHeader, Meter, StatTile } from '@/components/ui/primitives';
import {
  CriticalityBadge,
  ExposureBadge,
  RiskScoreBadge,
  SeverityBadge,
  SoleSourceBadge
} from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState, GraphSkeleton, StatTileSkeleton } from '@/components/ui/states';
import { GraphViewer } from '@/components/graph/GraphViewer';
import { GraphLegend } from '@/components/graph/GraphLegend';

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const supplierId = params.id;
  const [depth, setDepth] = useState(3);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['supplier-impact', supplierId, depth],
    queryFn: () => api.supplierImpact(supplierId, depth),
    enabled: Boolean(supplierId)
  });

  return (
    <Page>
      <Link href="/suppliers" className="link-quiet mb-4 inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Suppliers
      </Link>

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <>
          <div className="mb-6 h-16 w-full max-w-md animate-pulse rounded-md bg-line-subtle" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <StatTileSkeleton key={index} />
            ))}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <CardSkeleton className="lg:col-span-2" rows={5} />
            <CardSkeleton rows={4} />
          </div>
          <GraphSkeleton className="mt-4 h-[420px]" />
        </>
      ) : (
        <>
          {/* -------------------------------------------------------- header */}
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="label-eyebrow mb-1.5">Tier {data.supplier.tier} supplier</p>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{data.supplier.name}</h1>
              <p className="mt-1 text-sm text-ink-muted">
                {data.supplier.specialisation} · {data.supplier.country} ({data.supplier.region})
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <RiskScoreBadge score={data.supplier.countryRiskScore} label="Country risk" />
                {data.risks.map((risk) => (
                  <SeverityBadge key={risk.id} severity={risk.severity} />
                ))}
              </div>
            </div>
            <DepthControl value={depth} onChange={setDepth} label="Downstream depth" />
          </div>

          {/* ------------------------------------------------ impact stats */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile
              label="Products at risk"
              value={formatNumber(data.summary.affectedProducts)}
              hint="if this supplier stops"
              accent="bg-node-product"
            />
            <StatTile
              label="Components"
              value={formatNumber(data.summary.affectedParts)}
              accent="bg-node-part"
            />
            <StatTile
              label="Sole-sourced"
              value={formatNumber(data.summary.soleSourcedParts)}
              hint="no alternate supplier"
            />
            <StatTile label="Reliability" value={`${data.supplier.reliabilityScore}`} hint="score out of 100" />
            <StatTile label="Lead time" value={`${data.supplier.leadTimeDays}d`} hint="quoted" />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {/* ---------------------------------------- downstream products */}
            <Card className="lg:col-span-2">
              <CardHeader
                eyebrow="Blast radius"
                title="Products that would be affected"
                description="Following DEPENDS_ON downstream, so customers of this supplier's customers are included."
              />
              {data.products.length === 0 ? (
                <EmptyState
                  title="No downstream products"
                  description={`Nothing depends on this supplier within ${depth} tiers.`}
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
                          <p className="truncate text-sm font-medium text-ink">{product.name}</p>
                          <p className="tabular mt-0.5 text-xs text-ink-faint">
                            {product.sku} · {formatDepth(product.minDepth)} · {product.partCount} part
                            {product.partCount === 1 ? '' : 's'}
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

            <div className="space-y-4">
              {/* ------------------------------------- dependency position */}
              <Card>
                <CardHeader eyebrow="Position" title="Dependency chain" />
                <CardBody className="space-y-4">
                  <div>
                    <p className="label-eyebrow mb-1.5">Depends on (upstream)</p>
                    {data.supplier.upstream.length === 0 ? (
                      <p className="text-sm text-ink-faint">
                        No upstream suppliers — this is a root of the dependency chain.
                      </p>
                    ) : (
                      <ul className="space-y-1">
                        {data.supplier.upstream.map((upstream) => (
                          <li key={upstream.id}>
                            <Link
                              href={`/suppliers/${upstream.id}`}
                              className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-brand-700 hover:underline"
                            >
                              {upstream.name}
                              {upstream.country ? (
                                <span className="text-ink-faint"> · {upstream.country}</span>
                              ) : null}
                              <ArrowUpRight className="h-3 w-3" aria-hidden />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="border-t border-line-subtle pt-3">
                    <p className="label-eyebrow mb-1.5">Depended on by (downstream)</p>
                    {data.supplier.dependents.length === 0 ? (
                      <p className="text-sm text-ink-faint">No other supplier depends on this one.</p>
                    ) : (
                      <ul className="space-y-1">
                        {data.supplier.dependents.map((dependent) => (
                          <li key={dependent.id}>
                            <Link
                              href={`/suppliers/${dependent.id}`}
                              className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-brand-700 hover:underline"
                            >
                              {dependent.name}
                              <ArrowUpRight className="h-3 w-3" aria-hidden />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardBody>
              </Card>

              {/* ------------------------------------------- parts supplied */}
              <Card>
                <CardHeader eyebrow="Catalogue" title="Parts supplied" />
                {data.supplier.parts.length === 0 ? (
                  <EmptyState title="No parts recorded" description="This supplier has no SUPPLIED_BY edges." />
                ) : (
                  <ul className="divide-y divide-line-subtle">
                    {data.supplier.parts.map((part) => (
                      <li key={part.id} className="px-5 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{part.name}</p>
                            <p className="tabular mt-0.5 text-xs text-ink-faint">{part.partNumber}</p>
                          </div>
                          <CriticalityBadge criticality={part.criticality} />
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Meter
                            value={part.allocationPercent}
                            tone={part.soleSource ? 'bg-orange-500' : 'bg-brand-500'}
                            className="flex-1"
                          />
                          <span className="tabular w-9 text-right text-xs font-medium text-ink">
                            {formatPercent(part.allocationPercent)}
                          </span>
                          {part.soleSource ? <SoleSourceBadge /> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>

          {/* -------------------------------------------------- impact graph */}
          <Card className="mt-4 overflow-hidden">
            <CardHeader
              eyebrow="Visualisation"
              title="Downstream impact network"
              action={
                <Link
                  href={`/explorer?node=${data.supplier.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
                >
                  Open in explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            />
            <GraphViewer
              graph={data.graph}
              height={440}
              selectedId={data.supplier.id}
              className="rounded-none border-0 border-t border-line-subtle"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3">
              <GraphLegend />
              <p className="tabular text-xs text-ink-faint">
                {data.graph.nodes.length} nodes · {data.graph.edges.length} relationships
              </p>
            </div>
          </Card>
        </>
      )}
    </Page>
  );
}
