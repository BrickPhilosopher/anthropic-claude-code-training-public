import { randomUUID } from "node:crypto"
import { generateCardNumber } from "@/lib/cardNumber"
import {
  canTransition,
  CARD_CATEGORIES,
  CARD_CURRENCIES,
  CARD_STATUSES,
  MAX_CARD_LIMIT,
} from "./cards"
import { merchantById } from "./merchants"
import { store } from "./store"
import { Card, CardCategory, CardStatus, Currency } from "./types"

/**
 * Server-side card operations. Validation, issue, idempotency and status
 * transitions all live here so route handlers stay thin.
 *
 * The full card number never touches the store: it exists only in the return
 * value of issueCard, and the route sends it once in the creation response.
 */

const MAX_NICKNAME_LENGTH = 60

export interface IssueCardInput {
  nickname: string
  merchantId: string
  /** Integer minor units. */
  limit: number
  currency: Currency
  category: CardCategory
}

type Validation =
  { ok: true; value: IssueCardInput } | { ok: false; error: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Check a request body against the allowlists. Messages are safe to show. */
export function validateIssueInput(body: unknown): Validation {
  if (!isPlainObject(body)) {
    return { ok: false, error: "Request body must be an object." }
  }

  const { nickname, merchantId, limit, currency, category } = body

  if (typeof nickname !== "string" || nickname.trim() === "") {
    return { ok: false, error: "Give the card a nickname." }
  }
  const trimmed = nickname.trim()
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    return {
      ok: false,
      error: `Nickname must be ${MAX_NICKNAME_LENGTH} characters or fewer.`,
    }
  }

  if (typeof merchantId !== "string" || merchantId === "") {
    return { ok: false, error: "Choose a merchant." }
  }
  const merchant = merchantById(merchantId)
  if (!merchant) {
    return { ok: false, error: "Unknown merchant." }
  }

  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit <= 0 ||
    limit > MAX_CARD_LIMIT
  ) {
    return {
      ok: false,
      error: `Limit must be a whole number of minor units between 1 and ${MAX_CARD_LIMIT}.`,
    }
  }

  if (
    typeof currency !== "string" ||
    !CARD_CURRENCIES.includes(currency as Currency)
  ) {
    return {
      ok: false,
      error: `Currency must be one of ${CARD_CURRENCIES.join(", ")}.`,
    }
  }
  if (currency !== merchant.currency) {
    return {
      ok: false,
      error: `${merchant.name} settles in ${merchant.currency}; the card must be ${merchant.currency} too.`,
    }
  }

  if (
    typeof category !== "string" ||
    !CARD_CATEGORIES.includes(category as CardCategory)
  ) {
    return { ok: false, error: "Choose a spend category." }
  }

  return {
    ok: true,
    value: {
      nickname: trimmed,
      merchantId,
      limit,
      currency: currency as Currency,
      category: category as CardCategory,
    },
  }
}

/**
 * Issue a card, or replay the one an earlier request with the same
 * idempotency key issued. A replay never carries the number.
 */
export function issueCard(
  input: IssueCardInput,
  idempotencyKey?: string | null,
): { card: Card; number: string | null; replayed: boolean } {
  if (idempotencyKey) {
    const existing = Object.hasOwn(store.cardIdempotency, idempotencyKey)
      ? cardById(store.cardIdempotency[idempotencyKey])
      : null
    if (existing) return { card: existing, number: null, replayed: true }
  }

  const number = generateCardNumber()
  const createdAt = new Date().toISOString()
  const card: Card = {
    id: `card_${randomUUID()}`,
    nickname: input.nickname,
    merchantId: input.merchantId,
    last4: number.slice(-4),
    numberRef: `pan_${randomUUID()}`,
    limit: input.limit,
    spent: 0,
    currency: input.currency,
    category: input.category,
    status: "active",
    createdAt,
    audit: [{ from: null, to: "active", at: createdAt }],
  }

  store.cards.push(card)
  if (idempotencyKey) store.cardIdempotency[idempotencyKey] = card.id

  return { card, number, replayed: false }
}

/** Every card, newest first. Ties within a millisecond keep reverse issue order (sort is stable). */
export function listCards(): Card[] {
  return [...store.cards]
    .reverse()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function cardById(id: string): Card | null {
  return store.cards.find((c) => c.id === id) ?? null
}

type StatusChange =
  | { ok: true; card: Card }
  | { ok: false; status: 400 | 404 | 409; error: string }

/** Move a card through the state machine and record the change. */
export function changeCardStatus(id: string, to: unknown): StatusChange {
  if (typeof to !== "string" || !CARD_STATUSES.includes(to as CardStatus)) {
    return {
      ok: false,
      status: 400,
      error: `Status must be one of ${CARD_STATUSES.join(", ")}.`,
    }
  }
  const next = to as CardStatus

  const card = cardById(id)
  if (!card) return { ok: false, status: 404, error: "Card not found." }

  if (!canTransition(card.status, next)) {
    const error =
      card.status === "cancelled"
        ? "Cancelled cards cannot be reactivated."
        : card.status === next
          ? `Card is already ${next}.`
          : `Card cannot move from ${card.status} to ${next}.`
    return { ok: false, status: 409, error }
  }

  const from = card.status
  card.status = next
  card.audit.push({ from, to: next, at: new Date().toISOString() })
  return { ok: true, card }
}
