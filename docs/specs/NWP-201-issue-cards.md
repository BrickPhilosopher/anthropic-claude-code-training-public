# SPEC · NWP-201 — Issue virtual cards from the console

> Written before any code. Generated with `/spec`, then edited by a human.
> Load it as context when you build: `@docs/specs/NWP-201-issue-cards.md`

**Ticket:** [NWP-201](../tickets/NWP-201.md)
**Author:** John Hancock (with Claude Code)
**Status:** building

## Problem

Ops issues single-merchant virtual cards by messaging the platform team, who create them by hand: hours of delay, 12–20 times a week, and last month two cards went out with the wrong spend limit because the request lived in a Slack thread. Ops needs to issue a card, see the cards they issued, and open one to check it, from the console.

## Current state

All paths are under `build-battle/merchant-console/`.

- `src/data/store.ts:16-38` — the in-memory `Store` (merchants, payments, refunds, disputes, payouts), held on `globalThis.__northwindStore` so dev-server reloads keep writes. No cards collection exists.
- `src/data/types.ts:1` — `Currency = "USD" | "EUR" | "GBP"`; `Merchant.currency` and `Merchant.timezone` at `:14-22`. No card types.
- `src/data/merchants.ts:7-88` — ten merchants, each with **one** currency (USD, GBP for `mch_04`/`mch_09`, EUR for `mch_05`/`mch_06`) and an IANA timezone; `merchantById` at `:90`. Nothing in the console checks a card's currency against its merchant's.
- `src/lib/money.ts:15` `formatMoney(minorUnits, currency)` is the one display formatter; `:46` `parseAmountToMinorUnits(input)` is the one boundary parser (returns `null` on bad input, never parses floats).
- `src/lib/dates.ts:22` `formatInZone(iso, timeZone)` for merchant-local timestamps; `:31` `formatDate(iso)` for UTC table dates.
- `src/app/api/payments/route.ts:4-7` — the only route-handler pattern: parse/allowlist params, return `NextResponse.json`. There is no shared error shape yet.
- `src/app/payments/page.tsx` and `src/app/payments/[id]/page.tsx` — server components reading the store directly; tables use `src/components/Table.tsx`, badges use `src/components/ui/payments/StatusBadge.tsx` (label/dot/variant maps keyed by status).
- `src/app/siteConfig.ts:5-10` `baseLinks`, `src/components/ui/navigation/AppSidebar.tsx:26-51` `navigation`, `src/components/ui/navigation/Breadcrumbs.tsx:7-12` `LABELS` — none know about `/cards`.
- `src/components/Drawer.tsx:185-195` exports `Drawer`, `DrawerContent`, `DrawerHeader`, `DrawerTitle`, `DrawerDescription`, `DrawerBody`, `DrawerFooter`, `DrawerClose` on Radix Dialog (focus trap, Escape, focus return). `Button` (`isLoading`, `loadingText`), `Input`, `Select*`, `Badge` exist.
- **Contradiction:** `.claude/rules/components.md` says `src/components/` has a `Dialog`. It does not. The issue form uses the existing `Drawer` rather than adding a second Radix wrapper.
- **Defect found while reading:** `src/data/queries.ts:81` sorts payments by `String(a.amount).localeCompare(...)`, so `994` ranks above `47980`. Ascending/descending amount sort is wrong in the payments table and the export.
- `vitest.config.ts` — Node environment, `src/**/*.test.ts` only; no DOM tests.

## Domain rules

