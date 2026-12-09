# Data Hub (January release preview)

A preview of the Data Hub for end users: what the January release will look like and how it behaves. It runs entirely in the browser on **synthetic data**. No DQH service is connected, and no real product, table, rule, score or person appears anywhere.

## Run

```
pnpm install
pnpm start                      # http://localhost:4200/#/hub
```

## Tabs

| Route | Screen |
|---|---|
| `/#/hub/home` | **Home**: the estate at a glance. Overall score and change, domains, weakest products and dimensions |
| `/#/hub/data-products` | **Data Products**: the catalogue, with search, filters and sort |
| `/#/hub/data-products/:productId` | A data product: score, rule tallies, dimensions, its tables and rules |
| `/#/hub/my-data` | **My Data**: placeholder, content follows later |
| `/#/hub/monitoring/pipelines` | **Monitoring › Pipeline Monitor**: pipeline runs and failures |
| `/#/hub/monitoring/tables` | **Monitoring › Data Table Monitor**: freshness against SLA, load status, volume |
| `/#/hub/data-maturity` | **Data Maturity**: maturity levels 1–5 by product and capability |
| `/#/hub/requests` | **Feature requests**: list, +1 and request a feature (behind the `feature-requests` flag) |

**Ask Data Hub** (header button) opens a side panel that answers questions about the synthetic estate. It is simulated: answers come from simple keyword matching, not an AI service.

## Prototype controls

The dashed bar under the app header switches the screen state (Normal, Loading, Error, Empty) for every Data Hub tab. Deep links: `#/hub/home?demo=error`.

Feature flags can be switched in the URL, e.g. `#/hub?ff=feature-requests:off` or `#/hub?ff=data-hub:off`. They are remembered in `localStorage` (`dqh.feature-flags.v1`).

Feature requests keeps its data in `localStorage` (`dh.feature-requests.v1`). To demonstrate a failure, set `localStorage['dh.feature-requests.fail']` to `load`, `vote` or `create`.

## Data

`src/app/features/data-hub/core/data-hub.seed.ts` generates the whole estate from a fixed seed: 6 domains, about 30 products, their tables, rules, pipelines and maturity assessments. Every tab reads it through `DataHubStore`, so the tabs agree with each other. People are "Sample trustee N" and "Sample owner N". The demo date is 9 Dec 2026.

## Code map

| Path | Contents |
|---|---|
| `features/data-hub/core/` | Models, the synthetic seed, `DataHubStore`, `DataHubUi` (assistant panel state) |
| `features/data-hub/data-hub-shell/` | Prototype controls, page header with tabs, Ask Data Hub and Feature requests, the assistant column |
| `features/data-hub/home/` | Home |
| `features/data-hub/data-products/` | Catalogue and product detail |
| `features/data-hub/my-data/` | My Data placeholder |
| `features/data-hub/monitoring/` | Monitoring, Pipeline Monitor, Data Table Monitor |
| `features/data-hub/data-maturity/` | Data Maturity |
| `features/data-hub/assistant/` | Ask Data Hub panel |
| `features/data-hub/feature-requests/` | Feature requests: models, copy, mock backend, store, page and dialog |
