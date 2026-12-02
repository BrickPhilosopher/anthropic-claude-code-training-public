# SPEC · NWP-201 — Issue virtual cards from the console

> Load as context when building: `@docs/specs/NWP-201-issue-cards.md`

**Ticket:** [NWP-201](../tickets/NWP-201.md) · **Author:** John Hancock (with Claude Code) · **Status:** done

## Problem

Ops gets virtual cards by messaging the platform team, who create them by hand: hours of delay, 12–20 times a week, and two cards last month went out with the wrong limit because the request lived in a Slack thread. Ops needs to issue, list, and inspect cards in the console.

## Current state

Paths under `build-battle/merchant-console/`.

- `src/data/store.ts:16-38` — in-memory `Store` on `globalThis.__northwindStore` (survives dev reloads). No cards.
- `src/data/types.ts:1` — `Currency = "USD" | "EUR" | "GBP"`; `Merchant.currency`/`timezone` at `:14-22`.
- `src/data/merchants.ts:7-88` — each merchant has **one** currency (GBP `mch_04`/`mch_09`, EUR `mch_05`/`mch_06`, else USD); `merchantById` `:90`. Nothing checks a card currency against it.
- `src/lib/money.ts:15` `formatMoney` (the one formatter); `:46` `parseAmountToMinorUnits` (the one boundary parser, `null` on bad input).
- `src/lib/dates.ts:22` `formatInZone` (merchant-local); `:31` `formatDate` (UTC table date).
- `src/app/api/payments/route.ts:4-7` — route pattern: allowlist params, `NextResponse.json`. No error shape exists yet.
- `src/app/payments/page.tsx`, `src/app/payments/[id]/page.tsx` — server components read the store directly; `src/components/ui/payments/StatusBadge.tsx` maps status → label/dot/variant.
- `src/app/siteConfig.ts:5-10`, `src/components/ui/navigation/AppSidebar.tsx:26-51`, `src/components/ui/navigation/Breadcrumbs.tsx:7-12` — no `/cards`.
- `src/components/Drawer.tsx:185-195` — Radix Dialog drawer (`DrawerTitle`, `DrawerDescription`, focus trap, Escape, focus return). `Button` has `isLoading`.
- **Contradiction:** `.claude/rules/components.md` lists a `Dialog`; none exists. Use `Drawer`, do not add one.
- **Defect:** `src/data/queries.ts:81` sorts by `String(a.amount).localeCompare(...)`, so `994` ranks above `47980`.

## Domain rules

| Rule (quoted) | Source | What breaks if ignored |
| --- | --- | --- |
| "Money is integer minor units. `$250.00` is `25000`… Format once, at the edge" | `merchant-console/CLAUDE.md` | Wrong-limit incident repeats |
| "Generated numbers use the `4242` test BIN and a valid Luhn check digit" | `CLAUDE.md`, ticket rule 4 | Real-looking PANs |
| "The full number is returned exactly once, in the creation response" / "not left in client state after the success screen closes" | `CLAUDE.md`, `.claude/rules/cards.md` | PAN exposure |
| "`active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal. Guard the transition on the server" | `.claude/rules/cards.md` | Cancelled card revived |
| "Reject a missing merchant, a zero or negative limit, a limit above 5,000,000 minor units, and any currency outside `USD`, `EUR`, `GBP`. The client is not trusted." | ticket | Bad cards via direct POST |
| "Storage and bucketing are UTC. Display converts to the merchant's timezone." | `CLAUDE.md`, `ORG-STANDARDS.md` #4–5 | Audit times wrong |
| "Tailwind only. No inline `style` attributes" / "focus moves into it and returns on close, Escape closes it" | `.claude/rules/components.md` | Convention and a11y failures |

## Approach

Cards join the existing `Store` (`cards`, plus `cardIdempotency`: key → card id). `src/data/cards.ts` holds client-safe rules; `src/data/cardStore.ts` is the server module (validate, issue, list, transition); `src/lib/cardNumber.ts` generates numbers with `node:crypto`. The record keeps `last4` and an opaque `numberRef`, never the number; `POST` returns `{ card, number }` once (201). Beyond the ticket: `Idempotency-Key` replay (200, no number); currency must equal the merchant's and the form derives it; `spent` is honestly 0 at issue; cancel needs an in-page confirm; every transition is appended to `card.audit` (UTC) and shown in the merchant's timezone.