| Rule | Source | What breaks if ignored |
| --- | --- | --- |
| "**Money is integer minor units.** `$250.00` is `25000`. No floats, no strings with currency symbols. Format once, at the edge, next to its currency code." | `merchant-console/CLAUDE.md` | Limits drift; the wrong-limit incident repeats |
| "Generated numbers use the `4242` test BIN and a valid Luhn check digit. Nothing here may resemble a real PAN." | `merchant-console/CLAUDE.md`, ticket rule 4 | A real-looking PAN lands in a training repo |
| "The full number is returned exactly once, in the creation response. After that, last four only." / "not on the card record, not in a list or detail payload, not left in client state after the success screen closes." | `CLAUDE.md`, `.claude/rules/cards.md` | PAN exposure on every list/detail read |
| "Status is a state machine: `active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal. Guard the transition on the server" | `CLAUDE.md`, `.claude/rules/cards.md` | A cancelled card comes back to life |
| "Reject a missing merchant, a zero or negative limit, a limit above 5,000,000 minor units, and any currency outside `USD`, `EUR`, `GBP`. The client is not trusted." | ticket, `.claude/rules/api-routes.md` | Bad cards created via direct POST |
| "Storage and bucketing are UTC. Display converts to the merchant's timezone." | `CLAUDE.md`, `ORG-STANDARDS.md` #4–5 | Audit timestamps disagree with the merchant's day |
| "Tailwind only. No inline `style` attributes" / "the dialog has an accessible name, focus moves into it and returns on close, Escape closes it." | `.claude/rules/components.md` | Spend bar and drawer fail conventions/a11y |
| "Never edit seed data" / "Do not add a database, an ORM, or migrations." | repo `CLAUDE.md`, ticket | Quality failure |

## Approach

Cards live in the existing in-memory store (`store.cards`, plus `store.cardIdempotency` mapping key → card id). A pure, client-safe module (`src/data/cards.ts`) holds the constants and rules (statuses, categories, limit cap, `canTransition`, `maskCardNumber`); a server-only module (`src/data/cardStore.ts`) validates input, issues, lists, and transitions cards; `src/lib/cardNumber.ts` generates `4242` numbers with `node:crypto` and a Luhn check digit. The record stores `last4` and an opaque `numberRef`, never the number. `POST /api/cards` returns `{ card, number }` once with 201; list/detail/replay return only the record. Validation runs in the route handler before the store. Beyond the ticket: an `Idempotency-Key` header makes retries return the existing card; currency must equal the merchant's (`merchants.ts`) and the form derives it; `spent` is 0 at issue and the bar shows that truthfully; cancel requires an in-UI confirm; every status change is appended to `card.audit` (UTC) and shown in the merchant's timezone.

**Considered and rejected:** a separate `globalThis.__northwindCards` store (two stores to reason about; the existing `Store` already solves reload survival), and a new `Dialog` component (one already exists in all but name: `Drawer` on Radix Dialog). Client-generated numbers were rejected outright (rules forbid).

## Shared contract (subagents build against this exactly)

- `src/data/types.ts` adds: `CardStatus = "active" | "frozen" | "cancelled"`; `CardCategory = "software" | "advertising" | "travel" | "contractors" | "office"`; `CardAuditEntry { from: CardStatus | null; to: CardStatus; at: string /* UTC ISO */ }`; `Card { id; nickname; merchantId; last4; numberRef; limit /* minor units */; spent /* minor units, 0 at issue */; currency: Currency; category: CardCategory; status: CardStatus; createdAt; audit: CardAuditEntry[] }`.
- `src/data/cards.ts` (pure): `CARD_BIN = "4242"`, `MAX_CARD_LIMIT = 5_000_000`, `CARD_CURRENCIES`, `CARD_STATUSES`, `CARD_CATEGORIES`, `CARD_CATEGORY_LABELS`, `canTransition(from, to)`, `maskCardNumber(last4)` → `"•••• 1234"`.
- `src/lib/cardNumber.ts` (server): `luhnCheckDigit(partial)`, `isLuhnValid(number)`, `generateCardNumber()` → 16 digits.
- `src/data/cardStore.ts` (server): `validateIssueInput(body: unknown)` → `{ ok: true, value: IssueCardInput } | { ok: false, error }`; `issueCard(input, idempotencyKey?)` → `{ card, number: string | null, replayed }`; `listCards()` newest first; `cardById(id)`; `changeCardStatus(id, to: unknown)` → `{ ok: true, card } | { ok: false, status: 400 | 404 | 409, error }`.
- Routes: `GET/POST /api/cards`, `GET/PATCH /api/cards/[id]`; errors are `{ error: string }` with 400/404/409.

## File map

