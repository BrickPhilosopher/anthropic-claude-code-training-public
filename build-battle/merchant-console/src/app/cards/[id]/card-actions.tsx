"use client"

import { Button } from "@/components/Button"
import { CardStatus } from "@/data/types"
import { useRouter } from "next/navigation"
import { KeyboardEvent, useEffect, useRef, useState, useTransition } from "react"
import { updateCardStatus } from "../cards-table"

export function CardActions({
  id,
  status,
}: {
  id: string
  status: CardStatus
}) {
  const router = useRouter()
  const [pending, setPending] = useState<CardStatus | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (confirming) confirmButtonRef.current?.focus()
  }, [confirming])

  if (status === "cancelled") {
    return (
      <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
        This card is cancelled. Cancelled cards cannot be reactivated.
      </p>
    )
  }

  const change = async (next: CardStatus) => {
    setPending(next)
    setError(null)
    const failure = await updateCardStatus(id, next)
    if (failure) {
      setError(failure)
      setPending(null)
      return
    }
    startTransition(() => {
      router.refresh()
      setPending(null)
      setConfirming(false)
    })
  }

  const keepCard = () => {
    setConfirming(false)
    cancelButtonRef.current?.focus()
  }

  const onConfirmKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && pending === null) {
      event.stopPropagation()
      keepCard()
    }
  }

  const toggleTo: CardStatus = status === "active" ? "frozen" : "active"

  return (
    <div className="space-y-4">
      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-400/10 dark:text-red-400"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          isLoading={pending === toggleTo}
          loadingText={status === "active" ? "Freezing" : "Unfreezing"}
          disabled={pending !== null || confirming}
          onClick={() => change(toggleTo)}
        >
          {status === "active" ? "Freeze card" : "Unfreeze card"}
        </Button>
        <Button
          ref={cancelButtonRef}
          variant="destructive"
          disabled={pending !== null}
          aria-expanded={confirming}
          aria-controls="cancel-card-confirm"
          onClick={() => setConfirming(true)}
        >
          Cancel card
        </Button>
      </div>

      {confirming && (
        <div
          id="cancel-card-confirm"
          role="alertdialog"
          aria-labelledby="cancel-card-title"
          aria-describedby="cancel-card-description"
          onKeyDown={onConfirmKeyDown}
          className="rounded-md border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-400/10"
        >
          <h3
            id="cancel-card-title"
            className="text-sm font-semibold text-red-900 dark:text-red-400"
          >
            Cancel this card? This cannot be undone.
          </h3>
          <p
            id="cancel-card-description"
            className="mt-1 text-sm text-red-900 dark:text-red-400"
          >
            The card stops working immediately and cannot be frozen,
            unfrozen or reactivated afterwards.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              ref={confirmButtonRef}
              variant="destructive"
              isLoading={pending === "cancelled"}
              loadingText="Cancelling card"
              onClick={() => change("cancelled")}
            >
              Yes, cancel card
            </Button>
            <Button
              variant="secondary"
              disabled={pending !== null}
              onClick={keepCard}
            >
              Keep card
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
