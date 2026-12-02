import { NextRequest } from "next/server"
import { describe, expect, it } from "vitest"
import { isLuhnValid } from "@/lib/cardNumber"
import { GET as getDetail, PATCH } from "./[id]/route"
import { GET as getList, POST } from "./route"

/**
 * Route-level checks: the number is in the creation response and nowhere
 * else, retries with the same Idempotency-Key replay without it, the server
 * rejects bad input itself, and PATCH guards the state machine.
 */

const valid = {
  nickname: "Route card",
  merchantId: "mch_01",
  limit: 25000,
  currency: "USD",
  category: "software",
}

function post(body: unknown, key?: string, raw = false) {
  const headers: Record<string, string> = { "content-type": "application/json" }
  if (key) headers["Idempotency-Key"] = key
  return POST(
    new NextRequest("http://localhost/api/cards", {
      method: "POST",
      headers,
      body: raw ? String(body) : JSON.stringify(body),
    }),
  )
}

function ctx(id: string) {
  return { params: Promise.resolve({ id }) }
}

function detail(id: string) {
  return getDetail(new NextRequest(`http://localhost/api/cards/${id}`), ctx(id))
}

function patch(id: string, body: unknown) {
  return PATCH(
    new NextRequest(`http://localhost/api/cards/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    ctx(id),
  )
}

async function issue(nickname: string, key?: string) {
  const res = await post({ ...valid, nickname }, key)
  expect(res.status).toBe(201)
  return (await res.json()) as {
    card: { id: string; last4: string; status: string }
    number: string
  }
}

describe("POST /api/cards", () => {
  it("issues a card and returns the full number once", async () => {
    const res = await post({ ...valid, nickname: "Route issue" }, "route-k1")
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.number).toMatch(/^4242\d{12}$/)
    expect(isLuhnValid(body.number)).toBe(true)
    expect(body.card.last4).toBe(body.number.slice(-4))
    expect(body.card.status).toBe("active")
    expect(JSON.stringify(body.card)).not.toContain(body.number)
  })

  it("replays a retry with the same Idempotency-Key without the number", async () => {
    const first = await issue("Route retry", "route-retry-1")
    const listBefore = await (await getList()).json()

    const res = await post(
      { ...valid, nickname: "Route retry" },
      "route-retry-1",
    )
    expect(res.status).toBe(200)
    const text = await res.text()
    const body = JSON.parse(text)
    expect(body.replayed).toBe(true)
    expect(body.card.id).toBe(first.card.id)
    expect(body).not.toHaveProperty("number")
    expect(text).not.toContain(first.number)

    const listAfter = await (await getList()).json()
    expect(listAfter.cards).toHaveLength(listBefore.cards.length)
  })

  const { merchantId: _omit, ...noMerchant } = valid
  const invalid: [string, unknown][] = [
    ["a blank nickname", { ...valid, nickname: "  " }],
    ["a missing merchant", noMerchant],
    ["an unknown merchant", { ...valid, merchantId: "mch_99" }],
    ["a zero limit", { ...valid, limit: 0 }],
    ["a negative limit", { ...valid, limit: -100 }],
    ["a fractional limit", { ...valid, limit: 250.5 }],
    ["a limit above 5,000,000", { ...valid, limit: 5_000_001 }],
    ["an unsupported currency", { ...valid, currency: "JPY" }],
    [
      "a currency that is not the merchant's",
      { ...valid, merchantId: "mch_05", currency: "GBP" },
    ],
  ]

  for (const [name, body] of invalid) {
    it(`returns 400 for ${name}`, async () => {
      const before = (await (await getList()).json()).cards.length
      const res = await post(body)
      expect(res.status).toBe(400)
      const json = await res.json()
      expect(json.error).toEqual(expect.any(String))
      expect(json).not.toHaveProperty("number")
      expect((await (await getList()).json()).cards).toHaveLength(before)
    })
  }

  it("returns 400 for a body that is not JSON", async () => {
    const res = await post("{not json", undefined, true)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toEqual(expect.any(String))
  })
})

describe("GET /api/cards", () => {
  it("lists the card without its number", async () => {
    const { card, number } = await issue("Route list")
    const res = await getList()
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).toContain(card.id)
    expect(text).not.toContain(number)
    const cards: { id: string; last4: string }[] = JSON.parse(text).cards
    expect(cards.find((c) => c.id === card.id)?.last4).toBe(number.slice(-4))
  })
})

describe("GET /api/cards/[id]", () => {
  it("returns the card without its number", async () => {
    const { card, number } = await issue("Route detail")
    const res = await detail(card.id)
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(JSON.parse(text).card.id).toBe(card.id)
    expect(JSON.parse(text).card.last4).toBe(number.slice(-4))
    expect(text).not.toContain(number)
  })

  it("returns 404 for an unknown card", async () => {
    const res = await detail("card_does_not_exist")
    expect(res.status).toBe(404)
    expect((await res.json()).error).toEqual(expect.any(String))
  })
})

describe("PATCH /api/cards/[id]", () => {
  it("freezes an active card", async () => {
    const { card } = await issue("Route freeze")
    const res = await patch(card.id, { status: "frozen" })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.card.status).toBe("frozen")
    expect(body.card.audit).toHaveLength(2)
    expect((await (await detail(card.id)).json()).card.status).toBe("frozen")
  })

  it("returns 400 for a status outside the allowlist", async () => {
    const { card } = await issue("Route bogus")
    const res = await patch(card.id, { status: "bogus" })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toEqual(expect.any(String))
    expect((await (await detail(card.id)).json()).card.status).toBe("active")
  })

  it("returns 404 for an unknown card", async () => {
    const res = await patch("card_does_not_exist", { status: "frozen" })
    expect(res.status).toBe(404)
  })

  it("returns 409 when reactivating a cancelled card", async () => {
    const { card } = await issue("Route cancel")
    expect((await patch(card.id, { status: "cancelled" })).status).toBe(200)

    const res = await patch(card.id, { status: "active" })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toEqual(expect.any(String))

    const after = (await (await detail(card.id)).json()).card
    expect(after.status).toBe("cancelled")
    expect(after.audit).toHaveLength(2)
  })
})