| File | Add or change | Why |
| --- | --- | --- |
| `src/data/types.ts` | change | Card types above |
| `src/data/store.ts` | change | `cards: Card[]`, `cardIdempotency: Record<string, string>` on the existing `Store` |
| `src/data/cards.ts` | add | Pure rules: constants, `canTransition`, `maskCardNumber` |
| `src/lib/cardNumber.ts` | add | `crypto` 4242 + Luhn generator |
| `src/data/cardStore.ts` | add | Validation (allowlists, integer limit 1..5,000,000, currency = merchant currency), issue, idempotency, transitions + audit |
| `src/app/api/cards/route.ts` | add | `GET` list, `POST` issue (201 with number once; 200 replay without) |
| `src/app/api/cards/[id]/route.ts` | add | `GET` detail, `PATCH` status (400/404/409) |
| `src/app/siteConfig.ts`, `src/components/ui/navigation/AppSidebar.tsx`, `src/components/ui/navigation/Breadcrumbs.tsx` | change | Cards nav entry and crumb label |
| `src/components/ui/payments/StatusBadge.tsx` | change | Add `active`/`frozen`/`cancelled` to the existing maps rather than a second badge |
| `src/app/cards/page.tsx` | add | List (force-dynamic), empty state |
| `src/app/cards/cards-table.tsx` | add | Client rows with freeze/unfreeze via PATCH + `router.refresh()`, inline error |
| `src/app/cards/issue-card-drawer.tsx` | add | Drawer form, `parseAmountToMinorUnits`, merchant-derived currency, category, idempotency key per open, reveal-once success screen |
| `src/app/cards/[id]/page.tsx` | add | Detail (force-dynamic): record, Tailwind spend bar (amber when `spent * 100 > limit * 80`), category, audit in merchant timezone |
| `src/app/cards/[id]/card-actions.tsx` | add | Freeze/unfreeze, cancel with confirm step, terminal state |
| `src/lib/cardNumber.test.ts`, `src/data/cards.test.ts`, `src/data/cardStore.test.ts`, `src/app/api/cards/route.test.ts` | add | Generator, transitions, validation, reveal-once, idempotency |
| `src/data/queries.ts` | change | Numeric amount sort (line 81) |
| `src/data/queries.test.ts` | add | Regression test that fails on the text sort |

## Plan

1. **Shared types and rules** (`types.ts`, `store.ts`, `cards.ts`) — done when: `npx tsc --noEmit` passes.
2. **Server, UI, tests in parallel** against the contract — done when: each piece compiles and `npm test` is green.
3. **Integrate** — done when: `npm test`, `tsc`, `lint`, `build` pass and a curl/browser run issues, lists, freezes, cancels a card.
4. **`/ship-ready`** — done when: no findings, or each fixed.
5. **Amount sort fix** — done when: `queries.test.ts` fails on the old line 81 and passes on the fix.

## Verification

| Acceptance criterion | How it is proven |
| --- | --- |
| Issue a card | `POST /api/cards` via curl returns 201; new row on `/cards` after drawer submit |
| Card list | `/cards` renders nickname, merchant, `•••• 1234`, `formatMoney` limit, status badge, `formatDate` created |
| Card detail | `/cards/[id]` shows record, spend bar, category, audit trail |
| 4242 + Luhn | `cardNumber.test.ts`: prefix, length 16, `isLuhnValid`, non-constant over many calls |
| Reveal once | `cardStore.test.ts`/`route.test.ts`: POST has `number`; stored record, GET list/detail, and replay do not |
| Server validation | `route.test.ts`: blank nickname, missing/unknown merchant, 0, -1, 250.5, 5,000,001, `JPY`, currency ≠ merchant → 400 |
| State machine | `cards.test.ts` + PATCH tests: cancelled → anything is 409; audit grows per change |

## Risks

- Dev server and `next build` share `.next`; stop the dev server before building.
- A PAN left in React state after close — the drawer clears it on close and unmount.
- Tailwind cannot take arbitrary runtime widths without inline styles; the bar maps the percentage to a fixed set of literal width classes.

## Out of scope

- Persistence (NWP-203), editing a limit (NWP-202), auth/roles, real network calls.
- Real spend: no card-linked payments exist in the store, so `spent` stays 0 rather than being invented.

## Open questions

- Should an `Idempotency-Key` reused with a different body be rejected (422) rather than replayed? Replay is implemented; a body-mismatch check is a follow-up.
- Who performed a transition: there is no auth, so the audit records the transition and the UTC time only.
