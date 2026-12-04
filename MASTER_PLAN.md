# MASTER PLAN: Meet-Date-Party global discovery platform

Spec: `../meet-date-party.md` (owner's master prompt). Status lives in IMPLEMENTATION_STATUS.md. Decisions are in ARCHITECTURE_DECISIONS.md.

## Owner decisions (2026-12-04)
- Parallel subagents are allowed.
- PostGIS ("best recommended way").
- Push directly to `main`. Security and branch protection come after completion.
- Research: Chrome MCP plus REA on public pages only.
- Approval gates still apply: production deploy, DNS, live payments, production data imports.

## Phase gates
| Phase | Scope | Owner (agent) |
|---|---|---|
| 0 | Audit, inventory, baseline tests: docs/program/PHASE0_AUDIT.md | Architect |
| 1 | Competitor research: docs/competitor-research/* | Research agents ×2 |
| 2 | Architecture, schema and migration `20261204120000_discovery_foundation` | Architect |
| 3 | Infrastructure alignment: ops/, Dockerfile, compose (PostGIS), health, backups, CI | Infrastructure agent |
| 4 | Unified shell: nav, city selector, Create menu, search, mobile nav | Architect |
| 5 | Geography: countries, cities, neighborhoods, PostGIS, city search, GeoNames/OSM import | Data agent + Architect |
| 6 | Aggregation engine, connectors, worker, admin sources, imports, duplicates | Data agent |
| 7–8 | Events, organizers, artists, RSVP, tickets, private events, calendar, nightlife, venues, maps, reviews, favorites | Events/Nightlife/Venues agent |
| 9 | Dating: preserve, add relationship intents and inclusive filters (Fastify module) | Dating agent |
| 10 + PART 10 | Go Out Together: outings, requests, consent, compatible people, outing chat | Social agent |
| 11, 13, 14 | Feed, stories, reactions, shares, videos, communities, professional networking, group, event and community chat, notifications | Social agent |
| 12 | Creator tiers, PPV, tips, earnings (sandbox) | Creator/Admin agent |
| 15 | Global search, recommendations, trending, discover hub | Architect |
| 16 + PART 9 | Admin modules, trust & safety, SEO, a11y, security, performance, readiness | Creator/Admin agent, QA, Architect |

## File ownership (ADR-010)
- **Architect:** prisma/**, src/lib/discovery/{http,geo,taxonomy,dispatch}.ts, handlers/{geo,search}.ts, src/components/discovery/{router,shell-widgets,discover}.tsx, src/components/social-shell.tsx, src/app/[[...slug]]/page.tsx, the legacy API route (reserved names only), status docs.
- **Data agent:** src/lib/aggregation/**, handlers/sources.ts, src/components/admin/sources.tsx, scripts/worker.ts, scripts/import-*.ts, tests/aggregation*.test.ts.
- **Events/Nightlife/Venues agent:** handlers/{events,venues}.ts, src/components/discovery/{events,nightlife,venues,map}.tsx, src/lib/discovery/{events,venues}-*.ts, tests/events*.test.ts, tests/venues*.test.ts.
- **Social agent:** handlers/{outings,communities,social}.ts, src/components/discovery/{go-together,communities,social}.tsx, home feed additions in src/components/discovery/home-extras.tsx, tests/social*.test.ts.
- **Creator/Admin/T&S agent:** handlers/{creator,admin}.ts, src/components/admin/console.tsx (+ admin/*.tsx except sources.tsx), src/components/discovery/creator-extras.tsx, src/proxy.ts, tests/admin*.test.ts.
- **Infrastructure agent:** Dockerfile, compose.yaml, ops/**, .github/workflows/**, docs/ops/**.
- **Dating agent:** modules/dating/** only.
- CSS: each agent appends to its own file `src/app/discovery-<agent>.css`, imported once in layout by the architect.
