'use client';

import Link from 'next/link';
import { ArrowUpRight, Network } from 'lucide-react';
import { NODE_ROUTES, NODE_STYLES, cn } from '@/lib/design';
import { formatCurrency, formatNumber } from '@/lib/format';
import type { GraphNode } from '@/lib/types';
import { Button } from '@/components/ui/primitives';
import { NodeTypeBadge } from '@/components/ui/badges';
import { EmptyState } from '@/components/ui/states';

/** Property keys that are already shown in the header or are internal markers. */
const HIDDEN_KEYS = new Set([
  'id',
  'code',
  'name',
  'title',
  'exposed',
  'focus',
  'onPath',
  'exposure',
  'exposureScore'
]);

const KEY_LABELS: Record<string, string> = {
  sku: 'SKU',
  partNumber: 'Part number',
  criticality: 'Criticality',
  reliabilityScore: 'Reliability',
  leadTimeDays: 'Lead time',
  specialisation: 'Specialisation',
  riskScore: 'Country risk',
  severity: 'Severity',
  startedOn: 'Started',
  description: 'Description',
  category: 'Category',
  region: 'Region',
  price: 'Price',
  tier: 'Tier',
  type: 'Type',
  status: 'Status'
};

function formatValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'price') return formatCurrency(Number(value));
  if (key === 'leadTimeDays') return `${formatNumber(Number(value))} days`;
  if (key === 'reliabilityScore' || key === 'riskScore') return `${formatNumber(Number(value))} / 100`;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

/**
 * Right-hand panel of the explorer. Shows the selected node's stored properties
 * and offers the two graph-native follow-ups: expand its neighbours on the
 * canvas, or open the full page for that entity.
 */
export function NodeInspector({
  node,
  onExpand,
  isExpanding,
  className
}: {
  node: GraphNode | null;
  onExpand?: (node: GraphNode) => void;
  isExpanding?: boolean;
  className?: string;
}) {
  if (!node) {
    return (
      <div className={cn('grid place-items-center', className)}>
        <EmptyState
          icon={Network}
          title="Select a node"
          description="Click any node on the canvas to inspect its properties and expand its connections."
        />
      </div>
    );
  }

  const style = NODE_STYLES[node.type] ?? NODE_STYLES.unknown;
  const route = NODE_ROUTES[node.type]?.(node.id);
  const entries = Object.entries(node.properties).filter(([key]) => !HIDDEN_KEYS.has(key));
  const description = node.properties.description as string | undefined;

  return (
    <div className={cn('flex flex-col overflow-y-auto', className)}>
      <div className={cn('border-b border-line-subtle px-4 py-4', style.soft)}>
        <NodeTypeBadge type={node.type} />
        <h3 className="mt-2 text-base font-semibold leading-snug tracking-tight text-ink">{node.label}</h3>
        <p className="mt-0.5 font-mono text-2xs text-ink-faint">{node.id}</p>
      </div>

      {description ? (
        <p className="border-b border-line-subtle px-4 py-3.5 text-sm leading-relaxed text-ink-muted">
          {description}
        </p>
      ) : null}

      <dl className="divide-y divide-line-subtle">
        {entries
          .filter(([key]) => key !== 'description')
          .map(([key, value]) => (
            <div key={key} className="flex items-start justify-between gap-4 px-4 py-2.5">
              <dt className="text-xs text-ink-faint">{KEY_LABELS[key] ?? key}</dt>
              <dd className="tabular text-right text-xs font-medium text-ink">{formatValue(key, value)}</dd>
            </div>
          ))}
      </dl>

      <div className="mt-auto space-y-2 border-t border-line-subtle p-4">
        {onExpand ? (
          <Button variant="secondary" className="w-full" onClick={() => onExpand(node)} disabled={isExpanding}>
            <Network className="h-4 w-4" aria-hidden />
            {isExpanding ? 'Expanding…' : 'Expand connections'}
          </Button>
        ) : null}
        {route ? (
          <Link
            href={route}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-medium text-white transition-colors hover:bg-brand-700"
          >
            Open full view
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
