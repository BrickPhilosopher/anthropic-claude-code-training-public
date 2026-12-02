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
import { Input } from "@/components/Input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select"
import {
  CARD_CATEGORIES,
  CARD_CATEGORY_LABELS,
  MAX_CARD_LIMIT,
  maskCardNumber,
} from "@/data/cards"
import { Card, CardCategory, Currency } from "@/data/types"
import { formatMoney, parseAmountToMinorUnits } from "@/lib/money"
import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { FormEvent, useCallback, useEffect, useRef, useState } from "react"

type MerchantOption = { id: string; name: string; currency: Currency }

type FieldErrors = Partial<
  Record<"nickname" | "merchant" | "limit" | "category", string>
>

type Outcome =
  | { kind: "issued"; card: Card; number: string }
  | { kind: "replayed"; card: Card }

const labelClass = "block text-sm font-medium text-gray-900 dark:text-gray-50"
const errorClass = "mt-1 text-sm text-red-600 dark:text-red-500"

/** "4242424242424242" → "4242 4242 4242 4242". Display only. */
function groupDigits(number: string): string {
  return number.replace(/(\d{4})(?=\d)/g, "$1 ")
}

function readError(data: unknown): string | null {
  if (
    data &&
    typeof data === "object" &&
    "error" in data &&
    typeof data.error === "string"
  ) {
    return data.error
  }
  return null
}

function isCardResponse(data: unknown): data is { card: Card } {
  return Boolean(data && typeof data === "object" && "card" in data)
}

