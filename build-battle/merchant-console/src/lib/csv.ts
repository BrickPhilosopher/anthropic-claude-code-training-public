import { merchantById } from "@/data/merchants"
import { Payment, PaymentFilters } from "@/data/types"
import { utcDayKey } from "./dates"
import { formatMoney } from "./money"

/**
 * CSV export for the payments table.
 *
 * Ops chooses the columns and the scope (NWP-101). `EXPORT_COLUMNS` is the
 * allowlist: anything the client sends is checked against it on the server
 * before it reaches the serializer or the filename. The card last four is
 * never in the default set, because most files go to a merchant.
 */

export const EXPORT_COLUMNS = [
  "id",
  "created_at",
  "merchant",
  "description",
  "status",
  "method",
  "card_brand",
  "last4",
  "amount",
  "currency",
] as const

export type ExportColumn = (typeof EXPORT_COLUMNS)[number]

export const EXPORT_COLUMN_LABELS: Record<ExportColumn, string> = {
  id: "Payment ID",
  created_at: "Created (UTC)",
  merchant: "Merchant",
  description: "Description",
  status: "Status",
  method: "Method",
  card_brand: "Card brand",
  last4: "Card last four",
  amount: "Amount",
  currency: "Currency",
}

/** What ships when the client does not choose: everything but the last four. */
export const DEFAULT_EXPORT_COLUMNS: readonly ExportColumn[] =
  EXPORT_COLUMNS.filter((column) => column !== "last4")

export const EXPORT_SCOPES = ["current", "all"] as const

export type ExportScope = (typeof EXPORT_SCOPES)[number]

/** Outcome of validating a client param: the parsed value, or a safe message. */
export type ParseResult<T> = ({ ok: true } & T) | { ok: false; error: string }

/**
 * Validates the `columns` query param. Absent means the default set. Unknown
 * or empty input is rejected without echoing it back. The result is in
 * canonical order, and `amount` always brings `currency` with it.
 */
export function parseExportColumns(
  raw: string | null,
): ParseResult<{ columns: ExportColumn[] }> {
  if (raw === null) return { ok: true, columns: [...DEFAULT_EXPORT_COLUMNS] }

  const requested = raw
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "")
  if (requested.length === 0) {
    return { ok: false, error: "Choose at least one column to export." }
  }

  const allowed: readonly string[] = EXPORT_COLUMNS
  if (requested.some((value) => !allowed.includes(value))) {
    return {
      ok: false,
      error: "One or more requested columns are not available for export.",
    }
  }

  const selected = new Set(requested)
  if (selected.has("amount")) selected.add("currency")
  return {
    ok: true,
    columns: EXPORT_COLUMNS.filter((column) => selected.has(column)),
  }
}

/** Validates the `scope` query param. Absent means the current filter. */
export function parseExportScope(
  raw: string | null,
): ParseResult<{ scope: ExportScope }> {
  if (raw === null) return { ok: true, scope: "current" }
  const scope = EXPORT_SCOPES.find((value) => value === raw)
  if (!scope) {
    return { ok: false, error: "Export scope must be current or all." }
  }
  return { ok: true, scope }
}

/**
 * The scope part of the filename. Built only from allowlisted tokens: the
 * status (already allowlisted by `parseFilters`), "filtered", or "all".
 * Free-text filters such as search never reach the filename.
 */
export function exportScopeLabel(
  scope: ExportScope,
  filters: PaymentFilters,
): string {
  if (scope === "all") return "all"
  const tokens: string[] = []
  if (filters.status && filters.status !== "all") tokens.push(filters.status)
  if (filters.merchantId || filters.search || filters.from || filters.to) {
    tokens.push("filtered")
  }
  return tokens.length > 0 ? tokens.join("-") : "all"
}

function escapeCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function cell(payment: Payment, column: ExportColumn): string {
  switch (column) {
    case "id":
      return payment.id
    case "created_at":
      return payment.createdAt
    case "merchant":
      return merchantById(payment.merchantId)?.name ?? payment.merchantId
    case "description":
      return payment.description
    case "status":
      return payment.status
    case "method":
      return payment.method
    case "card_brand":
      return payment.cardBrand ?? ""
    case "last4":
      return payment.last4 ?? ""
    case "amount":
      return formatMoney(payment.amount, payment.currency)
    case "currency":
      return payment.currency
  }
}

export function toCsv(
  payments: Payment[],
  columns: readonly ExportColumn[] = EXPORT_COLUMNS,
): string {
  const header = columns.join(",")
  const rows = payments.map((payment) =>
    columns.map((column) => escapeCell(cell(payment, column))).join(","),
  )
  return [header, ...rows].join("\n")
}

export function exportFilename(date = new Date(), label?: string): string {
  const day = utcDayKey(date.toISOString())
  return label ? `payments-${label}-${day}.csv` : `payments-${day}.csv`
}
