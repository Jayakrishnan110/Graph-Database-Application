import type {
  DashboardData,
  DependencyPaths,
  GraphDocument,
  NeighbourResult,
  ProductDependencies,
  ProductSummary,
  RiskEvent,
  RiskImpact,
  SearchHit,
  SupplierImpact,
  SupplierProfile,
  SupplierSummary,
  CountrySummary,
  CriticalSupplier
} from './types';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

/** Request timeout. The API's own database retry budget is shorter than this. */
const TIMEOUT_MS = 20_000;

/**
 * Error carrying the API's machine-readable code, so screens can distinguish
 * "the database is down" from "this product does not exist" and show the right
 * state rather than a generic failure.
 */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
  }

  get isDatabaseUnavailable() {
    return this.code === 'DATABASE_UNAVAILABLE';
  }

  /** The API itself could not be reached — a different fault from a dead database. */
  get isApiUnreachable() {
    return this.code === 'API_UNREACHABLE' || this.code === 'CORS_NOT_ALLOWED';
  }

  get isNotFound() {
    return this.code === 'NOT_FOUND' || this.status === 404;
  }
}

type Params = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, params?: Params) {
  const url = new URL(`${API_URL}${path}`);
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

async function request<T>(path: string, params?: Params): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
  } catch (error) {
    // fetch() rejects for every network-level failure — API down, wrong
    // NEXT_PUBLIC_API_URL, or a CORS rejection — and the browser deliberately
    // hides which. It is reported as an API problem rather than a database one,
    // because blaming the database here sends people debugging the wrong layer.
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    throw new ApiRequestError(
      aborted
        ? `The API at ${API_URL} did not respond in time. It may be starting up.`
        : `Could not reach the SupplyGraph API at ${API_URL}.`,
      'API_UNREACHABLE',
      0
    );
  } finally {
    clearTimeout(timer);
  }

  let payload: { success: boolean; data?: T; error?: { code: string; message: string } };
  try {
    payload = await response.json();
  } catch {
    throw new ApiRequestError('The API returned a malformed response.', 'INVALID_RESPONSE', response.status);
  }

  if (!response.ok || !payload.success) {
    throw new ApiRequestError(
      payload.error?.message ?? 'The request failed.',
      payload.error?.code ?? 'UNKNOWN',
      response.status
    );
  }

  return payload.data as T;
}

export const api = {
  dashboard: (depth?: number) => request<DashboardData>('/api/dashboard', { depth }),

  products: () => request<ProductSummary[]>('/api/products'),
  productDependencies: (id: string, depth?: number) =>
    request<ProductDependencies>(`/api/products/${encodeURIComponent(id)}/dependencies`, { depth }),

  suppliers: () => request<SupplierSummary[]>('/api/suppliers'),
  supplier: (id: string) => request<SupplierProfile>(`/api/suppliers/${encodeURIComponent(id)}`),
  supplierImpact: (id: string, depth?: number) =>
    request<SupplierImpact>(`/api/suppliers/${encodeURIComponent(id)}/impact`, { depth }),
  criticalSuppliers: (limit?: number, depth?: number) =>
    request<CriticalSupplier[]>('/api/suppliers/critical', { limit, depth }),

  countries: () => request<CountrySummary[]>('/api/countries'),

  risks: () => request<RiskEvent[]>('/api/risks'),
  riskImpact: (id: string, depth?: number) =>
    request<RiskImpact>(`/api/risks/${encodeURIComponent(id)}/impact`, { depth }),

  network: (params: { riskId?: string; productId?: string; country?: string; depth?: number }) =>
    request<GraphDocument>('/api/graph/network', params),
  neighbours: (id: string, limit?: number) =>
    request<NeighbourResult>(`/api/graph/neighbours/${encodeURIComponent(id)}`, { limit }),

  paths: (productId: string, supplierId: string, maxHops?: number) =>
    request<DependencyPaths>('/api/paths', { productId, supplierId, maxHops }),

  search: (q: string, limit?: number) => request<SearchHit[]>('/api/search', { q, limit })
};

export { API_URL };