export function IssueCardDrawer({
  merchants,
}: {
  merchants: MerchantOption[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)
  const [nickname, setNickname] = useState("")
  const [merchantId, setMerchantId] = useState("")
  const [amount, setAmount] = useState("")
  const [category, setCategory] = useState<CardCategory | "">("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const successHeadingRef = useRef<HTMLHeadingElement>(null)

  const merchant = merchants.find((m) => m.id === merchantId)

  const reset = useCallback(() => {
    setOutcome(null)
    setIdempotencyKey(null)
    setNickname("")
    setMerchantId("")
    setAmount("")
    setCategory("")
    setFieldErrors({})
    setServerError(null)
    setSubmitting(false)
  }, [])

  useEffect(() => () => reset(), [reset])

  useEffect(() => {
    if (outcome) successHeadingRef.current?.focus()
  }, [outcome])

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setIdempotencyKey(crypto.randomUUID())
    } else {
      reset()
    }
  }

  const validate = (): { limit: number } | null => {
    const errors: FieldErrors = {}
    if (!nickname.trim()) errors.nickname = "Give the card a nickname."
    if (!merchant) errors.merchant = "Choose the merchant this card spends at."
    const limit = parseAmountToMinorUnits(amount)
    if (limit === null) {
      errors.limit = "Enter an amount like 250 or 250.00"
    } else if (limit <= 0) {
      errors.limit = "The limit must be more than zero."
    } else if (limit > MAX_CARD_LIMIT && merchant) {
      errors.limit = `The limit can be at most ${formatMoney(MAX_CARD_LIMIT, merchant.currency)}.`
    }
    if (!category) errors.category = "Choose a spend category."
    setFieldErrors(errors)
    return Object.keys(errors).length === 0 && limit !== null
      ? { limit }
      : null
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setServerError(null)
    const checked = validate()
    if (!checked || !merchant || !idempotencyKey) return

    setSubmitting(true)
    try {
      const response = await fetch("/api/cards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          nickname: nickname.trim(),
          merchantId: merchant.id,
          limit: checked.limit,
          currency: merchant.currency,
          category,
        }),
      })
      const data: unknown = await response.json().catch(() => null)

      if (response.status === 201 && isCardResponse(data) && "number" in data) {
        setOutcome({ kind: "issued", card: data.card, number: String(data.number) })
        router.refresh()
      } else if (response.ok && isCardResponse(data)) {
        setOutcome({ kind: "replayed", card: data.card })
        router.refresh()
      } else {
        setServerError(
          readError(data) ??
            `The card could not be issued (HTTP ${response.status}).`,
        )
      }
    } catch {
      setServerError(
        "Could not reach the server. Check your connection and try again; retrying will not issue a second card.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger asChild>
        <Button className="w-full gap-2 sm:w-fit">
          <Plus className="-ml-0.5 size-4 shrink-0" aria-hidden="true" />
          Issue card
        </Button>
      </DrawerTrigger>
      <DrawerContent className="sm:max-w-lg">
        <DrawerHeader>
          <DrawerTitle>Issue a virtual card</DrawerTitle>
          <DrawerDescription className="text-sm">
            The card spends only at the merchant you choose, in that
            merchant&apos;s currency.
          </DrawerDescription>
        </DrawerHeader>

        {outcome ? (
          <>
            <DrawerBody className="space-y-4">
              <h3
                ref={successHeadingRef}
                tabIndex={-1}
                className="text-base font-semibold text-gray-900 focus:outline-none dark:text-gray-50"
              >
                {outcome.kind === "issued"
                  ? `${outcome.card.nickname} is issued`
                  : `${outcome.card.nickname} was already issued`}
              </h3>

              {outcome.kind === "issued" ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-400/10">
                  <p className="text-sm font-medium text-amber-900 dark:text-amber-400">
                    This is the only time the full number is shown. Copy it
                    now.
                  </p>
                  <p
                    className="mt-3 select-all font-mono text-lg tracking-wider text-gray-900 dark:text-gray-50"
                    aria-label="Full card number"
                  >
                    {groupDigits(outcome.number)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  This request had already succeeded, so no second card was
                  created. The full number was shown when it was first issued
                  and cannot be shown again.
                </p>
              )}

              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-gray-500">Card</dt>
                  <dd className="mt-1 font-mono text-gray-900 dark:text-gray-50">
                    {maskCardNumber(outcome.card.last4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-500">Limit</dt>
                  <dd className="mt-1 tabular-nums text-gray-900 dark:text-gray-50">
                    {formatMoney(outcome.card.limit, outcome.card.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-500">Merchant</dt>
                  <dd className="mt-1 text-gray-900 dark:text-gray-50">
                    {merchants.find((m) => m.id === outcome.card.merchantId)
                      ?.name ?? outcome.card.merchantId}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-500">Category</dt>
                  <dd className="mt-1 text-gray-900 dark:text-gray-50">
                    {CARD_CATEGORY_LABELS[outcome.card.category]}
                  </dd>
                </div>
              </dl>
            </DrawerBody>
            <DrawerFooter>
              <DrawerClose asChild>
                <Button className="w-full sm:w-fit">Done</Button>
              </DrawerClose>
            </DrawerFooter>
          </>
        ) : (
          <form
            noValidate
            onSubmit={onSubmit}
            className="flex flex-1 flex-col"
          >
            <DrawerBody className="space-y-5">
              {serverError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-400/10 dark:text-red-400"
                >
                  {serverError}
                </p>
              )}

              <div>
                <label htmlFor="card-nickname" className={labelClass}>
                  Nickname
                </label>
                <Input
                  id="card-nickname"
                  className="mt-2"
                  autoFocus
                  required
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Ad spend, Q3"
                  hasError={Boolean(fieldErrors.nickname)}
                  aria-invalid={Boolean(fieldErrors.nickname)}
                  aria-describedby={
                    fieldErrors.nickname ? "card-nickname-error" : undefined
                  }
                />
                {fieldErrors.nickname && (
                  <p id="card-nickname-error" className={errorClass}>
                    {fieldErrors.nickname}
                  </p>
                )}
              </div>

              <div>
                <label
                  id="card-merchant-label"
                  htmlFor="card-merchant"
                  className={labelClass}
                >
                  Merchant
                </label>
                <Select value={merchantId} onValueChange={setMerchantId}>
                  <SelectTrigger
                    id="card-merchant"
                    className="mt-2"
                    aria-labelledby="card-merchant-label"
                    hasError={Boolean(fieldErrors.merchant)}
                    aria-invalid={Boolean(fieldErrors.merchant)}
                    aria-describedby={
                      fieldErrors.merchant ? "card-merchant-error" : undefined
                    }
                  >
                    <SelectValue placeholder="Choose a merchant" />
                  </SelectTrigger>
                  <SelectContent>
                    {merchants.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} · {m.currency}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.merchant && (
                  <p id="card-merchant-error" className={errorClass}>
                    {fieldErrors.merchant}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="card-limit" className={labelClass}>
                  Spend limit
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    id="card-limit"
                    inputMode="decimal"
                    autoComplete="off"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="250.00"
                    hasError={Boolean(fieldErrors.limit)}
                    aria-invalid={Boolean(fieldErrors.limit)}
                    aria-describedby={
                      fieldErrors.limit
                        ? "card-limit-currency card-limit-error"
                        : "card-limit-currency"
                    }
                  />
                  <span
                    id="card-limit-currency"
                    className="w-14 shrink-0 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-2 text-center text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
                  >
                    <span className="sr-only">Currency: </span>
                    {merchant ? merchant.currency : "—"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  {merchant
                    ? `Set by ${merchant.name}. Cards spend in their merchant's currency.`
                    : "The currency follows the merchant you choose."}
                </p>
                {fieldErrors.limit && (
                  <p id="card-limit-error" className={errorClass}>
                    {fieldErrors.limit}
                  </p>
                )}
              </div>

              <div>
                <label
                  id="card-category-label"
                  htmlFor="card-category"
                  className={labelClass}
                >
                  Category
                </label>
                <Select
                  value={category}
                  onValueChange={(value) => setCategory(value as CardCategory)}
                >
                  <SelectTrigger
                    id="card-category"
                    className="mt-2"
                    aria-labelledby="card-category-label"
                    hasError={Boolean(fieldErrors.category)}
                    aria-invalid={Boolean(fieldErrors.category)}
                    aria-describedby={
                      fieldErrors.category ? "card-category-error" : undefined
                    }
                  >
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {CARD_CATEGORIES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {CARD_CATEGORY_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.category && (
                  <p id="card-category-error" className={errorClass}>
                    {fieldErrors.category}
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
              <Button
                type="submit"
                className="w-full sm:w-fit"
                isLoading={submitting}
                loadingText="Issuing card"
              >
                Issue card
              </Button>
            </DrawerFooter>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  )
}
