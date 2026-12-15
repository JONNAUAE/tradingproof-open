# TradingProof Open

**The TradingProof chart, open source — with live on-chain order flow for any token on CoinGecko.**

TradingProof Open is the open edition of the [TradingProof](https://tradingproof.ai) charting software. It runs the real TradingProof chart engine (candles, pan, zoom, pinch, drawing tools, technical indicators) and adds an order-flow layer rebuilt every ~3 seconds from CoinGecko on-chain trades across **all** pools of a token: footprint inside each candle with imbalances, large-trade bubbles, volume profile and value area, sessions with HVN/LVN, delta and cumulative delta (CVD). It also draws an **estimated** liquidation heatmap for BTC, ETH, SOL, BNB and XRP, and ships an MCP server so your own AI assistant can write indicators over the order flow.

Built for the CoinGecko hackathon — track **Analytics, Data & Media**.

> Charting and analysis software. Not financial advice.

- **Live demo:** [tradingproof-open.vercel.app](https://tradingproof-open.vercel.app)
- **License:** Apache-2.0 with a required visible attribution (see [License and attribution](#license-and-attribution))

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJONNAUAE%2Ftradingproof-open&project-name=tradingproof-open&repository-name=tradingproof-open&env=COINGECKO_API_KEY&envDescription=CoinGecko%20API%20key%20(server%20only)&envLink=https%3A%2F%2Fwww.coingecko.com%2Fen%2Fapi)

## Screenshots

| Chart with order flow | Liquidation heatmap (estimated) |
| --- | --- |
| ![Chart with footprint, bubbles and volume profile](docs/screenshots/chart-orderflow.png) | ![Estimated liquidation heatmap](docs/screenshots/liquidation-heatmap.png) |
| **Markets on a phone** | **MCP code panel** |
| ![Coin tab: fundamentals and CoinGecko news of the coin on the chart](docs/screenshots/coin-tab.png) | ![Indicator created by an AI assistant through MCP](docs/screenshots/mcp-code-panel.png) |
| ![Trending Solana memes, Top 100 pairs and the donation strip on a phone](docs/screenshots/markets-mobile.png) | |

## Features

- **The real TradingProof chart** — candles, drag, zoom, pinch, double tap, drawing tools and technical indicators, edge to edge under one top bar. Spanish and English, dark and light themes, designed first for a 375 px phone.
- **Live order flow (~3 s)** — footprint (X-ray inside each candle) with imbalances, large-trade bubbles, volume profile and value area, sessions with HVN/LVN, delta and CVD. Built from on-chain trades of every pool of the token, with off-market prints filtered out. For a pair such as BTC/USDT only the pools of that pair count, so a buy is the stablecoin going in; the top bar shows the session's buys and sells in US$.
- **Assets** — the 100 trending Solana meme tokens, the CoinGecko Top 100 as tradable pairs (BTC/USDT, one click to BTC/USDC) and a search box, sortable by 24 h volume (most and least traded). Tokens with an **OF** badge have order flow.
- **Coin tab** — fundamentals of the coin on the chart (market cap, FDV, volume, supply, all-time high and low, categories) and its latest news from CoinGecko.
- **Estimated liquidation heatmap** — BTC, ETH, SOL, BNB and XRP, modelled from CoinGecko derivatives data (open interest, prices and venues). It is an estimate, labelled as such in the app.
- **MCP server + code panel** — connect Claude, ChatGPT or any MCP client; the assistant writes TradingProof formulas over the order flow and the code panel draws them.
- **Pro preview** — TradingProof Pro features shown blurred with a link to tradingproof.ai.
- **Donations** — a small strip under the market list with the Solana and Bitcoin addresses, copy buttons and QR codes generated in the browser (the project's addresses by default; a fork can set its own).

## Run it locally

Requirements: Node.js 22+ and [Bun](https://bun.sh) (or npm).

```bash
git clone https://github.com/JONNAUAE/tradingproof-open.git tradingproof-open
cd tradingproof-open
bun install
cp .env.example .env.local   # then set COINGECKO_API_KEY
bun run dev                  # http://localhost:3000
```

Other scripts: `bun run build`, `bun run start`, `bun run typecheck`, `bun test`.

### Environment variables

| Variable | Required | Where | Purpose |
| --- | --- | --- | --- |
| `COINGECKO_API_KEY` | recommended | server only | CoinGecko API key (Pro / Analyst by default). Never exposed to the browser. Without a key the app falls back to the public APIs with a small request budget (8–12 calls a minute per public API; fewer list pages and the order flow of one pool per token): enough to open the app and look at one token at a time; when the budget runs out the chart says so and retries by itself. For smooth browsing set a key — a free Demo key works with `COINGECKO_API_PLAN=demo`. |
| `COINGECKO_API_PLAN` | no | server only | `pro` (default when a key is set) or `demo` for a Demo key (`api.coingecko.com`, pool-level on-chain data). |
| `COINGECKO_BUDGET_PER_MIN` | no | server only | CoinGecko requests per minute this deployment allows itself (a positive integer). Default: the plan's budget (pro 400, demo 25). With a key it replaces that budget, up or down; without a key it can only lower the public budgets. The demo deployment shares its key, so it caps itself. |
| `NEXT_PUBLIC_SITE_URL` | no | public | Public URL of the deployment (links and MCP snippets). |
| `NEXT_PUBLIC_REPO_URL` | no | public | Repository link in the header. Empty hides it. |
| `NEXT_PUBLIC_DONATION_SOL_ADDRESS` | no | public | Solana donation address. Empty uses the project's address (see [Support the project](#support-the-project)). |
| `NEXT_PUBLIC_DONATION_BTC_ADDRESS` | no | public | Bitcoin mainnet donation address (`bc1q…`, `bc1p…`, `1…` or `3…`, checksum verified). Empty uses the project's address. A malformed value hides that network instead of falling back. |

See [`.env.example`](.env.example).

## How the CoinGecko API is used

All calls are made **server-side** by one client (`src/server/cg/client.ts`) from the Next.js route handlers (`/api/open/*`, `/api/candles/*`, `/api/mcp`) with the deployer's key (`x-cg-pro-api-key` on `https://pro-api.coingecko.com/api/v3`, on-chain paths under `/onchain`). Responses are cached on the server (per-URL TTL, one request in flight per URL, a per-minute budget set by `COINGECKO_BUDGET_PER_MIN`) and at the CDN (`Cache-Control: s-maxage` + `stale-while-revalidate`), so many viewers share the same upstream requests; the browser never talks to CoinGecko directly and no CoinGecko data is stored in this repository.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/trending_pools`, then `…/pools` and `…/new_pools` (pages 1–5) | «Trending»: 100 Solana meme tokens, one row per token. |
| `GET /coins/markets` | «Top 100» by market cap (price, 24 h change, volume, logo) and prices of search results. |
| `GET /coins/list?include_platform=true`, `GET /onchain/networks` and `GET /onchain/networks/{network}/tokens/multi/{addresses}` | Maps each Top 100 coin to its most liquid on-chain token, so BTC, ETH, SOL, BNB… get order flow (cached for a day). |
| `GET /search` and `GET /onchain/search/pools` | Search box: name, ticker or token address. |
| `GET /onchain/networks/{network}/tokens/{address}?include=top_pools` | One asset by id (shared links). |
| `GET /onchain/networks/{network}/tokens/{address}/ohlcv/{minute\|hour\|day}` (`aggregate`, `before_timestamp`) | Candles of on-chain tokens across all pools, paged back in time; off-market wicks cut. |
| `GET /onchain/networks/{network}/tokens/{address}/trades` (cursor) | The trade tape behind footprint, bubbles, profile, sessions, delta and CVD — every pool of the token, off-market prints filtered; refreshed every ~2–3 s while a chart is open, shared through the server cache. |
| `GET /onchain/networks/{network}/tokens/{address}/pools?include=base_token,quote_token` | The token's pools and the token on each side: the order flow scope and the USDT / USDC pairs. |
| `GET /coins/{id}` (no tickers, community or developer data) | Coin tab: market cap, FDV, volume, supply, all-time high and low, categories. |
| `GET /news?coin_id={id}` | Coin tab: the latest news about the coin. |
| `GET /coins/{id}/ohlc/range` and `GET /coins/{id}/market_chart(/range)` | Candles of coins without a usable on-chain token (candles only, no order flow). |
| `GET /derivatives/exchanges/{id}?include_tickers=all` (Binance Futures, Bybit, OKX, Gate, Bitget), `GET /coins/{id}/ohlc` and `GET /coins/{id}/market_chart` | Open interest, funding, prices and volume for the estimated liquidation heatmap. |

The public app attributes the data with a visible **Data by CoinGecko** link and the CoinGecko logo in the top bar.

## How Solana is used

- **Order flow from Solana DEX trades.** The «Trending» list is made of Solana meme tokens; their order flow is rebuilt from on-chain swaps across every Solana pool of the token (Raydium, Orca, Meteora, Pump.fun AMM and others indexed by CoinGecko), with off-market prints filtered out.
- **SOL in the liquidation heatmap.** SOL is one of the five assets with an estimated liquidation heatmap.
- **Donations on Solana.** The donation strip under the market list shows the project's Solana address (or the deployer's, from `NEXT_PUBLIC_DONATION_SOL_ADDRESS`) with a [Solana Pay](https://solanapay.com) style `solana:` link and a QR code drawn in the browser — no third-party QR service.

## What is new since December 1

The TradingProof chart engine existed before the hackathon as private code inside [TradingProof](https://tradingproof.ai). Built during the hackathon:

- This **open edition** of the chart, as a standalone Next.js app you can deploy in one click.
- **Order flow for any CoinGecko token**, rebuilt from on-chain trades across all of its pools.
- The **estimated liquidation heatmap** from CoinGecko derivatives data.
- The **MCP server** and the code panel, so any AI assistant can create indicators over the order flow.
- The market lists (trending Solana memes, the Top 100 as USDT / USDC pairs, search, sorting by volume), the Coin tab with fundamentals and news, the Pro preview, the donation wallet and this documentation.

## Architecture

```
Browser (Next.js 15 · React 18)
├─ Header · MarketsPanel · BottomDock · PoweredBy      src/open/shell/**
├─ TradingProof chart engine + order-flow layers       src/components, src/lib, packages/**
└─ fetch /api/open/*  ──────────────┐
                                    ▼
Next.js route handlers (server)     src/app/api/open/**
├─ /api/open/markets          trending · top · search lists
├─ /api/open/asset            one asset by id (shared links)
├─ /api/candles(/latest)      candles across all pools of a token, live candle
├─ /api/candles/cg-orderflow  order flow per candle from the trade tape
├─ /api/open/liq-heatmap      estimated liquidation model
└─ /api/mcp                   MCP server (6 tools)
         │  server cache + CDN cache (s-maxage, stale-while-revalidate)
         ▼
CoinGecko API (Pro / on-chain)  — key only on the server
```

Shared contracts live in [`src/open/contracts.ts`](src/open/contracts.ts) (lists, heatmap, chart view bridge, indicators) and [`src/open/symbols.ts`](src/open/symbols.ts) (asset ids: `OC_…` on-chain tokens with order flow, `CG_…` coins with candles only).

## MCP: let your AI write indicators

The app exposes an MCP server (Streamable HTTP, JSON-RPC 2.0, protocol `2025-06-18`) at `/api/mcp`, served in-process by the same deployment. Your assistant gets six tools:

| Tool | What it does |
| --- | --- |
| `list_markets` | Trending Solana memes, Top 100 or a search; each item has the `id` the other tools take. |
| `get_candles` | OHLCV candles of an asset. |
| `get_orderflow` | Order flow per candle of an on-chain token (`OC_…` ids): buy, sell, delta, CVD, POC / VAH / VAL, trade count, large trades. |
| `get_liquidation_heatmap` | **Estimated** liquidation levels for BTC, ETH, SOL, BNB or XRP. |
| `formula_reference` | The TradingProof formula language: functions, order flow series, limits and examples. |
| `create_indicator` | Validates a formula and returns a link (`/?ind=…`) that opens the chart with the indicator drawn, plus a token for the code panel. Errors come back with line and column. It also runs the formula once on synthetic sample data (300 one-minute candles with order flow, across 00:00 UTC) and reports `sampleCheck`; if every output comes out empty there (a period longer than the history, `0 / 0`, a condition that never holds) the answer is still `valid: true` — the formula is correct and may draw on a longer history — but carries a `warning`. Names lose invisible characters (zero-width, bidi overrides). |

Connect any MCP client that supports remote (HTTP) servers to:

```
https://YOUR-DEPLOYMENT/api/mcp
```

For example, in Claude Desktop or Claude Code add a remote MCP server with that URL; in other clients use their «add MCP server» setting. Then ask, for instance: *«Create an indicator that marks candles where delta flips sign with volume above its 20-bar average.»*

## License and attribution

TradingProof Open is licensed under the [Apache License 2.0](LICENSE), with the attribution notice in [NOTICE](NOTICE).

**Attribution is required:** if you use, modify or redistribute this software and show the chart to users, keep **«Powered by TradingProof»** visible, with a link to https://tradingproof.ai, on the page where the chart is shown — the same model as TradingView's Lightweight Charts. The included `PoweredBy` component (bottom-left of the chart area) does exactly that; leave it in place.

«TradingProof» and its logo are trademarks of TradingProof; the license does not grant rights to use them beyond describing the origin of the software.

## Support the project

TradingProof Open is free. If it is useful to you, a donation helps keep the public demo and its data costs running. These are the project's addresses; the strip under the market list in the app shows the same ones, with copy buttons and wallet links.

| Solana | Bitcoin |
| :---: | :---: |
| <img src="docs/donate/solana.png" width="180" alt="QR code of the Solana donation address"> | <img src="docs/donate/bitcoin.png" width="180" alt="QR code of the Bitcoin donation address"> |
| `EKgBJDakHiBUY6G21Dfm3xKKG28Ng1A6v6tRmLT1j74s` | `bc1q3ylwppllzqyz6q9fp8wnsjpmfxwflz3xyh845c` |
| SOL or SPL tokens, Solana network only | BTC, Bitcoin network only (native SegWit) |

Running a fork? Set `NEXT_PUBLIC_DONATION_SOL_ADDRESS` and `NEXT_PUBLIC_DONATION_BTC_ADDRESS` to your own addresses, and regenerate these images with `bun scripts/donate-qr.ts` if you publish them.

## Disclaimer

TradingProof Open is charting and analysis software. Nothing in it is financial advice or a recommendation to buy or sell any asset. The liquidation heatmap is an estimate built from public derivatives data, not a record of real liquidation orders. Market data is provided by CoinGecko and may be delayed or incomplete.
