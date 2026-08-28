# SupplyGraph — graph data model

## Labels and properties

| Label | Key | Properties |
| --- | --- | --- |
| `Product` | `id` | `name`, `sku`, `price`, `category` |
| `Part` | `id` | `name`, `partNumber`, `criticality` (`HIGH`/`MEDIUM`/`LOW`) |
| `Supplier` | `id` | `name`, `tier`, `reliabilityScore` (0–100), `leadTimeDays`, `specialisation` |
| `Country` | `code` | `name`, `region`, `riskScore` (0–100) |
| `RiskEvent` | `id` | `title`, `type`, `severity`, `status`, `startedOn`, `description` |
| `Category` | `id` | `name` |

## Relationships

| Relationship | Direction | Properties |
| --- | --- | --- |
| `REQUIRES` | `(Product)->(Part)` | `quantity`, `critical` |
| `SUPPLIED_BY` | `(Part)->(Supplier)` | `allocationPercent`, `leadTimeDays` |
| `DEPENDS_ON` | `(Supplier)->(Supplier)` | — |
| `LOCATED_IN` | `(Supplier)->(Country)` | — |
| `AFFECTS` | `(RiskEvent)->(Country)` | — |
| `BELONGS_TO` | `(Part)->(Category)` | — |

## Diagram

```mermaid
graph LR
  RiskEvent["RiskEvent<br/><small>severity, type, status</small>"]
  Country["Country<br/><small>code, riskScore</small>"]
  Supplier["Supplier<br/><small>reliabilityScore, leadTimeDays</small>"]
  Part["Part<br/><small>partNumber, criticality</small>"]
  Product["Product<br/><small>sku, price</small>"]
  Category["Category<br/><small>name</small>"]

  RiskEvent -->|AFFECTS| Country
  Supplier -->|LOCATED_IN| Country
  Supplier -->|"DEPENDS_ON (0..n tiers)"| Supplier
  Part -->|"SUPPLIED_BY<br/>allocationPercent"| Supplier
  Product -->|"REQUIRES<br/>quantity, critical"| Part
  Part -->|BELONGS_TO| Category
```

## Why the directions are what they are

Every relationship points from the **dependent** to the **thing it depends on**:

```
Product ──REQUIRES──▶ Part ──SUPPLIED_BY──▶ Supplier ──DEPENDS_ON──▶ Supplier ──LOCATED_IN──▶ Country
```

That single consistent orientation is what makes the dependency-path query a
one-liner: because all three of `REQUIRES`, `SUPPLIED_BY` and `DEPENDS_ON` point
the same way, a product can be connected to any upstream supplier with one
directed variable-length pattern, with no need to match undirected edges or
union several path shapes.

`AFFECTS` is the only relationship that points *into* the chain, because a risk
event is not a dependency — it is an external force applied to a region. Impact
analysis therefore reads the graph backwards from `Country`, which is exactly
what the blast-radius query does.

## Constraints and indexes

The seed script creates a uniqueness constraint on the key of every label:

```cypher
CREATE CONSTRAINT product_id  IF NOT EXISTS FOR (n:Product)   REQUIRE n.id   IS UNIQUE;
CREATE CONSTRAINT part_id     IF NOT EXISTS FOR (n:Part)      REQUIRE n.id   IS UNIQUE;
CREATE CONSTRAINT supplier_id IF NOT EXISTS FOR (n:Supplier)  REQUIRE n.id   IS UNIQUE;
CREATE CONSTRAINT risk_id     IF NOT EXISTS FOR (n:RiskEvent) REQUIRE n.id   IS UNIQUE;
CREATE CONSTRAINT category_id IF NOT EXISTS FOR (n:Category)  REQUIRE n.id   IS UNIQUE;
CREATE CONSTRAINT country_code IF NOT EXISTS FOR (n:Country)  REQUIRE n.code IS UNIQUE;
```

Each constraint is backed by an index, and every traversal in the application
starts from one of those keys — so the seeding step and the query plans line up.

## Dataset shape

| | Count |
| --- | --- |
| Products | 12 |
| Parts | 30 |
| Suppliers | 25 |
| Countries | 10 |
| Categories | 6 |
| Risk events | 8 |
| **Nodes** | **91** |
| **Relationships** | **227** |

The supplier network is a directed acyclic graph three tiers deep, and the tiers
are separated **geographically** on purpose:

| Tier | Role | Regions | Reached by |
| --- | --- | --- | --- |
| 1 | Distributors, contract manufacturers, assemblers | MY, VN, SG, US, DE, MX | `SUPPLIED_BY` — directly |
| 2 | Component makers (semis, RF, display, cells, power) | TW, KR, JP, CN | `DEPENDS_ON` — 1 hop |
| 3 | Wafer foundry, materials lab, magnetics | TW, JP, CN | `DEPENDS_ON` — 2 hops |

Parts are bought from tier 1, which is how electronics sourcing actually works:
you buy from a distributor or a CM, who sources from the fab. The high-risk
regions therefore sit *behind* the direct suppliers rather than beside them.

This is what makes the traversal depth meaningful instead of decorative. Under a
flat model where every supplier sells directly, every region reaches every
product in one hop and `DEPENDS_ON*0..n` returns the same answer at every depth.
With the tiers separated, a China export-control event reaches **0** products at
depth 0 and **12** at depth 1.

One deliberate exception: Pacific Microelectronics (tier 2, Taiwan) also supplies
the Ethernet PHY directly. Real sourcing is not perfectly layered, and it gives
the Taiwan risks a small non-zero footprint at depth 0.
