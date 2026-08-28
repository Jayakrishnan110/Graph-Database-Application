'use client';

import { Handle, Position, type NodeProps } from '@xyflow/react';
import { AlertTriangle, Boxes, Cpu, Factory, Globe2, Package, Tag } from 'lucide-react';
import { NODE_STYLES, cn } from '@/lib/design';
import type { NodeType } from '@/lib/types';
import type { EntityNode as EntityNodeType } from './layout';

const ICONS: Record<NodeType, typeof Package> = {
  product: Package,
  part: Cpu,
  supplier: Factory,
  country: Globe2,
  risk: AlertTriangle,
  category: Tag,
  unknown: Boxes
};

/**
 * One node card, coloured by label using the same tokens as the badges
 * elsewhere in the app. Products get a heavier border because they are what the
 * user is ultimately looking for; exposed suppliers and risk-scored products
 * carry an extra marker.
 */
export function EntityNode({ data }: NodeProps<EntityNodeType>) {
  const { graphNode, isSelected, isDimmed } = data;
  const style = NODE_STYLES[graphNode.type] ?? NODE_STYLES.unknown;
  const Icon = ICONS[graphNode.type] ?? Boxes;

  const exposure = graphNode.properties.exposure as string | undefined;
  const isExposed = graphNode.properties.exposed === true || graphNode.properties.focus === true;
  const subtitle =
    (graphNode.properties.partNumber as string) ??
    (graphNode.properties.sku as string) ??
    (graphNode.properties.specialisation as string) ??
    (graphNode.properties.region as string) ??
    (graphNode.properties.severity as string) ??
    style.label;

  return (
    <div
      className={cn(
        'group flex h-[58px] w-[208px] items-center gap-2.5 rounded-lg border bg-surface px-3 shadow-card transition-all',
        isSelected ? 'border-transparent shadow-raised ring-2' : 'border-line hover:border-line-strong hover:shadow-raised',
        isSelected && style.ring,
        graphNode.type === 'product' && 'border-l-[3px]',
        isDimmed && 'opacity-25'
      )}
      style={graphNode.type === 'product' ? { borderLeftColor: style.hex } : undefined}
    >
      <Handle type="target" position={Position.Left} />

      <span
        className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-md ring-1 ring-inset', style.chip)}
        aria-hidden
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold leading-tight text-ink">{graphNode.label}</p>
        <p className="truncate text-[11px] leading-tight text-ink-faint">{subtitle}</p>
      </div>

      {exposure ? (
        <span
          className={cn(
            'shrink-0 rounded px-1 py-0.5 text-[9px] font-bold uppercase leading-none ring-1 ring-inset',
            exposure === 'HIGH'
              ? 'bg-red-50 text-red-700 ring-red-200'
              : exposure === 'MEDIUM'
                ? 'bg-amber-50 text-amber-800 ring-amber-200'
                : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          )}
        >
          {exposure[0]}
        </span>
      ) : isExposed ? (
        <span className="h-2 w-2 shrink-0 rounded-full bg-red-600 ring-2 ring-red-100" title="Directly exposed" />
      ) : null}

      <Handle type="source" position={Position.Right} />
    </div>
  );
}
