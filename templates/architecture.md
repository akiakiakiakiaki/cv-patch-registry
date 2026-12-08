<!-- KIT-OWNED template. /architect creates architecture.md in the project root from it. -->
# Architecture: {{PROJECT_NAME}}

## 1. Overview
Short description + diagram (Mermaid) of the building blocks: apps, packages, services, external systems.

## 2. Repository structure
```
apps/web        Next.js + MUI          (apps)
apps/mobile     Expo (later)           (apps)
packages/...    project packages / library packages
.githooks/      git hooks (secrets, lint, typecheck, tests)
```
Shared library: version, packages used.

## 3. Data model
Entities, relations, multi-tenancy, deletion concept. (The Drizzle schema is the source; overview only here.)

## 4. Ports and adapters
| Port | Adapter (dev/test) | Adapter (staging/prod) | Configuration (env name) |
|---|---|---|---|

## 5. Auth and permissions
Sign-in methods, roles, permission matrix (rough).

## 6. Integrations
Per external system: purpose, direction, failure behaviour.

## 7. Environments and deployment
local / CI / staging / demo / production: what runs where, which DB, which adapters.

## 8. Test strategy (project-specific)
Deviations/additions to `docs/testing.md`, test DB, seeds.

## 9. Costs and licenses
| Service | Plan | Cost | Limits/notes |
|---|---|---|---|
| (e.g. Vercel Hobby) | Free | 0 € | non-commercial only; client projects need Pro |

## 10. Risks and open points
