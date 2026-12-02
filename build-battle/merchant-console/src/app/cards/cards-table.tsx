"use client"

import { Button } from "@/components/Button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRoot,
  TableRow,
} from "@/components/Table"
import { StatusBadge } from "@/components/ui/payments/StatusBadge"
import { maskCardNumber } from "@/data/cards"
import { Card, CardStatus } from "@/data/types"
import { formatDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

/** The fields the list needs. The full record (and its number reference) stays on the server. */
export type CardRow = Pick<
  Card,
  "id" | "nickname" | "last4" | "limit" | "currency" | "status" | "createdAt"
> & { merchantName: string }

/**
 * PATCH a card's status. Resolves to null on success, or the message to show.
 * The server guards the state machine; this only reports what it said.
 */
export async function updateCardStatus(
  id: string,
  status: CardStatus,
): Promise<string | null> {
  try {
    const response = await fetch(`/api/cards/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    })
    if (response.ok) return null
    const data: unknown = await response.json().catch(() => null)
    if (
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof data.error === "string"
    ) {
      return data.error
    }
    return `The card could not be updated (HTTP ${response.status}).`
  } catch {
    return "Could not reach the server. Check your connection and try again."
  }
}

export function CardsTable({ cards }: { cards: CardRow[] }) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const toggle = async (card: CardRow) => {
    const next: CardStatus = card.status === "active" ? "frozen" : "active"
    setPendingId(card.id)
    setError(null)
    const failure = await updateCardStatus(card.id, next)
    if (failure) {
      setError(`${card.nickname}: ${failure}`)
      setPendingId(null)
      return
    }
    startTransition(() => {
      router.refresh()
      setPendingId(null)
    })
  }

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mx-4 mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 sm:mx-6 dark:border-red-900 dark:bg-red-400/10 dark:text-red-400"
        >
          {error}
        </p>
      )}
      <TableRoot className="border-t border-gray-200 dark:border-gray-800">
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Nickname</TableHeaderCell>
              <TableHeaderCell>Merchant</TableHeaderCell>
              <TableHeaderCell>Card</TableHeaderCell>
              <TableHeaderCell className="text-right">Limit</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Created</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Actions</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {cards.map((card) => (
              <TableRow key={card.id}>
                <TableCell>
                  <Link
                    href={`/cards/${card.id}`}
                    className="font-medium text-blue-600 hover:underline dark:text-blue-500"
                  >
                    {card.nickname}
                  </Link>
                </TableCell>
                <TableCell>{card.merchantName}</TableCell>
                <TableCell className="font-mono">
                  {maskCardNumber(card.last4)}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums text-gray-900 dark:text-gray-50">
                  {formatMoney(card.limit, card.currency)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={card.status} />
                </TableCell>
                <TableCell>{formatDate(card.createdAt)}</TableCell>
                <TableCell className="text-right">
                  {card.status !== "cancelled" && (
                    <Button
                      variant="secondary"
                      className="py-1.5"
                      isLoading={pendingId === card.id}
                      loadingText={
                        card.status === "active" ? "Freezing" : "Unfreezing"
                      }
                      disabled={pendingId !== null && pendingId !== card.id}
                      onClick={() => toggle(card)}
                    >
                      {card.status === "active" ? "Freeze" : "Unfreeze"}
                      <span className="sr-only"> {card.nickname}</span>
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableRoot>
    </>
  )
}
