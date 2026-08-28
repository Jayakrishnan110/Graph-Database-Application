'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { GitBranch, Network, RotateCcw } from 'lucide-react';

import { api } from '@/lib/api';
import { cn } from '@/lib/design';
import { pluralise } from '@/lib/format';
import { Container } from '@/components/layout/Container';
import { DepthControl } from '@/components/layout/DepthControl';
import { Button, Field, selectClass } from '@/components/ui/primitives';
import { EmptyState, ErrorState, GraphSkeleton } from '@/components/ui/states';
import { GraphViewer } from '@/components/graph/GraphViewer';
import { GraphLegend } from '@/components/graph/GraphLegend';
import { NodeInspector } from '@/components/graph/NodeInspector';
import { PathTrail } from '@/components/graph/PathTrail';
import type { GraphDocument, GraphNode } from '@/lib/types';

type Mode = 'network' | 'paths';

const EMPTY_GRAPH: GraphDocument = { nodes: [], edges: [] };

/** Union of two graph documents, de-duplicated by id. */
function mergeGraphs(base: GraphDocument, extra: GraphDocument): GraphDocument {
  const nodes = new Map(base.nodes.map((node) => [node.id, node]));
  extra.nodes.forEach((node) => nodes.set(node.id, nodes.get(node.id) ?? node));
  const edges = new Map(base.edges.map((edge) => [edge.id, edge]));
  extra.edges.forEach((edge) => edges.set(edge.id, edges.get(edge.id) ?? edge));
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

function ExplorerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<Mode>('network');
  const [depth, setDepth] = useState(() => Number(searchParams.get('depth') ?? 3));
  const [riskId, setRiskId] = useState(() => searchParams.get('risk') ?? '');
  const [productId, setProductId] = useState(() => searchParams.get('product') ?? '');
  const [countryCode, setCountryCode] = useState(() => searchParams.get('country') ?? '');
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [expansions, setExpansions] = useState<GraphDocument>(EMPTY_GRAPH);
  const [isExpanding, setIsExpanding] = useState(false);

  // Path finder state
  const [pathProductId, setPathProductId] = useState('');
  const [pathSupplierId, setPathSupplierId] = useState('');
  const [pathQuery, setPathQuery] = useState<{ productId: string; supplierId: string } | null>(null);

  const risksQuery = useQuery({ queryKey: ['risks'], queryFn: () => api.risks() });
  const productsQuery = useQuery({ queryKey: ['products'], queryFn: () => api.products() });
  const suppliersQuery = useQuery({ queryKey: ['suppliers'], queryFn: () => api.suppliers() });
  const countriesQuery = useQuery({ queryKey: ['countries'], queryFn: () => api.countries() });

  const networkQuery = useQuery({
    queryKey: ['network', riskId, productId, countryCode, depth],
    queryFn: () =>
      api.network({
        riskId: riskId || undefined,
        productId: productId || undefined,
        country: countryCode || undefined,
        depth
      }),
    enabled: mode === 'network'
  });

  const pathsQuery = useQuery({
    queryKey: ['paths', pathQuery?.productId, pathQuery?.supplierId],
    queryFn: () => api.paths(pathQuery!.productId, pathQuery!.supplierId, 6),
    enabled: mode === 'paths' && Boolean(pathQuery)
  });

  // Keep the URL in step with the filters so a view can be shared or bookmarked.
  useEffect(() => {
    const params = new URLSearchParams();
    if (riskId) params.set('risk', riskId);
    if (productId) params.set('product', productId);
    if (countryCode) params.set('country', countryCode);
    if (depth !== 3) params.set('depth', String(depth));
    const query = params.toString();
    router.replace(query ? `/explorer?${query}` : '/explorer', { scroll: false });
  }, [riskId, productId, countryCode, depth, router]);

  // Filters are mutually exclusive: each one maps to a different traversal.
  const applyFilter = (key: 'risk' | 'product' | 'country', value: string) => {
    setRiskId(key === 'risk' ? value : '');
    setProductId(key === 'product' ? value : '');
    setCountryCode(key === 'country' ? value : '');
    setExpansions(EMPTY_GRAPH);
    setSelected(null);
  };

  const resetFilters = () => {
    setRiskId('');
    setProductId('');
    setCountryCode('');
    setDepth(3);
    setExpansions(EMPTY_GRAPH);
    setSelected(null);
  };

  const baseGraph =
    mode === 'paths' ? (pathsQuery.data?.graph ?? EMPTY_GRAPH) : (networkQuery.data ?? EMPTY_GRAPH);
  const graph = useMemo(() => mergeGraphs(baseGraph, expansions), [baseGraph, expansions]);

  // Focus a node named in the URL once its graph has arrived.
  const focusParam = searchParams.get('node');
  useEffect(() => {
    if (!focusParam || selected) return;
    const match = graph.nodes.find((node) => node.id === focusParam);
    if (match) setSelected(match);
  }, [focusParam, graph, selected]);

  const expandNode = useCallback(async (node: GraphNode) => {
    setIsExpanding(true);
    try {
      const result = await api.neighbours(node.id, 60);
      setExpansions((current) => mergeGraphs(current, { nodes: result.nodes, edges: result.edges }));
    } finally {
      setIsExpanding(false);
    }
  }, []);

  const activeQuery = mode === 'paths' ? pathsQuery : networkQuery;
  const isBusy = mode === 'paths' ? pathsQuery.isFetching && Boolean(pathQuery) : networkQuery.isPending;

  const filterSummary = riskId
    ? risksQuery.data?.find((r) => r.id === riskId)?.title
    : productId
      ? productsQuery.data?.find((p) => p.id === productId)?.name
      : countryCode
        ? countriesQuery.data?.find((c) => c.code === countryCode)?.name
        : 'Entire network';

  return (
    <div className="flex flex-col">
      {/* ------------------------------------------------------------ header */}
      <div className="border-b border-line bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-ink">Graph explorer</h1>
            <p className="mt-0.5 text-sm text-ink-muted">
              Pan, zoom and expand the supply network node by node.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-line-strong bg-canvas p-0.5">
            {(
              [
                { value: 'network', label: 'Network', icon: Network },
                { value: 'paths', label: 'Path finder', icon: GitBranch }
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMode(value);
                  setSelected(null);
                  setExpansions(EMPTY_GRAPH);
                }}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                  mode === value ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </Container>
      </div>

      <Container className="py-5">
        <div className="grid gap-4 lg:grid-cols-[216px_minmax(0,1fr)_240px] 2xl:grid-cols-[248px_minmax(0,1fr)_276px]">
          {/* ------------------------------------------------------ filters */}
          <aside className="space-y-4">
            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              {mode === 'network' ? (
                <div className="space-y-4">
                  <p className="label-eyebrow">Scope</p>

                  <Field label="Risk event" hint="Shows the blast radius traversal.">
                    <select
                      className={selectClass}
                      value={riskId}
                      onChange={(event) => applyFilter('risk', event.target.value)}
                    >
                      <option value="">None</option>
                      {(risksQuery.data ?? []).map((risk) => (
                        <option key={risk.id} value={risk.id}>
                          {risk.title}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Product" hint="Shows one product's dependency tree.">
                    <select
                      className={selectClass}
                      value={productId}
                      onChange={(event) => applyFilter('product', event.target.value)}
                    >
                      <option value="">None</option>
                      {(productsQuery.data ?? []).map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Country" hint="Shows what a region feeds into.">
                    <select
                      className={selectClass}
                      value={countryCode}
                      onChange={(event) => applyFilter('country', event.target.value)}
                    >
                      <option value="">None</option>
                      {(countriesQuery.data ?? []).map((country) => (
                        <option key={country.code} value={country.code}>
                          {country.name} ({country.supplierCount})
                        </option>
                      ))}
                    </select>
                  </Field>

                  <DepthControl value={depth} onChange={setDepth} />

                  <Button variant="secondary" size="sm" className="w-full" onClick={resetFilters}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Reset to full network
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="label-eyebrow">Find a path</p>

                  <Field label="From product">
                    <select
                      className={selectClass}
                      value={pathProductId}
                      onChange={(event) => setPathProductId(event.target.value)}
                    >
                      <option value="">Select a product…</option>
                      {(productsQuery.data ?? []).map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="To supplier">
                    <select
                      className={selectClass}
                      value={pathSupplierId}
                      onChange={(event) => setPathSupplierId(event.target.value)}
                    >
                      <option value="">Select a supplier…</option>
                      {(suppliersQuery.data ?? []).map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name} · {supplier.country}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Button
                    className="w-full"
                    disabled={!pathProductId || !pathSupplierId}
                    onClick={() => {
                      setPathQuery({ productId: pathProductId, supplierId: pathSupplierId });
                      setSelected(null);
                      setExpansions(EMPTY_GRAPH);
                    }}
                  >
                    Trace dependency
                  </Button>

                  <p className="text-xs leading-relaxed text-ink-faint">
                    Walks <code className="font-mono">REQUIRES</code>,{' '}
                    <code className="font-mono">SUPPLIED_BY</code> and{' '}
                    <code className="font-mono">DEPENDS_ON</code> in one variable-length pattern, up to six hops.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-card border border-line bg-surface p-4 shadow-card">
              <p className="label-eyebrow mb-2.5">Legend</p>
              <GraphLegend className="flex-col !items-start gap-y-1.5" />
            </div>
          </aside>

          {/* ------------------------------------------------------- canvas */}
          <div className="min-w-0">
            {/* Only the shortest chain goes above the canvas — it is the answer,
                and it stays compact enough that the graph is still visible
                without scrolling. The alternates sit below the graph. */}
            {mode === 'paths' && pathsQuery.data?.found ? (
              <div className="mb-4">
                <h2 className="mb-2 text-sm font-semibold text-ink">
                  {pluralise(pathsQuery.data.paths.length, 'path')} found · shortest{' '}
                  {pathsQuery.data.shortestHops} hops
                </h2>
                <PathTrail
                  steps={pathsQuery.data.paths[0].steps}
                  hops={pathsQuery.data.paths[0].hops}
                  label="Shortest path"
                />
              </div>
            ) : null}

            {activeQuery.isError ? (
              <ErrorState error={activeQuery.error} onRetry={() => activeQuery.refetch()} className="h-[620px]" />
            ) : mode === 'paths' && !pathQuery ? (
              <div className="grid h-[620px] place-items-center rounded-card border border-line bg-surface">
                <EmptyState
                  icon={GitBranch}
                  title="Choose a product and a supplier"
                  description="SupplyGraph will find the shortest chains that connect them, however many tiers apart they are."
                />
              </div>
            ) : isBusy ? (
              <GraphSkeleton className="h-[620px]" />
            ) : (
              <>
                <GraphViewer
                  graph={graph}
                  height={620}
                  selectedId={selected?.id ?? null}
                  onSelect={setSelected}
                  emptyMessage={
                    mode === 'paths'
                      ? 'No dependency path connects this product to that supplier within six hops.'
                      : 'No relationships matched these filters.'
                  }
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-faint">
                  <span className="tabular">
                    {filterSummary} · {pluralise(graph.nodes.length, 'node')} ·{' '}
                    {pluralise(graph.edges.length, 'relationship')}
                  </span>
                  <span>Click a node to inspect it · drag to rearrange · scroll to zoom</span>
                </div>
              </>
            )}

            {mode === 'paths' && pathsQuery.data && !pathsQuery.data.found ? (
              <div className="mt-4 rounded-card border border-line bg-surface shadow-card">
                <EmptyState
                  title="No connecting path"
                  description="This product does not depend on that supplier, directly or through any chain up to six hops long."
                />
              </div>
            ) : null}

            {/* Alternate routes: useful for second-sourcing, but not the answer. */}
            {mode === 'paths' && pathsQuery.data?.found && pathsQuery.data.paths.length > 1 ? (
              <div className="mt-5">
                <h3 className="label-eyebrow mb-2">
                  {pathsQuery.data.paths.length - 1} alternate route
                  {pathsQuery.data.paths.length === 2 ? '' : 's'}
                </h3>
                <div className="space-y-3">
                  {pathsQuery.data.paths.slice(1).map((path, index) => (
                    <PathTrail key={index} steps={path.steps} hops={path.hops} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* ---------------------------------------------------- inspector */}
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="h-[620px] overflow-hidden rounded-card border border-line bg-surface shadow-card">
              <NodeInspector
                node={selected}
                onExpand={expandNode}
                isExpanding={isExpanding}
                className="h-full"
              />
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}

export default function ExplorerPage() {
  return (
    <Suspense fallback={<GraphSkeleton className="m-8 h-[620px]" />}>
      <ExplorerContent />
    </Suspense>
  );
}
