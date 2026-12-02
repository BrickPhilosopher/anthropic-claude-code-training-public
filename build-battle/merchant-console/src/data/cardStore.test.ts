import { afterEach, describe, expect, it, vi } from "vitest"
import { isLuhnValid } from "@/lib/cardNumber"
import {
  cardById,
  changeCardStatus,
  issueCard,
  IssueCardInput,
  listCards,
  validateIssueInput,
} from "./cardStore"
import { store } from "./store"

/**
 * Server-side card rules: validation, reveal-once, the state machine and its
 * audit trail, and idempotent issue. The store is shared module state, so
 * every test uses its own nickname and idempotency key.
 */

const valid = {
  nickname: "Ads budget",
  merchantId: "mch_01",
  limit: 25000,
  currency: "USD",
  category: "advertising",
}

function input(nickname: string): IssueCardInput {
  const result = validateIssueInput({ ...valid, nickname })
  if (!result.ok) throw new Error(result.error)
  return result.value
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

afterEach(() => {
  vi.useRealTimers()
})

describe("validateIssueInput", () => {
  it("accepts a valid body", () => {
    const result = validateIssueInput(valid)
    expect(result).toEqual({ ok: true, value: valid })
  })

  it("accepts the limit bounds 1 and 5,000,000", () => {
    expect(validateIssueInput({ ...valid, limit: 1 }).ok).toBe(true)
    expect(validateIssueInput({ ...valid, limit: 5_000_000 }).ok).toBe(true)
  })

  it("accepts a GBP card for a GBP merchant and EUR for an EUR merchant", () => {
    expect(
      validateIssueInput({ ...valid, merchantId: "mch_04", currency: "GBP" })
        .ok,
    ).toBe(true)
    expect(
      validateIssueInput({ ...valid, merchantId: "mch_05", currency: "EUR" })
        .ok,
    ).toBe(true)
  })

  it("trims the nickname", () => {
    const result = validateIssueInput({ ...valid, nickname: "  Travel  " })
    expect(result.ok && result.value.nickname).toBe("Travel")
  })

  const { merchantId: _omit, ...noMerchant } = valid
  const rejected: [string, unknown][] = [
    ["a non-object body", "nope"],
    ["a null body", null],
    ["an array body", [valid]],
    ["a blank nickname", { ...valid, nickname: "" }],
    ["a whitespace nickname", { ...valid, nickname: "   " }],
    ["a missing merchant", noMerchant],
    ["an unknown merchant", { ...valid, merchantId: "mch_99" }],
    ["a zero limit", { ...valid, limit: 0 }],
    ["a negative limit", { ...valid, limit: -100 }],
    ["a fractional limit", { ...valid, limit: 250.5 }],
    ["a string limit", { ...valid, limit: "25000" }],
    ["a limit above 5,000,000", { ...valid, limit: 5_000_001 }],
    ["a currency outside the allowlist", { ...valid, currency: "JPY" }],
    [
      "a currency that is not the merchant's",
      { ...valid, merchantId: "mch_05", currency: "GBP" },
    ],
    ["a category outside the allowlist", { ...valid, category: "gambling" }],
  ]

  for (const [name, body] of rejected) {
    it(`rejects ${name}`, () => {
      const result = validateIssueInput(body)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toEqual(expect.any(String))
    })
  }
})

describe("issueCard", () => {
  it("returns the full number once and stores only the last four", () => {
    const { card, number, replayed } = issueCard(input("Reveal once"))

    expect(replayed).toBe(false)
    expect(number).toMatch(/^4242\d{12}$/)
    expect(isLuhnValid(number!)).toBe(true)
    expect(card.last4).toBe(number!.slice(-4))
    expect(card.status).toBe("active")
    expect(card.spent).toBe(0)
    expect(card.audit).toHaveLength(1)
    expect(card.audit[0]).toMatchObject({ from: null, to: "active" })
    expect(card.audit[0].at).toMatch(ISO_UTC)

    const stored = cardById(card.id)
    expect(stored).not.toBeNull()
    expect(stored).not.toHaveProperty("number")
    expect(stored).not.toHaveProperty("pan")
    expect(Object.values(stored!)).not.toContain(number)
    expect(JSON.stringify(stored)).not.toContain(number!)
    expect(JSON.stringify(store.cards)).not.toContain(number!)
  })

  it("lists cards newest first", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-01T10:00:00.000Z"))
    const older = issueCard(input("List older")).card
    vi.setSystemTime(new Date("2026-06-01T10:00:01.000Z"))
    const newer = issueCard(input("List newer")).card
    vi.useRealTimers()

    const ids = listCards().map((c) => c.id)
    expect(ids).toContain(older.id)
    expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id))

    const times = listCards().map((c) => c.createdAt)
    expect(times).toEqual([...times].sort().reverse())
  })

  it("returns null for an unknown id", () => {
    expect(cardById("card_does_not_exist")).toBeNull()
  })
})

