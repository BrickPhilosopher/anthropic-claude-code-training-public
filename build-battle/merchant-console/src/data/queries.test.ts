import { describe, expect, it } from "vitest"
import { sortPayments } from "./queries"
import { Payment } from "./types"

/**
 * Amounts are integer minor units, so they sort as numbers. A string compare
 * puts 10000 before 2000, and the export inherits whatever order this returns.
 */

const base: Payment = {
  id: "pay_0001",
  merchantId: "mch_01",
  amount: 0,
  currency: "USD",
  status: "captured",
  method: "card",
  cardBrand: "visa",
  last4: "4242",
  createdAt: "2026-03-14T10:15:00.000Z",
  description: "Order 1180",
}

const payments: Payment[] = [
  { ...base, id: "pay_a", amount: 2000 },
  { ...base, id: "pay_b", amount: 10000 },
  { ...base, id: "pay_c", amount: 999 },
  { ...base, id: "pay_d", amount: 25000 },
]

describe("sortPayments", () => {
  it("orders amounts numerically, ascending", () => {
    expect(
      sortPayments(payments, "amount", "asc").map((p) => p.amount),
    ).toEqual([999, 2000, 10000, 25000])
  })

  it("orders amounts numerically, descending", () => {
    expect(
      sortPayments(payments, "amount", "desc").map((p) => p.amount),
    ).toEqual([25000, 10000, 2000, 999])
  })

  it("does not reorder the input array", () => {
    sortPayments(payments, "amount", "asc")
    expect(payments.map((p) => p.id)).toEqual([
      "pay_a",
      "pay_b",
      "pay_c",
      "pay_d",
    ])
  })
})
