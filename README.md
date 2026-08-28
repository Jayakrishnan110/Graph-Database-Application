# SupplyGraph

**Supply chain risk & dependency explorer, built on CognoDB.**

A product can look perfectly healthy while one of its component suppliers
depends on another supplier in a region that just went offline. SupplyGraph
models those dependencies as a property graph and lets a non-technical user walk
them: pick a disruption, and watch it propagate through supplier tiers,
components and finished products.

- **Live demo:** https://graph-database-application-ruby.vercel.app
- **API:** https://graph-database-application-br7y.onrender.com
- **Repository:** https://github.com/Jayakrishnan110/Graph-Database-Application

> The API is hosted on Render's free tier, which sleeps after ~15 minutes of
> inactivity. The first request after an idle period takes 30–50 seconds while
> the instance wakes; the UI shows a retry state rather than hanging. Worth
> loading the demo once and giving it a moment before walking through it.

Try the API directly — these are live traversals, not fixtures:
[`/api/health`](https://graph-database-application-br7y.onrender.com/api/health) ·
[`/api/dashboard`](https://graph-database-application-br7y.onrender.com/api/dashboard) ·
[`/api/risks/risk_004/impact?depth=0`](https://graph-database-application-br7y.onrender.com/api/risks/risk_004/impact?depth=0) vs
[`?depth=1`](https://graph-database-application-br7y.onrender.com/api/risks/risk_004/impact?depth=1)
— the same query, one parameter apart, going from 0 affected products to 12.

---

## Table of contents

- [The problem](#the-problem)
- [Why a graph database?](#why-a-graph-database)
- [Graph data model](#graph-data-model)
- [Key features](#key-features)
- [Screenshots](#screenshots)
- [Key Cypher queries](#key-cypher-queries)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Running locally](#running-locally)
- [Environment variables](#environment-variables)
- [API reference](#api-reference)
- [How exposure is scored](#how-exposure-is-scored)
- [Error handling](#error-handling)
- [Deployment](#deployment)
- [Trade-offs and future work](#trade-offs-and-future-work)
- [Licence](#licence)

---

## The problem

Sourcing teams can answer "who supplies this part?" from any ERP. They struggle
with the questions that actually cause outages:

- If a supplier in Taiwan is disrupted, **which products could eventually be affected?**
- **Which suppliers are single points of failure** — including ones we never buy from directly?
- **What is the dependency chain** between this product and that supplier?
- Which products depend **indirectly** on suppliers in a high-risk region?

Each of those is a question about paths through relationships, not about rows.

---

## Why a graph database?

Supply chains are networks rather than isolated records. A product depends on
parts, parts depend on suppliers, suppliers may depend on upstream suppliers,
and suppliers operate in regions exposed to risk events. The important questions
therefore involve **paths through relationships** whose length is not known in
advance.

In a relational database, "which products are indirectly exposed to this
disruption?" means a recursive CTE over a supplier-dependency junction table,
joined back through parts and products, with the recursion depth, cycle
protection and hop counting all hand-rolled — and re-written again the moment
someone wants the answer from the opposite direction.

In Cypher the traversal _is_ the query:

```cypher
MATCH (risk:RiskEvent { id: $riskId })-[:AFFECTS]->(country:Country)
MATCH (country)<-[:LOCATED_IN]-(origin:Supplier)
MATCH depPath = (origin)<-[:DEPENDS_ON*0..5]-(downstream:Supplier)
MATCH (downstream)<-[:SUPPLIED_BY]-(part:Part)<-[:REQUIRES]-(product:Product)
RETURN DISTINCT product, length(depPath) AS dependencyDepth
```

Relationships are first-class, `*0..5` expresses "however many supplier tiers it
takes", and the same pattern read in the other direction answers "what does this
product depend on?" without a rewrite. The model and the question end up looking
like each other, which is the whole argument.

**Concretely, in this dataset** — this is real output from `/api/paths`:

```
SmartHome Hub Pro
  └─REQUIRES──────▶ ARM Cortex-M Microcontroller
       └─SUPPLIED_BY─▶ Delta Components        (Malaysia)
            └─DEPENDS_ON─▶ Nova Semiconductor  (Taiwan)
                 └─DEPENDS_ON─▶ Hsinchu Wafer Foundry (Taiwan)
```

The SmartHome Hub Pro buys nothing from Taiwan. Its microcontroller comes from a
Malaysian distributor. Yet a Taiwanese foundry disruption stops the build, four
hops away. A bill-of-materials report shows none of that.

The effect is measurable. Below is the number of products each risk event
reaches as the `DEPENDS_ON` bound is widened — the same query, one parameter
changed:

| Risk event                                  | depth 0 | depth 1 | depth 2 |
| ------------------------------------------- | ------- | ------- | ------- |
| Export Control Restrictions (CN)            | **0**   | 12      | 12      |
| Battery Material Price Shock (KR, CN)       | **0**   | 12      | 12      |
| Semiconductor Fabrication Slowdown (TW, KR) | **3**   | 12      | 12      |
| Regional Earthquake — East Asia (TW, JP)    | **3**   | 12      | 12      |
| Regional Power Shortage (VN, CN)            | 6       | 12      | 12      |
| Shipping Disruption — Malacca (SG, MY)      | 12      | 12      | 12      |
| Labour Strike — Northern Border (MX)        | 9       | 9       | 9       |

Read the top two rows: stop at direct suppliers and an export-control regime
looks like a _nothing_ event. Walk one dependency hop and it touches the entire
catalogue. That gap is the case for a graph database, and it is exactly what the
depth control on every analysis screen lets you see.

The bottom two rows are the control: a shipping-hub disruption hits directly
because the hubs _are_ the tier-1 suppliers, and a border strike stays shallow.
Depth is not uniformly magic — it matters precisely where the dependency chain
is long.

---

## Graph data model

Full documentation, including properties and constraints, is in
[`docs/graph-model.md`](docs/graph-model.md).

```
                        ┌───────────────┐
                        │   RiskEvent   │  severity, type, status
                        └───────┬───────┘
                                │ AFFECTS
                                ▼
                        ┌───────────────┐
                        │    Country    │  code, riskScore
                        └───────▲───────┘
                                │ LOCATED_IN
                                │
                        ┌───────┴───────┐
                   ┌───▶│   Supplier    │  reliabilityScore, leadTimeDays
      DEPENDS_ON   │    └───────▲───────┘
      (0..n tiers) └────────────┤
                                │ SUPPLIED_BY  { allocationPercent, leadTimeDays }
                                │
                        ┌───────┴───────┐        BELONGS_TO
                        │     Part      │──────────────────▶ ┌──────────┐
                        └───────▲───────┘                    │ Category │
                                │ REQUIRES { quantity, critical }└──────┘
                                │
                        ┌───────┴───────┐
                        │    Product    │  sku, price
                        └───────────────┘
```

Every relationship points **from the dependent to what it depends on**. Because
`REQUIRES`, `SUPPLIED_BY` and `DEPENDS_ON` all point the same way, a product can
be linked to any upstream supplier with a single directed variable-length
pattern. `AFFECTS` is the only edge pointing the other way, because a risk event
is an external force rather than a dependency — so impact analysis reads the
graph backwards from `Country`.

**Dataset:** 91 nodes, 227 relationships — 12 products, 30 parts, 25 suppliers
across 10 countries, and 8 risk events. The supplier network is three tiers
deep, which is what makes the multi-hop queries return something a flat bill of
materials cannot.

---

## Key features

1. **Dashboard** — network counts, products ranked by exposure across all active
   disruptions, and the suppliers the most of the catalogue depends on.
2. **Product explorer** — bill of materials with allocation shares, the upstream
   supplier tiers behind the tier-1 list, geographic risk exposure, and the
   dependency subgraph.
3. **Risk impact analysis** — pick a disruption and a supplier depth, and see
   the blast radius: affected products ranked by exposure, the suppliers that
   let the disruption in, and the full path graph.
4. **Dependency path finder** — choose a product and a supplier; SupplyGraph
   returns the shortest chains connecting them, rendered hop by hop with the
   relationship type on every connector.
5. **Interactive graph explorer** — pan, zoom, filter by risk/product/country,
   click any node to inspect its stored properties, and expand its neighbours
   directly onto the canvas.

Traversal depth is a visible control on every analysis screen, not a hidden
default: changing it changes the `DEPENDS_ON` bound the database actually walks,
and you can watch the blast radius grow.

---

## Screenshots

### Risk impact analysis

A magnitude-6.8 earthquake across Taiwan and Japan, traced to depth 3: **12
products reached through 506 dependency paths**, and 7 suppliers that are the
sole source of a part. The `SUPPLIER DEPTH` control top-right re-runs the
traversal — every figure and every node is computed live, nothing is stored.

![Risk impact analysis for an East Asia earthquake, showing 12 affected products across 506 dependency paths and the blast-radius graph](docs/screenshots/03-risk-impact.png)

### Product dependency network

The bill of materials with allocation shares, and — on the right — the payoff of
the graph model. The SmartHome Hub Pro's **highest-risk country is Taiwan, and
it is 2–4 hops away**: the product buys nothing there. Its microcontroller comes
from a Malaysian distributor. A bill-of-materials report ends at that
distributor and never surfaces Taiwan at all.

![Product page for the SmartHome Hub Pro, showing its bill of materials and a risk-exposure panel where Taiwan appears as 4 suppliers 2 to 4 hops away](docs/screenshots/04-product-detail.png)

### Graph explorer

The full network, with an `Export Control Restrictions` risk event selected. The
inspector reads its stored properties straight off the node, and **Expand
connections** pulls that node's neighbours onto the canvas from
`/api/graph/neighbours/:id`.

![Graph explorer showing the whole supply network with a risk event node selected and its properties in the inspector panel](docs/screenshots/05-explorer.png)

### Dependency path finder

The clearest statement of why this is a graph problem. SmartHome Hub Pro has no
commercial relationship with Hsinchu Wafer Foundry, yet they are connected in
**four hops** — and the chain crosses `REQUIRES`, `SUPPLIED_BY` and two
`DEPENDS_ON` edges, resolved by a single variable-length Cypher pattern.

![Dependency path finder showing SmartHome Hub Pro connected to Hsinchu Wafer Foundry in four hops via the ARM microcontroller, Delta Components and Nova Semiconductor](docs/screenshots/06-path-finder.png)

<details>
<summary>Landing page and dashboard</summary>

The landing page states the problem and shows the network at a glance, with
each risk card's supplier / component / product counts coming from a live
traversal rather than a stored rollup.

![SupplyGraph landing page with the network overview counters and three active supply-chain risk cards](docs/screenshots/01-landing.png)

The dashboard ranks products by exposure across every active disruption, naming
the risk that drives each score, and lists the suppliers the most of the
catalogue depends on. Note that Kyoto Materials Lab and Hsinchu Wafer Foundry
each reach all 12 products from **one and two tiers up** — neither appears on
any bill of materials.

![SupplyGraph dashboard showing products ranked by exposure score and a critical-supplier table listing how many products each supplier reaches](docs/screenshots/02-dashboard.png)

</details>

---

## Key Cypher queries

All Cypher lives in [`server/src/repositories/`](server/src/repositories/), and
every statement is parameterised — there is no string-concatenated Cypher
anywhere in this codebase.

### 1. Risk blast radius — the flagship traversal

`server/src/repositories/risk.repository.js` → `findRiskImpactRows`

```cypher
MATCH (risk:RiskEvent)-[:AFFECTS]->(country:Country)
WHERE ($riskId IS NULL OR risk.id = $riskId)
  AND (NOT $activeOnly OR risk.status = 'ACTIVE')

// Suppliers physically exposed to the disrupted region.
MATCH (country)<-[:LOCATED_IN]-(origin:Supplier)

// Walk *down* the dependency chain: who relies on that exposed supplier?
MATCH depPath = (origin)<-[:DEPENDS_ON*0..5]-(downstream:Supplier)
WHERE length(depPath) <= $maxDepth

// ...and out to the parts and finished products they feed.
MATCH (downstream)<-[supplied:SUPPLIED_BY]-(part:Part)<-[required:REQUIRES]-(product:Product)

RETURN risk, country, origin, downstream, supplied, part, required, product,
       nodes(depPath) AS depChain,
       length(depPath) AS dependencyDepth
ORDER BY dependencyDepth ASC
```

Three things worth pointing out:

- **`*0..5` including zero.** A length-0 match keeps directly-exposed suppliers
  in the same result set as indirect ones, so one query answers both "who is hit"
  and "who is hit through someone else".
- **The depth bound is a predicate, not a parameter.** Cypher does not accept a
  parameter as the upper bound of a variable-length pattern, so the pattern
  carries a hard ceiling (`config.maxTraversalDepth`) and the caller's depth is
  applied as `WHERE length(depPath) <= $maxDepth`. The API rejects any depth
  above that ceiling rather than silently returning truncated results.
- **`nodes(depPath)`** returns the intermediate suppliers, so the visualisation
  can draw the real chain rather than just its endpoints.

Passing `$riskId` as `null` widens the same query to every active risk, which is
how the dashboard ranks products without a second query shape.

### 2. Dependency path finder

`server/src/repositories/product.repository.js` → `findDependencyPaths`

```cypher
MATCH path = (product:Product { id: $productId })
             -[:REQUIRES|SUPPLIED_BY|DEPENDS_ON*1..6]->
             (supplier:Supplier { id: $supplierId })
WHERE length(path) <= $maxHops
WITH path, length(path) AS hops
ORDER BY hops ASC
LIMIT $limit
RETURN hops,
       [n IN nodes(path)         | { labels: labels(n), props: properties(n) }] AS pathNodes,
       [r IN relationships(path) | { type: type(r), props: properties(r) }]     AS pathRels
```

This is the query the model was designed for. Because all three relationship
types point the same direction, one directed pattern walks
`Product → Part → Supplier → …upstream suppliers`, and shortest paths come first
because those are the ones a planner can act on. The list comprehensions project
labels and properties so the API never leaks driver internals to the browser.

### 3. Critical supplier analysis

`server/src/repositories/risk.repository.js` → `findCriticalSuppliers`

```cypher
MATCH (product:Product)-[:REQUIRES]->(part:Part)-[supplied:SUPPLIED_BY]->(direct:Supplier)
MATCH depPath = (direct)-[:DEPENDS_ON*0..5]->(supplier:Supplier)
WHERE length(depPath) <= $maxDepth
MATCH (supplier)-[:LOCATED_IN]->(country:Country)

RETURN supplier,
       country,
       count(DISTINCT product) AS affectedProducts,
       count(DISTINCT part)    AS affectedParts,
       min(length(depPath))    AS closestTier,
       count(DISTINCT CASE WHEN supplied.allocationPercent = 100 THEN part END) AS soleSourcedParts
ORDER BY affectedProducts DESC, soleSourcedParts DESC, supplier.reliabilityScore ASC
LIMIT $limit
```

Walking _up_ through `DEPENDS_ON` is what separates this from a purchasing
report: a wafer foundry that appears on no bill of materials still surfaces here
with every product that transitively depends on it. `soleSourcedParts` counts
parts that reach the supplier through a 100%-allocation link — the definition of
a single point of failure in this model.

### 4. Supplier blast radius

`server/src/repositories/supplier.repository.js` → `findSupplierImpact` — the
same traversal as (1) but rooted at a supplier, answering "if this vendor stops,
what stops with it?".

### 5. Product upstream tiers

`server/src/repositories/product.repository.js` → `findUpstreamTiers` — the
suppliers behind a product's tier-1 list, which is the query a relational bill of
materials structurally cannot answer.

---

## Architecture

```
                          Browser
                             │
                             ▼
                  ┌──────────────────────┐
                  │       Next.js        │  App Router (client components)
                  │  React 19 · Tailwind │  TanStack Query — loading/empty/error
                  │  React Flow · dagre  │  Graph canvas + layered layout
                  └──────────┬───────────┘
                             │  REST (JSON)
                             ▼
                  ┌──────────────────────┐
                  │   Node + Express     │  routes → controllers → services → repositories
                  │  parameterised Cypher│  scoring, graph mapping, error translation
                  └──────────┬───────────┘
                             │  neo4j-driver (Bolt + TLS)
                             ▼
                  ┌──────────────────────┐
                  │       CognoDB        │  Graph database · openCypher
                  └──────────────────────┘
```

**The browser never talks to CognoDB.** Credentials live only in the API's
environment, and the API is read-only by design — there is no write endpoint,
because this is an analysis tool, not an admin console.

### Backend layering

| Layer                | Responsibility                                                          |
| -------------------- | ----------------------------------------------------------------------- |
| `routes/`            | URL → controller. Declarative, no logic.                                |
| `controllers/`       | Parse and bound query parameters, call one service, shape the envelope. |
| `services/`          | Domain logic: exposure scoring, roll-ups, graph assembly. No Cypher.    |
| `repositories/`      | Cypher only. Every statement parameterised.                             |
| `config/database.js` | One shared driver, one session per query, driver-error translation.     |

The API returns a consistent envelope:

```jsonc
// success
{ "success": true, "data": { … } }

// failure
{ "success": false, "error": { "code": "DATABASE_UNAVAILABLE", "message": "…" } }
```

### Graph payloads are frontend-shaped

Raw Neo4j nodes never reach the browser. `server/src/utils/graph.js` folds
traversal results into a de-duplicated document React Flow can render directly:

```jsonc
{
  "nodes": [
    {
      "id": "prod_001",
      "type": "product",
      "label": "SmartHome Hub Pro",
      "properties": {
        "sku": "SH-100",
        "exposure": "HIGH",
        "exposureScore": 89,
      },
    },
  ],
  "edges": [
    {
      "id": "prod_001|REQUIRES|part_001",
      "source": "prod_001",
      "target": "part_001",
      "type": "REQUIRES",
      "properties": { "quantity": 1, "critical": true },
    },
  ],
}
```

Node and edge ids are **business keys**, never internal database ids — which
keeps the payload stable across re-seeds and avoids depending on
vendor-specific functions like `elementId()`.

---

## Tech stack

**Frontend** — Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS,
TanStack Query, React Flow (`@xyflow/react`) with dagre layout, Lucide icons.

**Backend** — Node.js 20, Express 4, `neo4j-driver` over Bolt + TLS, `cors`,
`compression`, `morgan`, `dotenv`.

**Database** — CognoDB (openCypher), connected with the official Neo4j
JavaScript driver over `bolt+s://`.

---

## Project structure

```
supplygraph/
├── client/                        # Next.js frontend
│   ├── app/
│   │   ├── page.tsx               # Landing
│   │   ├── dashboard/             # Network overview
│   │   ├── products/[id]/         # Bill of materials + upstream tiers + graph
│   │   ├── suppliers/[id]/        # Supplier profile + blast radius
│   │   ├── risks/[id]/            # Risk impact analysis
│   │   └── explorer/              # Interactive canvas + path finder
│   ├── components/
│   │   ├── graph/                 # GraphViewer, EntityNode, layout, NodeInspector, PathTrail
│   │   ├── layout/                # Header, footer, search, depth control
│   │   └── ui/                    # Primitives, badges, loading/empty/error states
│   └── lib/                       # api.ts, types.ts, design.ts, format.ts
│
├── server/                        # Express API
│   ├── src/
│   │   ├── config/                # env.js, database.js (driver + error translation)
│   │   ├── routes/                # index.js
│   │   ├── controllers/           # index.js
│   │   ├── services/              # dashboard, product, supplier, risk, graph
│   │   ├── repositories/          # ← all Cypher lives here
│   │   ├── middleware/            # errorHandler.js, notFound.js
│   │   └── utils/                 # graph mapping, risk scoring, validation
│   ├── scripts/                   # seed.js, clearDatabase.js, validateData.js, verifyQueries.js
│   └── data/                      # committed seed dataset (JSON)
│
├── docs/graph-model.md
└── README.md
```

---

## Running locally

**Prerequisites:** Node.js 18.18+ (20 recommended) and a CognoDB instance.

### 1. CognoDB setup

1. Create an instance in CognoDB Cloud.
2. Copy the connection URI (`bolt+s://<instance>.databases.cognodb.cloud`), the
   generated username (`cognodb`), and the password — **the password is shown
   only once**, so save it immediately.

### 2. Backend

```bash
cd server
npm install
cp .env.example .env        # then fill in your CognoDB credentials
npm run seed                # loads 91 nodes / 227 relationships
npm run verify              # runs every traversal and prints what came back
npm run dev                 # http://localhost:5000
```

`npm run seed` validates the dataset before writing anything, creates the
uniqueness constraints, clears previous SupplyGraph data, and reports what it
loaded:

```
  SupplyGraph Seeder

  ✓ Dataset validated
  ✓ Connected to CognoDB (bolt+s://…)
  ✓ 6 constraints ensured
  ✓ 10 countries created
  ✓ 6 categories created
  ✓ 25 suppliers created
  ✓ 30 parts created
  ✓ 12 products created
  ✓ 8 risk events created
  ✓ 227 relationships created

  Database seeded successfully — 91 nodes, 227 relationships.
```

### 3. Frontend

```bash
cd client
npm install
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:5000
npm run dev                 # http://localhost:3000
```

### Or run both from the repository root

```bash
npm install
npm run install:all
npm run seed
npm run dev                 # API on :5000, UI on :3000
```

Useful scripts: `npm run verify` (query smoke test), `npm run clear` (removes
only SupplyGraph-owned labels, never the whole database).

---

## Environment variables

### `server/.env`

| Variable                        | Required | Description                                           |
| ------------------------------- | -------- | ----------------------------------------------------- |
| `COGNODB_URI`                   | ✅       | `bolt+s://<instance>.databases.cognodb.cloud`         |
| `COGNODB_USERNAME`              | ✅       | Generated username, normally `cognodb`                |
| `COGNODB_PASSWORD`              | ✅       | Shown once at instance creation                       |
| `COGNODB_DATABASE`              | —        | Named database, if the instance exposes more than one |
| `PORT`                          | —        | Default `5000`                                        |
| `NODE_ENV`                      | —        | `development` \| `production`                         |
| `CLIENT_URL`                    | —        | Comma-separated list of allowed CORS origins          |
| `COGNODB_POOL_SIZE`             | —        | Connection pool size, default `20`                    |
| `COGNODB_CONNECTION_TIMEOUT_MS` | —        | Default `10000`                                       |
| `COGNODB_TX_RETRY_MS`           | —        | Default `4000`                                        |

### `client/.env.local`

| Variable              | Required | Description                                       |
| --------------------- | -------- | ------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | ✅       | Base URL of the API, e.g. `http://localhost:5000` |

The server refuses to start if the three required database variables are
missing, and prints exactly which ones. `.env` is gitignored; `.env.example` is
committed.

---

## API reference

All endpoints are `GET` and return the `{ success, data }` envelope.

| Endpoint                                                | Description                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| `/api/health`                                           | Service + live database connectivity (503 when unreachable)           |
| `/api/dashboard`                                        | Counts, exposure ranking, critical suppliers, risk feed — one request |
| `/api/products`                                         | Product catalogue with sourcing footprint                             |
| `/api/products/:id/dependencies?depth=`                 | BOM, upstream tiers, risk exposure, subgraph                          |
| `/api/suppliers`                                        | Supplier directory                                                    |
| `/api/suppliers/critical?limit=&depth=`                 | Ranked by transitive product reach                                    |
| `/api/suppliers/:id`                                    | Supplier profile                                                      |
| `/api/suppliers/:id/impact?depth=`                      | Downstream blast radius                                               |
| `/api/countries`                                        | Countries with supplier and risk counts                               |
| `/api/risks`                                            | Risk watchlist with live impact counts                                |
| `/api/risks/:id/impact?depth=`                          | **Flagship** — blast radius, ranked products, subgraph                |
| `/api/graph/network?riskId=&productId=&country=&depth=` | Explorer data                                                         |
| `/api/graph/neighbours/:id?limit=`                      | One-hop expansion for a node                                          |
| `/api/graph/schema`                                     | Label and relationship counts                                         |
| `/api/paths?productId=&supplierId=&maxHops=`            | Dependency path finder                                                |
| `/api/search?q=`                                        | Cross-label free-text lookup                                          |

`depth` is bounded to `0–5` and `maxHops` to `1–6`; anything outside returns
`400 INVALID_REQUEST` rather than being silently clamped.

---

## How exposure is scored

The graph says _whether_ a product is reachable from a disruption. It does not
say how badly it would hurt. `server/src/utils/riskScoring.js` turns the facts
found along each traversal path into a 0–100 score:

```
score = severityWeight(risk.severity)          // CRITICAL 32 · HIGH 26 · MEDIUM 18 · LOW 10
      + country.riskScore        × 0.20        // up to 20
      + criticalityWeight(part.criticality)    // HIGH 18 · MEDIUM 11 · LOW 5
      + allocationPercent        × 0.15        // up to 15 — sole-sourced hurts most
      + (REQUIRES.critical ? 4 : 0)
      − dependencyDepth          × 8           // distance dilutes impact

band: ≥70 HIGH · ≥45 MEDIUM · else LOW
```

The weights sum to a theoretical maximum of **89**, deliberately below the 100
clamp. An earlier set summed to 115, which meant every severe path pegged at 100
and the ranking collapsed into a tie — a score that saturates cannot order
anything.

A product's exposure is its **worst** path, not the average — one broken
sole-source line stops the build regardless of how healthy the rest of the bill
of materials is. The worst path alone still leaves ties, though, because several
products share the same worst component. So a capped **breadth premium** of up
to 10 separates them, measured in _distinct exposed components_:

```
exposure = worstPathScore + min(10, (distinctExposedParts − 1) × 2)
```

Breadth is counted in distinct parts rather than traversal rows on purpose: a
row count is a combinatorial artifact — the same part-product pair repeats once
per exposed supplier and per dependency chain reaching it, inflating into the
hundreds and compressing into a band too narrow to discriminate. Distinct
components is what a sourcing team would actually count.

The weights are business policy, so they live in one readable JavaScript module
rather than inside a query. Every input is a real node or relationship property,
which is why the score can be explained rather than just displayed.

---

## Error handling

**When CognoDB is unreachable**, the server still starts — a dead database
should surface as a clear API response with a retry path, not as a process that
refuses to boot and a frontend that only sees a connection reset.

Driver exceptions are translated once, in `config/database.js`, and never leak:

```json
{
  "success": false,
  "error": {
    "code": "DATABASE_UNAVAILABLE",
    "message": "Supply-chain data is temporarily unavailable. The graph database could not be reached."
  }
}
```

The frontend branches on that code and renders a dedicated state — "We could not
load the network / CognoDB is currently unreachable" with a **Try again** button
— distinct from a 404 and from a generic failure. Network failures and request
timeouts on the client are mapped to the same code, so an API that is asleep on
a free tier produces the same helpful screen as a database that is down.

Every screen implements four states: **loading** (skeletons shaped like the
content they replace), **success**, **empty** (e.g. "no affected products — this
risk has no path to any product within N supplier tiers"), and **error**.

---

## Deployment

```
  graph-database-application-ruby.vercel.app        (Next.js on Vercel)
                        │
                        │ HTTPS
                        ▼
  graph-database-application-br7y.onrender.com      (Express on Render)
                        │
                        │ Bolt + TLS
                        ▼
  db-c39aa286.bravo.databases.cognodb.com           (CognoDB Cloud)
```

Both halves deploy from the same repository; each platform is pointed at its own
subdirectory, which is the only monorepo-specific configuration needed.

**Frontend (Vercel)** — root directory `client`, framework preset Next.js. One
variable: `NEXT_PUBLIC_API_URL`, set to the API origin. It is compiled into the
bundle, so it has to exist before the first build rather than being added after.

**Backend (Render)** — root directory `server`, build `npm install`, start
`npm start`, health check `/api/live`. Five variables: `COGNODB_URI`,
`COGNODB_USERNAME`, `COGNODB_PASSWORD`, `NODE_ENV=production`, and `CLIENT_URL`
set to the deployed frontend origin.

Two details that are easy to get wrong:

- The health check points at `/api/live`, not `/api/health`. `/api/health`
  reports database connectivity and returns **503** when the graph is briefly
  unreachable — a platform health check would read that as a dead container and
  restart a perfectly healthy process. `/api/live` only asserts that the process
  is serving.
- `CLIENT_URL` is enforced exactly in production. The development allowance for
  any `localhost` port exists because Next.js silently moves to the next free
  port when 3000 is taken, and a CORS rejection in the browser is
  indistinguishable from an outage — but that leniency stops at `NODE_ENV=production`.

The database is seeded once from a developer machine (`npm run seed` with
production credentials in `server/.env`). The seeder never runs on the host:
both deployments are read-only clients of the same CognoDB instance.

---

## Trade-offs and future work

**Deliberate choices**

- **No authentication and no CRUD.** The assignment is about graph modelling and
  traversal; login flows and "edit supplier" forms would demonstrate neither.
  The API is read-only by design.
- **Scoring in JavaScript, not Cypher.** The weights are business policy that
  changes independently of the data model, and keeping them in one module makes
  them reviewable and testable without touching a query.
- **The whole network is sent to the explorer.** At 91 nodes that is cheaper than
  paginating a graph, and filtering client-side keeps interaction instant. A
  larger dataset would need server-side windowing.
- **Business keys as graph ids.** Slightly more work than `elementId()`, but the
  payload stays stable across re-seeds and portable across openCypher engines.
- **Client-side data fetching.** Every screen shows real loading, empty and error
  states, which server components would have hidden behind a blank page.

**Known limits**

- `soleSourcedParts` in the critical-supplier query counts parts reaching a
  supplier through a 100%-allocation link. For a tier-1 supplier that is exact;
  for an upstream tier it is an upper bound.
- Traversal depth is capped at 5 (`config.maxTraversalDepth`), matched to the
  hard-coded ceiling in the Cypher patterns. Raising it means editing both.
- Risk severity and country risk scores are seeded, not derived from a feed.

**Next steps** — historical risk timelines so exposure can be trended;
alternative-sourcing suggestions (find a supplier that makes the same part and
avoids the affected region — a natural graph query); shortest-path weighting by
lead time rather than hop count; and server-side graph windowing for larger
networks.

---

## Licence

Built as a technical assignment. Seed data is fictional.
