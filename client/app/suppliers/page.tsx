'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, TriangleAlert } from 'lucide-react';

import { api } from '@/lib/api';
import { formatDepth, formatNumber } from '@/lib/format';
import { Page } from '@/components/layout/Container';
import { Card, CardHeader, Field, Meter, PageHeading, inputClass, selectClass } from '@/components/ui/primitives';
import { RiskScoreBadge } from '@/components/ui/badges';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/states';

export default function SuppliersPage() {
  const [term, setTerm] = useState('');
  const [country, setCountry] = useState('all');
  const [spofOnly, setSpofOnly] = useState(false);

  const suppliersQuery = useQuery({ queryKey: ['suppliers'], queryFn: () => api.suppliers() });
  const criticalQuery = useQuery({
    queryKey: ['critical-suppliers', 8, 3],
    queryFn: () => api.criticalSuppliers(8, 3)
  });

  const countries = useMemo(
    () => [...new Set((suppliersQuery.data ?? []).map((s) => s.country))].sort(),
    [suppliersQuery.data]
  );

  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (suppliersQuery.data ?? [])
      .filter((supplier) => {
        if (country !== 'all' && supplier.country !== country) return false;
        if (spofOnly && !supplier.singlePointOfFailure) return false;
        if (!needle) return true;
        return (
          supplier.name.toLowerCase().includes(needle) ||
          supplier.specialisation.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => b.directProducts - a.directProducts || a.name.localeCompare(b.name));
  }, [suppliersQuery.data, term, country, spofOnly]);

  return (
    <Page>
      <PageHeading
        eyebrow="Network"
        title="Suppliers"
        description="Tier-1 vendors alongside the upstream suppliers they themselves depend on. The concentration panel counts indirect reach, which is where sourcing surprises usually hide."
      />

      {/* --------------------------------------------- critical concentration */}
      {criticalQuery.isPending ? (
        <CardSkeleton className="mb-4" rows={4} />
      ) : criticalQuery.isError ? null : (
        <Card className="mb-4">
          <CardHeader
            eyebrow="Concentration"
            title="Most depended-upon suppliers"
            description="Counting every product reachable through DEPENDS_ON, not just direct purchase orders."
          />
          <div className="scroll-x">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line-subtle text-left">
                  <th className="label-eyebrow px-5 py-2 font-semibold">Supplier</th>
                  <th className="label-eyebrow px-5 py-2 font-semibold">Country</th>
                  <th className="label-eyebrow px-5 py-2 font-semibold">Closest link</th>
                  <th className="label-eyebrow px-5 py-2 text-right font-semibold">Sole-sourced</th>
                  <th className="label-eyebrow px-5 py-2 text-right font-semibold">Products reached</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {criticalQuery.data.map((supplier) => (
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
                    <td className="px-5 py-3">
                      <RiskScoreBadge score={supplier.countryRiskScore} label={supplier.country} />
                    </td>
                    <td className="tabular px-5 py-3 text-xs text-ink-muted">
                      {formatDepth(supplier.closestTier)}
                    </td>
                    <td className="tabular px-5 py-3 text-right">
                      {supplier.soleSourcedParts > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-orange-700">
                          <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
                          {supplier.soleSourcedParts}
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>
                    <td className="tabular px-5 py-3 text-right font-semibold text-ink">
                      {supplier.affectedProducts}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ---------------------------------------------------------- filters */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Search">
            <input
              className={inputClass}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Supplier name or specialisation"
              type="search"
            />
          </Field>
        </div>
        <Field label="Country">
          <select className={selectClass} value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="all">All countries</option>
            {countries.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end">
          <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink-muted transition-colors hover:border-ink-faint">
            <input
              type="checkbox"
              checked={spofOnly}
              onChange={(event) => setSpofOnly(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-line-strong accent-brand-600"
            />
            Sole-source only
          </label>
        </div>
      </div>

      {suppliersQuery.isError ? (
        <ErrorState error={suppliersQuery.error} onRetry={() => suppliersQuery.refetch()} />
      ) : suppliersQuery.isPending ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <CardSkeleton key={index} rows={2} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No suppliers match these filters"
            description="Clear the search term or turn off the sole-source filter."
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((supplier) => (
            <Link
              key={supplier.id}
              href={`/suppliers/${supplier.id}`}
              className="group rounded-card border border-line bg-surface p-5 shadow-card transition-all hover:border-line-strong hover:shadow-raised"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink">
                    {supplier.name}
                    {supplier.singlePointOfFailure ? (
                      <TriangleAlert
                        className="h-3.5 w-3.5 shrink-0 text-orange-600"
                        aria-label="Sole source for at least one part"
                      />
                    ) : null}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-ink-faint">{supplier.specialisation}</p>
                </div>
                <ArrowUpRight
                  className="h-4 w-4 shrink-0 text-ink-faint transition-colors group-hover:text-brand-600"
                  aria-hidden
                />
              </div>

              <div className="mt-3 flex items-center gap-2">
                <RiskScoreBadge score={supplier.countryRiskScore} label={supplier.country} />
                <span className="text-2xs uppercase tracking-wide text-ink-faint">Tier {supplier.tier}</span>
              </div>

              <div className="mt-3.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="label-eyebrow">Reliability</span>
                  <span className="tabular text-xs font-semibold text-ink">{supplier.reliabilityScore}</span>
                </div>
                <Meter
                  value={supplier.reliabilityScore}
                  tone={supplier.reliabilityScore >= 85 ? 'bg-emerald-600' : 'bg-amber-500'}
                />
              </div>

              <dl className="tabular mt-3.5 grid grid-cols-3 gap-2 border-t border-line-subtle pt-3 text-center">
                {[
                  { label: 'Parts', value: supplier.partCount },
                  { label: 'Products', value: supplier.directProducts },
                  { label: 'Lead time', value: `${supplier.leadTimeDays}d` }
                ].map((stat) => (
                  <div key={stat.label}>
                    <dd className="text-sm font-semibold text-ink">
                      {typeof stat.value === 'number' ? formatNumber(stat.value) : stat.value}
                    </dd>
                    <dt className="text-2xs uppercase tracking-wide text-ink-faint">{stat.label}</dt>
                  </div>
                ))}
              </dl>
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
}
