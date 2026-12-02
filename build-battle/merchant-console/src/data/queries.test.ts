import { describe, expect, it } from "vitest"
import { sortPayments } from "./queries"
import { Payment } from "./types"

const payment = (id: string, amount: number): Payment => ({
  id,
  merchantId: "mch_01",
  amount,
  currency: "USD",
  status: "captured",
  method: "card",
  cardBrand: "visa",
  last4: "4242",
  createdAt: "2026-01-01T00:00:00.000Z",
  description: "Test payment",
})

describe("sortPayments by amount", () => {
  const rows = [payment("a", 994), payment("b", 47980), payment("c", 5000)]

  it("orders amounts numerically ascending, not as text", () => {
    const sorted = sortPayments(rows, "amount", "asc").map((p) => p.amount)
    expect(sorted).toEqual([994, 5000, 47980])
  })

  it("orders amounts numerically descending", () => {
    const sorted = sortPayments(rows, "amount", "desc").map((p) => p.amount)
    expect(sorted).toEqual([47980, 5000, 994])
  })
})
