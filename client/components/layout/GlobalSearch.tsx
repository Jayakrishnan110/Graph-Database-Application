'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { NODE_ROUTES, NODE_STYLES, cn } from '@/lib/design';
import type { SearchHit } from '@/lib/types';

/**
 * Search across every label in one request. Results that map to a page navigate
 * there; the rest open in the explorer, which can render any node.
 */
export function GlobalSearch({
  onNavigate,
  size = 'sm',
  placeholder = 'Search products, parts, suppliers…'
}: {
  onNavigate?: () => void;
  size?: 'sm' | 'lg';
  placeholder?: string;
}) {
  const router = useRouter();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term.trim()), 220);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ['search', debounced],
    queryFn: () => api.search(debounced, 8),
    enabled: debounced.length >= 2,
    staleTime: 30_000
  });

  const go = (hit: SearchHit) => {
    const route = NODE_ROUTES[hit.type]?.(hit.id) ?? `/explorer?node=${encodeURIComponent(hit.id)}`;
    setOpen(false);
    setTerm('');
    onNavigate?.();
    router.push(route);
  };

  const results = data ?? [];

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search
          className={cn(
            'pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint',
            size === 'lg' ? 'h-4.5 w-4.5' : 'h-4 w-4'
          )}
          aria-hidden
        />
        <input
          type="search"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label="Search the supply network"
          className={cn(
            'w-full rounded-lg border border-line-strong bg-surface pl-9 pr-9 text-sm text-ink placeholder:text-ink-faint transition-colors hover:border-ink-faint focus:border-brand-600',
            size === 'lg' ? 'h-12 text-[15px]' : 'h-9'
          )}
        />
        {isFetching ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-faint" aria-hidden />
        ) : null}
      </div>

      {open && debounced.length >= 2 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-lg border border-line bg-surface shadow-panel">
          {results.length === 0 && !isFetching ? (
            <p className="px-3 py-4 text-center text-sm text-ink-faint">
              No matches for “{debounced}”.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((hit) => {
                const style = NODE_STYLES[hit.type] ?? NODE_STYLES.unknown;
                return (
                  <li key={`${hit.type}-${hit.id}`}>
                    <button
                      type="button"
                      onClick={() => go(hit)}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-canvas"
                    >
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', style.dot)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{hit.label}</span>
                        {hit.meta ? (
                          <span className="block truncate text-xs text-ink-faint">{hit.meta}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-2xs uppercase tracking-wide text-ink-faint">
                        {style.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
