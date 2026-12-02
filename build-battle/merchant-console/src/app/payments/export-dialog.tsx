"use client"

import { Button } from "@/components/Button"
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/Drawer"
// Types only: csv.ts imports merchant data and must stay out of the client bundle.
import type { ExportColumn, ExportScope } from "@/lib/csv"
import { Download } from "lucide-react"
import { useId, useState } from "react"

const checkboxClass =
  "size-4 shrink-0 rounded border-gray-300 text-blue-500 accent-blue-500 disabled:opacity-60 dark:border-gray-700"
const textButtonClass =
  "rounded text-xs font-medium text-blue-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:pointer-events-none disabled:text-gray-400 dark:text-blue-500"

export function PaymentsExportDialog({
  query,
  columns,
  defaultColumns,
  counts,
  filterLabel,
}: {
  /** Current filter query string, without `page`. */
  query: string
  columns: { id: ExportColumn; label: string }[]
  defaultColumns: ExportColumn[]
  counts: { current: number; all: number }
  filterLabel?: string
}) {
  const idPrefix = useId()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<ExportColumn>>(
    () => new Set(defaultColumns),
  )
  const [scope, setScope] = useState<ExportScope>("current")

  // Amount never travels without its currency (the server enforces this too).
  const currencyForced = selected.has("amount")
  const isChecked = (column: ExportColumn) =>
    selected.has(column) || (column === "currency" && currencyForced)
  const chosen = columns.map((c) => c.id).filter(isChecked)

  const toggle = (column: ExportColumn, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(column)
      else next.delete(column)
      return next
    })
  }

  const rowCount = scope === "current" ? counts.current : counts.all
  const params = new URLSearchParams(query)
  params.delete("page")
  params.set("scope", scope)
  params.set("columns", chosen.join(","))
  const href = `/api/payments/export?${params.toString()}`

  const scopes: { id: ExportScope; label: string; count: number }[] = [
    {
      id: "current",
      label: filterLabel ? `Current filter (${filterLabel})` : "Current filter",
      count: counts.current,
    },
    { id: "all", label: "All payments", count: counts.all },
  ]

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="secondary" className="w-full gap-2 py-1.5 sm:w-fit">
          <Download
            className="-ml-0.5 size-4 shrink-0 text-gray-400 dark:text-gray-600"
            aria-hidden="true"
          />
          Export
        </Button>
      </DrawerTrigger>
      <DrawerContent className="sm:max-w-md">
        <DrawerHeader>
          <DrawerTitle>Export payments</DrawerTitle>
          <DrawerDescription className="text-sm">
            Choose the columns and which payments to include in the CSV.
          </DrawerDescription>
        </DrawerHeader>

        <DrawerBody className="space-y-6">
          <fieldset className="relative">
            <legend className="text-sm font-medium text-gray-900 dark:text-gray-50">
              Columns
            </legend>
            <div className="absolute right-0 top-0 flex gap-3">
              <button
                type="button"
                className={textButtonClass}
                onClick={() => setSelected(new Set(columns.map((c) => c.id)))}
                disabled={chosen.length === columns.length}
              >
                Select all
              </button>
              <button
                type="button"
                className={textButtonClass}
                onClick={() => setSelected(new Set())}
                disabled={chosen.length === 0}
              >
                Clear
              </button>
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {columns.map((column) => {
                const id = `${idPrefix}-col-${column.id}`
                const forced = column.id === "currency" && currencyForced
                return (
                  <li key={column.id} className="flex items-start gap-2">
                    <input
                      id={id}
                      type="checkbox"
                      className={`${checkboxClass} mt-0.5`}
                      checked={isChecked(column.id)}
                      disabled={forced}
                      aria-describedby={forced ? `${id}-hint` : undefined}
                      onChange={(event) =>
                        toggle(column.id, event.target.checked)
                      }
                    />
                    <div className="text-sm">
                      <label
                        htmlFor={id}
                        className="text-gray-700 dark:text-gray-300"
                      >
                        {column.label}
                      </label>
                      {forced && (
                        <p id={`${id}-hint`} className="text-xs text-gray-500">
                          Included with Amount
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium text-gray-900 dark:text-gray-50">
              Scope
            </legend>
            <div className="mt-3 space-y-2">
              {scopes.map((option) => {
                const id = `${idPrefix}-scope-${option.id}`
                return (
                  <div key={option.id} className="flex items-center gap-2">
                    <input
                      id={id}
                      type="radio"
                      name={`${idPrefix}-scope`}
                      value={option.id}
                      className="size-4 shrink-0 border-gray-300 text-blue-500 accent-blue-500 dark:border-gray-700"
                      checked={scope === option.id}
                      onChange={() => setScope(option.id)}
                    />
                    <label
                      htmlFor={id}
                      className="flex flex-1 items-center justify-between gap-4 text-sm text-gray-700 dark:text-gray-300"
                    >
                      <span>{option.label}</span>
                      <span className="tabular-nums text-gray-500">
                        {option.count.toLocaleString()}{" "}
                        {option.count === 1 ? "row" : "rows"}
                      </span>
                    </label>
                  </div>
                )
              })}
            </div>
          </fieldset>

          <div className="space-y-1 text-sm">
            <p
              aria-live="polite"
              className="font-medium text-gray-900 dark:text-gray-50"
            >
              {rowCount.toLocaleString()}{" "}
              {rowCount === 1 ? "payment" : "payments"} will be exported
            </p>
            {rowCount === 0 && (
              <p className="text-gray-500">
                No payments match this scope, so the file will contain only the
                header row.
              </p>
            )}
            {chosen.length === 0 && (
              <p className="text-red-600 dark:text-red-500" role="status">
                Choose at least one column
              </p>
            )}
          </div>
        </DrawerBody>

        <DrawerFooter className="gap-2 sm:gap-0">
          <DrawerClose asChild>
            <Button variant="secondary" className="w-full sm:w-fit">
              Cancel
            </Button>
          </DrawerClose>
          {chosen.length > 0 ? (
            <Button className="w-full sm:w-fit" asChild>
              <a href={href} onClick={() => setOpen(false)}>
                Download CSV
              </a>
            </Button>
          ) : (
            <Button className="w-full sm:w-fit" disabled>
              Download CSV
            </Button>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
