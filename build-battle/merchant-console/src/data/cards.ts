import { CardCategory, CardStatus, Currency } from "./types"

/**
 * Card rules shared by the server and the browser. Nothing here touches the
 * store or generates a number, so client components can import it.
 */

/** Test BIN. Every generated number starts with it. */
export const CARD_BIN = "4242"

/** Highest spend limit, in minor units. */
export const MAX_CARD_LIMIT = 5_000_000

export const CARD_CURRENCIES: readonly Currency[] = ["USD", "EUR", "GBP"]

export const CARD_STATUSES: readonly CardStatus[] = [
  "active",
  "frozen",
  "cancelled",
]

export const CARD_CATEGORIES: readonly CardCategory[] = [
  "software",
  "advertising",
  "travel",
  "contractors",
  "office",
]

export const CARD_CATEGORY_LABELS: Record<CardCategory, string> = {
  software: "Software & subscriptions",
  advertising: "Advertising",
  travel: "Travel",
  contractors: "Contractor tools",
  office: "Office supplies",
}

const TRANSITIONS: Record<CardStatus, readonly CardStatus[]> = {
  active: ["frozen", "cancelled"],
  frozen: ["active", "cancelled"],
  cancelled: [],
}

/** active ⇄ frozen, either to cancelled, and cancelled is terminal. */
export function canTransition(from: CardStatus, to: CardStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

/** The only way a card number is shown after creation. */
export function maskCardNumber(last4: string): string {
  return `•••• ${last4}`
}
