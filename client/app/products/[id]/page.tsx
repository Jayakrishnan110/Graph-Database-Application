'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Layers, TriangleAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { EXPOSURE_STYLES, riskScoreTone, cn } from '@/lib/design';
import { formatCurrency, formatDepth, formatNumber, formatPercent } from '@/lib/format';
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

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const productId = params.id;
  const [depth, setDepth] = useState(3);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['product-dependencies', productId, depth],
    queryFn: () => api.productDependencies(productId, depth),
    enabled: Boolean(productId)
  });

  return (
    <Page>
      <Link href="/products" className="link-quiet mb-4 inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Products
      </Link>

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <>
          <div className="mb-6 h-16 w-full max-w-md animate-pulse rounded-md bg-line-subtle" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <StatTileSkeleton key={index} />
            ))}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <CardSkeleton className="lg:col-span-2" rows={6} />
            <CardSkeleton rows={4} />
          </div>
          <GraphSkeleton className="mt-6 h-[420px]" />
        </>
      ) : (
        <>
          {/* -------------------------------------------------------- header */}
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="label-eyebrow mb-1.5">{data.product.category}</p>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{data.product.name}</h1>
              <p className="tabular mt-1 text-sm text-ink-muted">
                {data.product.sku} · {formatCurrency(data.product.price)}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-5">
              <div>
                <span className="label-eyebrow mb-1.5 block">Overall exposure</span>
                <ExposureBadge exposure={data.product.exposure} score={data.product.exposureScore} />
              </div>
              <DepthControl value={depth} onChange={setDepth} />
            </div>
          </div>

          {/* --------------------------------------------------- supply stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Parts" value={formatNumber(data.summary.partCount)} accent="bg-node-part" />
            <StatTile
              label="Direct suppliers"
              value={formatNumber(data.summary.supplierCount)}
              accent="bg-node-supplier"
            />
            <StatTile
              label="Upstream tiers"
              value={formatNumber(data.summary.upstreamSupplierCount)}
              hint={`within ${depth} hop${depth === 1 ? '' : 's'}`}
            />
            <StatTile
              label="Countries"
              value={formatNumber(data.summary.countryCount)}
              accent="bg-node-country"
            />
            <StatTile
              label="Sole-sourced"
              value={formatNumber(data.summary.soleSourcedParts)}
              hint="single supplier"
            />
            <StatTile
              label="Active risks"
              value={formatNumber(data.summary.activeRisks)}
              accent="bg-node-risk"
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {/* ------------------------------------------ bill of materials */}
            <Card className="lg:col-span-2">
              <CardHeader
                eyebrow="Bill of materials"
                title="Components and sourcing"
                description="Allocation shares come from the SUPPLIED_BY relationship."
              />
              {data.parts.length === 0 ? (
                <EmptyState title="No components recorded" description="This product has no REQUIRES edges." />
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {data.parts.map((part) => (
                    <li key={part.id} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-sm font-medium text-ink">
                            {part.name}
                            {part.critical ? (
                              <span className="rounded bg-red-50 px-1.5 py-0.5 text-2xs font-bold uppercase text-red-700 ring-1 ring-inset ring-red-200">
                                Critical line
                              </span>
                            ) : null}
                          </p>
                          <p className="tabular mt-0.5 text-xs text-ink-faint">
                            {part.partNumber} · {part.category ?? 'Uncategorised'}
                            {part.quantity ? ` · qty ${part.quantity}` : ''}
                          </p>
                        </div>
                        <CriticalityBadge criticality={part.criticality} />
                      </div>

                      <ul className="mt-2.5 space-y-1.5">
                        {part.suppliers.map((supplier) => (
                          <li key={supplier.id} className="flex items-center gap-3">
                            <Link
                              href={`/suppliers/${supplier.id}`}
                              className="min-w-0 flex-1 truncate text-xs text-ink-muted hover:text-brand-700 hover:underline"
                            >
                              {supplier.name}
                              <span className="text-ink-faint"> · {supplier.country}</span>
                            </Link>
                            <div className="w-20 shrink-0">
                              <Meter
                                value={supplier.allocationPercent}
                                tone={supplier.soleSource ? 'bg-orange-500' : 'bg-brand-500'}
                              />
                            </div>
                            <span className="tabular w-9 shrink-0 text-right text-xs font-medium text-ink">
                              {formatPercent(supplier.allocationPercent)}
                            </span>
                            {supplier.soleSource ? <SoleSourceBadge /> : null}
                          </li>
                        ))}
                        {part.suppliers.length === 0 ? (
                          <li className="text-xs text-orange-700">No supplier recorded for this part.</li>
                        ) : null}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              {/* ------------------------------------- country risk exposure */}
              <Card>
                <CardHeader eyebrow="Geography" title="Risk exposure by country" />
                <CardBody className="space-y-3">
                  {data.countries.map((country) => {
                    const tone = riskScoreTone(country.riskScore);
                    return (
                      <div key={country.code}>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-sm text-ink">{country.name}</span>
                          <RiskScoreBadge score={country.riskScore} />
                        </div>
                        <Meter value={country.riskScore} tone={tone.bar} />
                        <p className="tabular mt-1 text-2xs text-ink-faint">
                          {country.supplierCount} supplier{country.supplierCount === 1 ? '' : 's'} ·{' '}
                          {(() => {
                            // These are traversal distances, not the supplier's
                            // own tier property — say so, or the two get confused.
                            const hops = country.tiers ?? [1];
                            const min = Math.min(...hops);
                            const max = Math.max(...hops);
                            if (min === 1 && max === 1) return 'direct';
                            if (min === max) return `${min} hop${min === 1 ? '' : 's'} away`;
                            return `${min}–${max} hops away`;
                          })()}
                        </p>
                      </div>
                    );
                  })}
                  {data.countries.length === 0 ? (
                    <p className="text-sm text-ink-faint">No sourcing geography recorded.</p>
                  ) : null}
                </CardBody>
              </Card>

              {/* ------------------------------------------- active risks */}
              <Card>
                <CardHeader eyebrow="Disruptions" title="Risk events reaching this product" />
                {data.risks.length === 0 ? (
                  <EmptyState
                    title="No active exposure"
                    description={`No tracked risk event reaches this product within ${depth} supplier tiers.`}
                  />
                ) : (
                  <ul className="divide-y divide-line-subtle">
                    {data.risks.map((risk) => (
                      <li key={risk.id}>
                        <Link
                          href={`/risks/${risk.id}`}
                          className="block px-5 py-3 transition-colors hover:bg-canvas"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium leading-snug text-ink">{risk.title}</p>
                            <SeverityBadge severity={risk.severity} />
                          </div>
                          <p className="tabular mt-1 text-xs text-ink-faint">
                            {risk.countries.join(', ')} · {risk.affectedParts} part
                            {risk.affectedParts === 1 ? '' : 's'} · {risk.affectedSuppliers} supplier
                            {risk.affectedSuppliers === 1 ? '' : 's'}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>

          {/* ------------------------------------------------ upstream tiers */}
          <Card className="mt-4">
            <CardHeader
              eyebrow="Multi-hop"
              title="Upstream suppliers behind the tier-1 list"
              description="Suppliers this product never buys from directly, reached through DEPENDS_ON. A bill of materials cannot show these."
            />
            {data.upstreamSuppliers.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No upstream dependencies at this depth"
                description="Increase the supplier depth to walk further up the chain."
              />
            ) : (
              <div className="scroll-x">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-line-subtle text-left">
                      <th className="label-eyebrow px-5 py-2 font-semibold">Supplier</th>
                      <th className="label-eyebrow px-5 py-2 font-semibold">Country</th>
                      <th className="label-eyebrow px-5 py-2 font-semibold">Reached via</th>
                      <th className="label-eyebrow px-5 py-2 font-semibold">Distance</th>
                      <th className="label-eyebrow px-5 py-2 text-right font-semibold">Country risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {data.upstreamSuppliers.map((supplier) => (
                      <tr key={supplier.id} className="transition-colors hover:bg-canvas">
                        <td className="px-5 py-3">
                          <Link
                            href={`/suppliers/${supplier.id}`}
                            className="font-medium text-ink hover:text-brand-700 hover:underline"
                          >
                            {supplier.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-ink-faint">{supplier.specialisation}</p>
                        </td>
                        <td className="px-5 py-3 text-ink-muted">{supplier.country}</td>
                        <td className="px-5 py-3 text-xs text-ink-muted">{supplier.reachedVia.join(', ')}</td>
                        <td className="px-5 py-3">
                          <span className="tabular rounded bg-canvas px-2 py-0.5 text-xs font-medium text-ink-muted ring-1 ring-inset ring-line">
                            {formatDepth(supplier.hops)}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <RiskScoreBadge score={supplier.countryRiskScore} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* --------------------------------------------- dependency graph */}
          <Card className="mt-4 overflow-hidden">
            <CardHeader
              eyebrow="Visualisation"
              title="Dependency network"
              description="Every node and edge below came back from a single traversal rooted at this product."
              action={
                <Link
                  href={`/explorer?product=${data.product.id}&depth=${depth}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
                >
                  Open in explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            />
            <GraphViewer
              graph={data.graph}
              height={460}
              className="rounded-none border-0 border-t border-line-subtle"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3">
              <GraphLegend />
              <p className="tabular text-xs text-ink-faint">
                {data.graph.nodes.length} nodes · {data.graph.edges.length} relationships
              </p>
            </div>
          </Card>

          {data.summary.soleSourcedParts > 0 ? (
            <div className="mt-4 flex items-start gap-3 rounded-card border border-orange-200 bg-orange-50 p-4">
              <TriangleAlert className="mt-0.5 h-4.5 w-4.5 shrink-0 text-orange-700" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-orange-900">
                  {data.summary.soleSourcedParts} component
                  {data.summary.soleSourcedParts === 1 ? ' has' : 's have'} a single supplier
                </p>
                <p className="mt-0.5 text-sm text-orange-800">
                  A disruption at any of those suppliers halts this build with no second source to fall back on.
                </p>
              </div>
            </div>
          ) : null}
        </>
      )}
    </Page>
  );
}
