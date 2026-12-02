import { filterPayments, parseFilters, sortPayments } from "@/data/queries"
import {
  exportFilename,
  exportScopeLabel,
  parseExportColumns,
  parseExportScope,
  toCsv,
} from "@/lib/csv"
import { NextRequest, NextResponse } from "next/server"

/**
 * Exports the payments table as CSV (NWP-101).
 *
 * `columns` and `scope` are validated against the allowlists in `@/lib/csv`;
 * anything unknown, or an empty column list, is a 400. Rows come from the one
 * query builder. `scope=all` drops the filters but keeps the sort. The
 * filename is built only from allowlisted tokens and the UTC date.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams

  const columns = parseExportColumns(params.get("columns"))
  if (!columns.ok) {
    return NextResponse.json({ error: columns.error }, { status: 400 })
  }

  const scope = parseExportScope(params.get("scope"))
  if (!scope.ok) {
    return NextResponse.json({ error: scope.error }, { status: 400 })
  }

  const filters = parseFilters(params)
  const rowFilters =
    scope.scope === "all"
      ? {
          ...parseFilters(new URLSearchParams()),
          sort: filters.sort,
          direction: filters.direction,
        }
      : filters
  const rows = sortPayments(
    filterPayments(rowFilters),
    rowFilters.sort,
    rowFilters.direction,
  )
  const filename = exportFilename(
    new Date(),
    exportScopeLabel(scope.scope, filters),
  )

  return new Response(toCsv(rows, columns.columns), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  })
}