**Rejected:** a separate `globalThis` card store (the existing `Store` already survives reloads); a new `Dialog` component (`Drawer` is Radix Dialog already); browser-side number generation (forbidden).

## Shared contract

- `types.ts`: `CardStatus`, `CardCategory` (`software | advertising | travel | contractors | office`), `CardAuditEntry { from: CardStatus | null; to; at }`, `Card { id, nickname, merchantId, last4, numberRef, limit, spent, currency, category, status, createdAt, audit }`.
- `cards.ts`: `CARD_BIN`, `MAX_CARD_LIMIT = 5_000_000`, `CARD_CURRENCIES`, `CARD_STATUSES`, `CARD_CATEGORIES`, `CARD_CATEGORY_LABELS`, `canTransition`, `maskCardNumber` → `•••• 1234`.
- `cardNumber.ts`: `luhnCheckDigit`, `isLuhnValid`, `generateCardNumber`.
- `cardStore.ts`: `validateIssueInput(body)`, `issueCard(input, key?)` → `{ card, number | null, replayed }`, `listCards()` (newest first, stable on ties), `cardById`, `changeCardStatus(id, to)` → 400 / 404 / 409.
- Routes: `GET/POST /api/cards`, `GET/PATCH /api/cards/[id]`; errors are `{ error }`.

## File map

| File | Change | Why |
| --- | --- | --- |
| `src/data/types.ts`, `src/data/store.ts` | change | Card types; `cards`, `cardIdempotency` on `Store` |
| `src/data/cards.ts`, `src/lib/cardNumber.ts`, `src/data/cardStore.ts` | add | Rules, generator, server operations |
| `src/app/api/cards/route.ts`, `src/app/api/cards/[id]/route.ts` | add | Thin handlers over `cardStore` |
| `src/app/siteConfig.ts`, `AppSidebar.tsx`, `Breadcrumbs.tsx` | change | Cards nav and crumb |
| `src/components/ui/payments/StatusBadge.tsx` | change | Card statuses + `statusLabel`, not a second badge |
| `src/app/cards/page.tsx`, `cards-table.tsx` | add | List (`CardRow` only), empty state, freeze/unfreeze via `updateCardStatus` + `router.refresh()` |
| `src/app/cards/issue-card-drawer.tsx` | add | Drawer form, reveal-once success screen |
| `src/app/cards/[id]/page.tsx`, `card-actions.tsx` | add | Detail, spend bar, audit, confirmed cancel |
| `*.test.ts` beside `cardNumber`, `cards`, `cardStore`, `api/cards/route` | add | Generator, transitions, validation, reveal-once, idempotency |
| `src/data/queries.ts`, `src/data/queries.test.ts` | change, add | Numeric amount sort + regression test |

## Plan

1. **Shared types/rules** — done when `npx tsc --noEmit` passes.
2. **Server, UI, tests in parallel** against the contract — done when `npm test` is green.
3. **Integrate** — done when test/tsc/lint/build pass and a browser run issues, freezes, and cancels a card.
4. **`/ship-ready`**, then the **amount sort fix** — done when `queries.test.ts` fails on line 81 and passes after.

## Verification

| Criterion | Proof |
| --- | --- |
| Issue / list / detail | Playwright run against `next start`: drawer submit → row on `/cards` → detail page |
| 4242 + Luhn | `src/lib/cardNumber.test.ts` (prefix, 16 digits, Luhn, non-constant) |
| Reveal once | `cardStore.test.ts`, `route.test.ts`: number only in POST 201; not in store, list, detail, or replay; not in DOM after close |
| Server validation | `cardStore.test.ts` (every allowlist case incl. -100, string limit, bad category) and `route.test.ts` (HTTP 400 for blank nickname, missing merchant, 0, 250.5, 5,000,001, JPY, merchant-currency mismatch) |
| State machine + audit | `cards.test.ts`, `cardStore.test.ts`, PATCH tests: cancelled → anything is 409 |

## Risks

- `next build` and a dev server share `.next`: stop the server first.
- Tailwind cannot take a runtime width without `style`: the bar maps the percent to literal width classes.

## Out of scope

- Persistence (NWP-203), limit edits (NWP-202), auth, network calls. Real spend: no payment links to a card, so `spent` stays 0.

## Open questions

- Should a reused `Idempotency-Key` with a different body be 422 instead of a replay?
- The audit has no actor: there is no auth, so it records the transition and UTC time only.
