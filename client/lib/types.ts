export type NodeType = 'product' | 'part' | 'supplier' | 'country' | 'risk' | 'category' | 'unknown';

export type RelationshipType =
  | 'REQUIRES'
  | 'SUPPLIED_BY'
  | 'DEPENDS_ON'
  | 'LOCATED_IN'
  | 'AFFECTS'
  | 'BELONGS_TO';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type Exposure = 'HIGH' | 'MEDIUM' | 'LOW';
export type Criticality = 'HIGH' | 'MEDIUM' | 'LOW';

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  properties: Record<string, unknown> & {
    exposure?: Exposure;
    exposureScore?: number;
    exposed?: boolean;
    focus?: boolean;
    onPath?: boolean;
  };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: RelationshipType;
  properties: Record<string, unknown>;
}

export interface GraphDocument {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface CountrySummary {
  code: string;
  name: string;
  region?: string;
  riskScore: number;
  supplierCount?: number;
  riskCount?: number;
  tiers?: number[];
}

export interface RiskEvent {
  id: string;
  title: string;
  type: string;
  severity: Severity;
  status: 'ACTIVE' | 'MONITORING' | string;
  startedOn: string;
  description: string;
  countries: CountrySummary[];
  impact: {
    directSuppliers: number;
    supplierDependencies: number;
    affectedParts: number;
    affectedProducts: number;
  };
}

export interface ProductSummary {
  id: string;
  name: string;
  sku: string;
  price: number;
  category: string;
  partCount: number;
  supplierCount: number;
  countryCount: number;
  countryCodes: string[];
  maxCountryRisk: number;
  soleSourcedParts: number;
  supplyRisk: Exposure;
}

export interface SupplierSummary {
  id: string;
  name: string;
  tier: number;
  reliabilityScore: number;
  leadTimeDays: number;
  specialisation: string;
  country: string;
  countryCode: string;
  countryRiskScore: number;
  region: string;
  partCount: number;
  directProducts: number;
  upstreamCount: number;
  soleSourcedParts: number;
  singlePointOfFailure: boolean;
}

export interface CriticalSupplier {
  id: string;
  name: string;
  tier: number;
  reliabilityScore: number;
  leadTimeDays: number;
  specialisation: string;
  country: string;
  countryCode: string;
  countryRiskScore: number;
  affectedProducts: number;
  affectedParts: number;
  closestTier: number;
  soleSourcedParts: number;
  singlePointOfFailure: boolean;
}

export interface ExposedProduct {
  id: string;
  name: string;
  sku: string;
  price: number;
  category: string;
  exposure: Exposure;
  exposureScore: number;
  partCount: number;
  supplierCount: number;
  countryCodes: string[];
  minDepth: number | null;
  pathCount: number;
  soleSourced: boolean;
}

export interface DashboardData {
  stats: {
    products: number;
    parts: number;
    suppliers: number;
    countries: number;
    risks: number;
    activeRisks: number;
    relationships: number;
  };
  relationshipBreakdown: { type: RelationshipType; count: number }[];
  highRiskProducts: {
    id: string;
    name: string;
    sku: string;
    category: string;
    exposure: Exposure;
    exposureScore: number;
    riskCount: number;
    countryCodes: string[];
    /** The single disruption responsible for this product's worst path. */
    topRisk: { id: string; title: string; severity: Severity; score: number } | null;
  }[];
  criticalSuppliers: CriticalSupplier[];
  risks: RiskEvent[];
}

export interface RiskImpact {
  risk: Omit<RiskEvent, 'countries' | 'impact'>;
  countries: CountrySummary[];
  maxDepth: number;
  summary: {
    affectedProducts: number;
    supplierDependencies: number;
    criticalSuppliers: number;
    dependencyPaths: number;
    highExposureProducts: number;
  };
  products: ExposedProduct[];
  suppliers: {
    id: string;
    name: string;
    tier: number;
    reliabilityScore: number;
    leadTimeDays: number;
    specialisation: string;
    country: string;
    countryCode: string;
    affectedProducts: number;
    affectedParts: number;
    soleSourcedParts: number;
    singlePointOfFailure: boolean;
  }[];
  graph: GraphDocument;
}

export interface PartWithSourcing {
  id: string;
  name: string;
  partNumber: string;
  criticality: Criticality;
  category: string | null;
  quantity: number | null;
  critical: boolean;
  suppliers: {
    id: string;
    name: string;
    tier: number;
    reliabilityScore: number;
    leadTimeDays: number;
    specialisation: string;
    allocationPercent: number;
    soleSource: boolean;
    country: string | null;
    countryCode: string | null;
  }[];
}

export interface ProductDependencies {
  product: ProductSummary & { exposure: Exposure; exposureScore: number };
  summary: {
    partCount: number;
    supplierCount: number;
    upstreamSupplierCount: number;
    countryCount: number;
    soleSourcedParts: number;
    activeRisks: number;
  };
  parts: PartWithSourcing[];
  upstreamSuppliers: {
    id: string;
    name: string;
    tier: number;
    reliabilityScore: number;
    specialisation: string;
    country: string;
    countryCode: string;
    countryRiskScore: number;
    /** DEPENDS_ON hops from the direct supplier that reaches this one. */
    hops: number;
    reachedVia: string[];
  }[];
  countries: CountrySummary[];
  risks: {
    id: string;
    title: string;
    severity: Severity;
    type: string;
    status: string;
    countries: string[];
    affectedParts: number;
    affectedSuppliers: number;
    exposure: Exposure;
    exposureScore: number;
  }[];
  graph: GraphDocument;
}

export interface SupplierProfile {
  id: string;
  name: string;
  tier: number;
  reliabilityScore: number;
  leadTimeDays: number;
  specialisation: string;
  country: string;
  countryCode: string;
  countryRiskScore: number;
  region: string;
  upstream: { id: string; name: string; country: string | null }[];
  dependents: { id: string; name: string }[];
  parts: {
    id: string;
    name: string;
    partNumber: string;
    criticality: Criticality;
    allocationPercent: number;
    leadTimeDays: number;
    soleSource: boolean;
  }[];
}

export interface SupplierImpact {
  supplier: SupplierProfile;
  maxDepth: number;
  summary: {
    affectedProducts: number;
    affectedParts: number;
    dependencyPaths: number;
    soleSourcedParts: number;
    activeRisks: number;
  };
  /**
   * Narrower than {@link ExposedProduct}: the supplier traversal is rooted at a
   * single supplier, so it reports no path or country roll-up.
   */
  products: {
    id: string;
    name: string;
    sku: string;
    price: number;
    category: string;
    exposure: Exposure;
    exposureScore: number;
    partCount: number;
    minDepth: number | null;
    soleSourced: boolean;
  }[];
  parts: {
    id: string;
    name: string;
    partNumber: string;
    criticality: Criticality;
    allocationPercent: number;
    viaSupplier: string;
    dependencyDepth: number;
    productCount: number;
  }[];
  risks: { id: string; title: string; severity: Severity }[];
  graph: GraphDocument;
}

export interface PathStep {
  id: string;
  type: NodeType;
  label: string;
  properties: Record<string, unknown>;
  via: { type: RelationshipType; properties: Record<string, unknown> } | null;
}

export interface DependencyPaths {
  productId: string;
  supplierId: string;
  found: boolean;
  shortestHops: number | null;
  paths: { hops: number; steps: PathStep[] }[];
  graph: GraphDocument;
}

export interface SearchHit {
  id: string;
  label: string;
  type: NodeType;
  meta: string | null;
}

export interface NeighbourResult extends GraphDocument {
  focus: GraphNode;
}
