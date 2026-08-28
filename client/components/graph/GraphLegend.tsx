import { NODE_STYLES, cn } from '@/lib/design';
import type { NodeType } from '@/lib/types';

const LEGEND_ORDER: NodeType[] = ['product', 'part', 'supplier', 'country', 'risk'];

/**
 * Kept in its own module, free of React Flow imports, so the footer can render
 * it without pulling the graph library into every page bundle.
 */
export function GraphLegend({ className, types }: { className?: string; types?: NodeType[] }) {
  const shown = types?.length ? LEGEND_ORDER.filter((type) => types.includes(type)) : LEGEND_ORDER;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2', className)}>
      {shown.map((type) => (
        <span key={type} className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <span className={cn('h-2 w-2 rounded-full', NODE_STYLES[type].dot)} />
          {NODE_STYLES[type].label}
        </span>
      ))}
    </div>
  );
}
