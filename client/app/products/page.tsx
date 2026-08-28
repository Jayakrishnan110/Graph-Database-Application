'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, TriangleAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { EXPOSURE_STYLES, cn } from '@/lib/design';
import { formatCurrency, formatNumber } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { Card, Field, Meter, PageHeading, inputClass, selectClass } from '@/components/ui/primitives';
import { ExposureBadge } from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/states';
import type { Exposure } from '@/lib/types';

const RISK_ORDER: Record<Exposure, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export default function ProductsPage() {
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('all');
  const [risk, setRisk] = useState<'all' | Exposure>('all');

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['products'],
    queryFn: () => api.products()
  });

  const categories = useMemo(
    () => [...new Set((data ?? []).map((product) => product.category))].sort(),
    [data]
  );

  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (data ?? [])
      .filter((product) => {
        if (category !== 'all' && product.category !== category) return false;
        if (risk !== 'all' && product.supplyRisk !== risk) return false;
        if (!needle) return true;
        return (
          product.name.toLowerCase().includes(needle) || product.sku.toLowerCase().includes(needle)
        );
      })
      .sort(
        (a, b) => RISK_ORDER[a.supplyRisk] - RISK_ORDER[b.supplyRisk] || a.name.localeCompare(b.name)
      );
  }, [data, term, category, risk]);

  return (
    <Page>
      <PageHeading
        eyebrow="Catalogue"
        title="Products"
        description="Every finished product with its component count, sourcing footprint and how much of it is sole-sourced. Open one to walk its full dependency chain."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Search">
            <input
              className={inputClass}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Product name or SKU"
              type="search"
            />
          </Field>
        </div>
        <Field label="Category">
          <select className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Supply risk">
          <select
            className={selectClass}
            value={risk}
            onChange={(e) => setRisk(e.target.value as 'all' | Exposure)}
          >
            <option value="all">Any level</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </Field>
      </div>

      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isPending ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <CardSkeleton key={index} rows={3} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No products match these filters"
            description="Try clearing the search term or widening the supply-risk level."
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => (
            <Link
              key={product.id}
              href={`/products/${product.id}`}
              className="group flex flex-col rounded-card border border-line bg-surface p-5 shadow-card transition-all hover:border-line-strong hover:shadow-raised"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-ink">{product.name}</h3>
                  <p className="tabular mt-0.5 text-xs text-ink-faint">
                    {product.sku} · {product.category}
                  </p>
                </div>
                <ArrowUpRight
                  className="h-4 w-4 shrink-0 text-ink-faint transition-colors group-hover:text-brand-600"
                  aria-hidden
                />
              </div>

              <dl className="tabular mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Parts', value: product.partCount },
                  { label: 'Suppliers', value: product.supplierCount },
                  { label: 'Countries', value: product.countryCount }
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md bg-canvas py-2">
                    <dd className="text-base font-semibold text-ink">{formatNumber(stat.value)}</dd>
                    <dt className="text-2xs uppercase tracking-wide text-ink-faint">{stat.label}</dt>
                  </div>
                ))}
              </dl>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="label-eyebrow">Supply risk</span>
                  <ExposureBadge exposure={product.supplyRisk} />
                </div>
                <Meter
                  value={product.maxCountryRisk}
                  tone={EXPOSURE_STYLES[product.supplyRisk].bar}
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line-subtle pt-3">
                <span className="tabular text-sm font-medium text-ink">{formatCurrency(product.price)}</span>
                {product.soleSourcedParts > 0 ? (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-xs font-medium',
                      product.soleSourcedParts > 2 ? 'text-red-700' : 'text-orange-700'
                    )}
                  >
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
                    {product.soleSourcedParts} sole-sourced
                  </span>
                ) : (
                  <span className="text-xs text-ink-faint">Dual-sourced throughout</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
}