describe("changeCardStatus", () => {
  it("walks active → frozen → active → cancelled and records each step", () => {
    const { card } = issueCard(input("Audit trail"))
    const steps = [
      ["active", "frozen"],
      ["frozen", "active"],
      ["active", "cancelled"],
    ] as const

    steps.forEach(([from, to], i) => {
      const result = changeCardStatus(card.id, to)
      expect(result.ok).toBe(true)
      const current = cardById(card.id)!
      expect(current.status).toBe(to)
      expect(current.audit).toHaveLength(i + 2)
      const entry = current.audit[i + 1]
      expect(entry.from).toBe(from)
      expect(entry.to).toBe(to)
      expect(entry.at).toMatch(ISO_UTC)
    })
  })

  it("keeps cancelled terminal and leaves the audit untouched", () => {
    const { card } = issueCard(input("Terminal"))
    expect(changeCardStatus(card.id, "cancelled").ok).toBe(true)
    const before = cardById(card.id)!.audit.length

    for (const to of ["active", "frozen", "cancelled"]) {
      const result = changeCardStatus(card.id, to)
      expect(result).toMatchObject({ ok: false, status: 409 })
    }
    expect(cardById(card.id)!.status).toBe("cancelled")
    expect(cardById(card.id)!.audit).toHaveLength(before)
  })

  it("rejects a same-state move with 409", () => {
    const { card } = issueCard(input("Same state"))
    expect(changeCardStatus(card.id, "active")).toMatchObject({
      ok: false,
      status: 409,
    })
    expect(cardById(card.id)!.audit).toHaveLength(1)
  })

  it("rejects a status outside the allowlist with 400", () => {
    const { card } = issueCard(input("Bad status"))
    for (const to of ["deleted", "", null, 1, undefined]) {
      expect(changeCardStatus(card.id, to)).toMatchObject({
        ok: false,
        status: 400,
      })
    }
    expect(cardById(card.id)!.status).toBe("active")
  })

  it("returns 404 for an unknown card", () => {
    expect(changeCardStatus("card_does_not_exist", "frozen")).toMatchObject({
      ok: false,
      status: 404,
    })
  })
})

describe("idempotent issue", () => {
  it("replays the first card for a repeated key without the number", () => {
    const key = "store-idem-1"
    const first = issueCard(input("Idempotent"), key)
    const count = store.cards.length
    const second = issueCard(input("Idempotent"), key)

    expect(first.replayed).toBe(false)
    expect(first.number).toMatch(/^4242\d{12}$/)
    expect(second.replayed).toBe(true)
    expect(second.number).toBeNull()
    expect(second.card.id).toBe(first.card.id)
    expect(store.cards.length).toBe(count)
    expect(store.cards.filter((c) => c.id === first.card.id)).toHaveLength(1)
    expect(store.cardIdempotency[key]).toBe(first.card.id)

    expect(JSON.stringify(store.cards)).not.toContain(first.number!)
    expect(JSON.stringify(store.cardIdempotency)).not.toContain(first.number!)
  })

  it("issues separate cards for different keys", () => {
    const a = issueCard(input("Key A"), "store-idem-a")
    const b = issueCard(input("Key B"), "store-idem-b")
    expect(a.card.id).not.toBe(b.card.id)
    expect(b.replayed).toBe(false)
    expect(b.number).not.toBeNull()
  })
})
