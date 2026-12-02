import { describe, expect, it } from "vitest"
import { Payment } from "@/data/types"
import {
  DEFAULT_EXPORT_COLUMNS,
  EXPORT_COLUMNS,
  exportFilename,
  exportScopeLabel,
  parseExportColumns,
  parseExportScope,
  toCsv,
} from "./csv"

/**
 * The export is the file ops hands to a merchant, so a broken cell is a
 * support ticket rather than a stack trace. These tests pin the escaping and
 * the column contract; NWP-101 changes which columns ship, not how a cell is
 * written, and these should still pass afterwards.
 */

const payment: Payment = {
  id: "pay_0001",
  merchantId: "mch_01",
  amount: 25000,
  currency: "USD",
  status: "captured",
  method: "card",
  cardBrand: "visa",
  last4: "4242",
  createdAt: "2026-03-14T10:15:00.000Z",
  description: "Order 1180",
}

describe("toCsv", () => {
  it("writes a header row followed by one row per payment", () => {
    const lines = toCsv([payment]).split("\n")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe(EXPORT_COLUMNS.join(","))
  })

  it("writes only the requested columns, in the order given", () => {
    expect(toCsv([payment], ["id", "amount"])).toBe(
      ["id,amount", "pay_0001,$250.00"].join("\n"),
    )
  })

  it("quotes cells containing a comma, so amounts do not split", () => {
    const large = { ...payment, amount: 123456789 }
    expect(toCsv([large], ["amount"])).toBe(['amount', '"$1,234,567.89"'].join("\n"))
  })

  it("doubles embedded quotes rather than dropping them", () => {
    const quoted = { ...payment, description: 'Order "rush"' }
    expect(toCsv([quoted], ["description"])).toBe(
      ["description", '"Order ""rush"""'].join("\n"),
    )
  })

  it("keeps a newline inside a description in one quoted cell", () => {
    const multiline = { ...payment, description: "Order 1180\nsecond line" }
    const body = toCsv([multiline], ["description"]).split("\n").slice(1).join("\n")
    expect(body).toBe('"Order 1180\nsecond line"')
  })

  it("resolves the merchant name, and falls back to the id when unknown", () => {
    expect(toCsv([payment], ["merchant"])).toContain("Lumen Coffee Roasters")
    const orphan = { ...payment, merchantId: "mch_missing" }
    expect(toCsv([orphan], ["merchant"])).toContain("mch_missing")
  })

  it("writes an empty cell for a payment with no card", () => {
    const bank: Payment = {
      ...payment,
      method: "bank_transfer",
      cardBrand: null,
      last4: null,
    }
    expect(toCsv([bank], ["card_brand", "last4"])).toBe(
      ["card_brand,last4", ","].join("\n"),
    )
  })

  it("emits a header even with no rows", () => {
    expect(toCsv([], ["id"])).toBe("id")
  })
})

describe("exportFilename", () => {
  it("stamps the UTC date, so two exports on the same day collide by design", () => {
    expect(exportFilename(new Date("2026-03-14T23:00:00.000Z"))).toBe(
      "payments-2026-03-14.csv",
    )
  })

  it("puts the scope label before the date", () => {
    expect(
      exportFilename(new Date("2026-08-13T09:00:00.000Z"), "disputed"),
    ).toBe("payments-disputed-2026-08-13.csv")
  })

  it("uses the UTC day for a late-evening export", () => {
    expect(exportFilename(new Date("2026-08-13T23:30:00.000Z"), "all")).toBe(
      "payments-all-2026-08-13.csv",
    )
  })
})

describe("parseExportColumns", () => {
  it("defaults to every column except the card last four", () => {
    const result = parseExportColumns(null)
    expect(result).toEqual({ ok: true, columns: [...DEFAULT_EXPORT_COLUMNS] })
    expect(DEFAULT_EXPORT_COLUMNS).not.toContain("last4")
    expect(DEFAULT_EXPORT_COLUMNS).toHaveLength(EXPORT_COLUMNS.length - 1)
  })

  it("returns a valid list in canonical order, trimmed and deduplicated", () => {
    expect(parseExportColumns("status, id,last4,id")).toEqual({
      ok: true,
      columns: ["id", "status", "last4"],
    })
  })

  it("rejects an unknown column without echoing it back", () => {
    const result = parseExportColumns("id,<script>")
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).not.toContain("<script>")
  })

  it("rejects an empty column list", () => {
    expect(parseExportColumns("").ok).toBe(false)
    expect(parseExportColumns(",").ok).toBe(false)
    expect(parseExportColumns(" , ").ok).toBe(false)
  })

  it("adds currency whenever amount is selected", () => {
    expect(parseExportColumns("amount,id")).toEqual({
      ok: true,
      columns: ["id", "amount", "currency"],
    })
  })
})

describe("parseExportScope", () => {
  it("defaults to the current filter", () => {
    expect(parseExportScope(null)).toEqual({ ok: true, scope: "current" })
  })

  it("accepts each allowlisted scope", () => {
    expect(parseExportScope("current")).toEqual({ ok: true, scope: "current" })
    expect(parseExportScope("all")).toEqual({ ok: true, scope: "all" })
  })

  it("rejects anything else", () => {
    expect(parseExportScope("everything").ok).toBe(false)
    expect(parseExportScope("").ok).toBe(false)
  })
})

describe("exportScopeLabel", () => {
  it("is all for the all scope, whatever the filters", () => {
    expect(exportScopeLabel("all", { status: "disputed" })).toBe("all")
  })

  it("names the status for a status-only filter", () => {
    expect(exportScopeLabel("current", { status: "disputed" })).toBe("disputed")
  })

  it("adds filtered when other filters narrow the rows", () => {
    expect(
      exportScopeLabel("current", { status: "disputed", merchantId: "mch_01" }),
    ).toBe("disputed-filtered")
  })

  it("is filtered for a merchant filter alone, and never carries free text", () => {
    expect(exportScopeLabel("current", { merchantId: "mch_01" })).toBe(
      "filtered",
    )
    expect(exportScopeLabel("current", { search: "../etc" })).toBe("filtered")
  })

  it("is all for the current scope with no filters", () => {
    expect(exportScopeLabel("current", { status: "all" })).toBe("all")
    expect(exportScopeLabel("current", {})).toBe("all")
  })
})
