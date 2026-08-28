import Link from 'next/link';
import { GraphLegend } from '@/components/graph/GraphLegend';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="text-sm font-medium text-ink">SupplyGraph</p>
          <p className="mt-0.5 text-xs text-ink-faint">
            Supply-chain dependencies modelled as a property graph in CognoDB, traversed with openCypher.
          </p>
        </div>
        <GraphLegend />
        <Link href="/explorer" className="link-quiet text-xs">
          Open graph explorer →
        </Link>
      </div>
    </footer>
  );
}
