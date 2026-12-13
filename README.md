# Next of Kin

Next of Kin is a Solana estate vault for the Long Tail: CoinGecko API Hackathon (Consumer Apps). It keeps crypto from disappearing when someone dies, without a paid death oracle.

The owner names heirs, chooses an inactivity period, and checks in with their wallet. If the clock runs out, each heir gets a plain-English email and a claim page that shows the estate in live US dollars.

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Wallet approval stays in an on-site popup (Phantom or Solflare). Transactions run on **Solana Devnet**.

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_KEY` | Server-only CoinGecko key. Optional. Public endpoints are used when it is empty. |
| `COINGECKO_API_TIER` | `demo` uses `https://api.coingecko.com/api/v3` and `x-cg-demo-api-key`. `pro` uses `https://pro-api.coingecko.com/api/v3` and `x-cg-pro-api-key`. |
| `RESEND_API_KEY` | Optional. Without it, warning and claim emails are still rendered in the app. |
| `RESEND_FROM_EMAIL` | From address. `onboarding@resend.dev` can only deliver to the email on the Resend account until a domain is verified. |
| `SOLANA_RPC_DEVNET` / `NEXT_PUBLIC_SOLANA_RPC_DEVNET` | Devnet RPC. Defaults to `https://api.devnet.solana.com`. |
| `SOLANA_RPC_MAINNET` | Used only to read a public wallet for valuation. |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `VAULT_DB_TOKEN` | Durable vault store used in production. When all three are set, vaults are read and written through two `SECURITY DEFINER` Postgres functions (`nok_load`, `nok_save`) that require the server-only `VAULT_DB_TOKEN`; the table itself has RLS on with no policies. |
| `VAULT_DATA_DIR` | Local fallback JSON store when Supabase is not configured. Defaults to `/tmp/next-of-kin` (fine for `npm run dev`, not durable on serverless). |
| `NEXT_PUBLIC_APP_URL` | Origin baked into claim links. |

Never commit `.env.local`. `.env.example` lists every variable with empty secrets.

### Judge path (about two minutes)

1. Connect a Devnet wallet. On **Profile**, get free Devnet SOL if the balance is empty. The public RPC airdrop is closed on Devnet, so the **Get Devnet SOL** button opens [faucet.solana.com](https://faucet.solana.com); any Devnet web faucet works.
2. Launch **2-minute demo mode**. It names the connected wallet as the heir when nobody is saved yet, so one wallet can play owner and heir.
3. On **Vault**, pick assets (or inspect any mainnet address) and **Lock into vault** with a small SOL deposit. The signature is a real transfer.
4. On **Heartbeat**, watch Active → Grace window (final 30 seconds) → Claimable. **Check in & reset clock** is a Memo transaction. Open the email previews; they send through Resend when a key is set.
5. Open **Claim** for that vault id. Read the dollar letter, the liquidity notes, and the USDC estimate, then **Claim to this wallet**. Solscan Devnet links the transfer.

## How CoinGecko API is used

All CoinGecko calls go through server routes under `/api/coingecko/*`. The browser never sees the key.

`lib/coingecko.ts` chooses the host from `COINGECKO_API_TIER`:

- `pro` + key → `https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`
- `demo` or a key without pro → `https://api.coingecko.com/api/v3` with `x-cg-demo-api-key`
- no key → the public API, and the UI still renders

| Route | CoinGecko endpoint | What the product does with it |
| --- | --- | --- |
| `/api/coingecko/catalog` | `/simple/price`, `/coins/markets?category=xstocks-ecosystem`, `/nfts/{id}` | Live prices for stables, xStocks, SPL tokens, and NFT floors. |
| `/api/coingecko/value` | same, plus `/onchain/networks/solana/tokens/{mint}` | Values an estate manifest and attaches a Liquidity Health badge. |
| `/api/coingecko/wallet` | `/onchain/wallets/{address}/balances?networks=solana`, with Solana RPC as fallback | Inspect any public wallet, or the connected Devnet wallet. |
| `/api/coingecko/pools` | `/onchain/networks/solana/tokens/{mint}/pools` | Pool depth and 24h volume inside Safe Convert. |
| `/api/coingecko/health` | price + USDC onchain token + Mad Lads floor | Profile connection check. |

Liquidity Health is plain English, not a score:

- **Instant Cash** — dollar stablecoins, or very deep pools
- **Liquid** — enough depth and volume for a patient sale
- **Thin Liquidity — sell in slices** — a full sale can move the price
- **Illiquid / Dust** — little volume, or a holding under $1

If onchain depth is missing on the current API tier, the badge says it was graded from 24h volume. Every surface that shows these numbers includes **Powered by CoinGecko API**.

Safe Convert calls Jupiter (`lite-api.jup.ag`, then `quote-api.jup.ag`) for a USDC quote and CoinGecko for the liquidity warning. It does not submit a swap.

## How Solana is used

The wallet adapter connects Phantom and Solflare in a modal on this site. There is no “open the wallet’s website” step.

Real Devnet transactions, each linked to Solscan:

| Action | What is signed |
| --- | --- |
| Lock / deposit | `SystemProgram.transfer` of SOL into a vault address. The server verifies the confirmed transaction before recording it. |
| Check in | Memo `NOK\|CHECKIN\|{vaultId}` signed by the owner. |
| Withdraw | Owner memo `NOK\|WITHDRAW\|{vaultId}`, then the escrow key signs the SOL transfer back. Closed once the vault is claimable. |
| Outgoing activity | A Devnet transaction whose fee payer is the owner also resets the clock. |
| Claim | The heir signs a fee-free message (or a memo if the wallet cannot sign messages). The escrow then transfers that heir’s SOL share. |

The escrow keypair is generated on the server and stored in the JSON vault file. It exists so a hackathon demo can release SOL without a deployed program. This is a **Devnet prototype**, not production custody. A production version would replace that key with a program or a Squads multisig.

Mainnet is read-only: paste a public address on the Vault page to value what that wallet holds. Deposits, check-ins, and claims do not touch mainnet.

Inactivity is 4, 8, 12, 26, or 52 weeks, with a 7-day grace window. Demo mode is 2 minutes, and the grace window is the final 30 seconds. Entering the grace window prepares the owner warning. Entering the claimable state prepares one email per heir. Both can also be triggered by hand on the Heartbeat page.

## Architecture

```
app/                 Next.js App Router pages and API routes
components/          Shell, motion, and the six product screens
lib/coingecko.ts     Server CoinGecko client (key stays here)
lib/quote.ts         Prices, NFT floors, liquidity badges
lib/vault-service.ts Clock, deposits, check-ins, claims, email dispatch
lib/store.ts         Supabase (production) or JSON file under VAULT_DATA_DIR
lib/solana-server.ts Verify transactions and sign escrow transfers
lib/email.ts         HTML letters + optional Resend delivery
```

Pages:

1. `/` Estate overview — health ring, countdown, USD total, category mix
2. `/vault` Asset picker and lock / withdraw
3. `/beneficiaries` Heirs, 100% allocation bar, inactivity and demo clock
4. `/checkin` Active → grace window → claimable, memo check-in, email log
5. `/claim` and `/claim/[vaultId]` Heir letter, liquidity guidance, claim, USDC estimate
6. `/profile` Wallet, alerts, CoinGecko health, demo launcher

Vault configs, beneficiaries, check-in timestamps, and email HTML are stored as one JSON document. In production it lives in Supabase Postgres (see the env table) so state survives across Vercel serverless instances; locally it falls back to a JSON file under `VAULT_DATA_DIR`.

## Scripts

```bash
npm run dev
npm run build
npm start
```
