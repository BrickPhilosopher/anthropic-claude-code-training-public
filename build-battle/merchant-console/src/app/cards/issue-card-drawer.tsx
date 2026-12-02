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
import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"

type MerchantOption = { id: string; name: string; currency: Currency }

type FieldErrors = Partial<
  Record<"nickname" | "merchant" | "limit" | "category", string>
>

/** number is null when the server replayed an earlier issue for this key. */
type Outcome = { card: Card; number: string | null }

/** A labelled form row. The error is linked to the control by id. */
function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      <label
        id={`${id}-label`}
        htmlFor={id}
        className="mb-2 block text-sm font-medium text-gray-900 dark:text-gray-50"
      >
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

/** "4242424242424242" → "4242 4242 4242 4242". Display only. */
function groupDigits(number: string): string {
  return number.replace(/(\d{4})(?=\d)/g, "$1 ")
}

type IssueResponse = { card?: Card; number?: string; error?: string } | null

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
  /** Bumped on every submit and every reset; a response for an older id is dropped. */
  const requestId = useRef(0)

  const merchant = merchants.find((m) => m.id === merchantId)

  const errorProps = (field: keyof FieldErrors) => ({
    hasError: Boolean(fieldErrors[field]),
    "aria-invalid": Boolean(fieldErrors[field]),
    "aria-describedby": fieldErrors[field] ? `card-${field}-error` : undefined,
  })

  const reset = useCallback(() => {
    requestId.current += 1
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
    } else if (limit > MAX_CARD_LIMIT) {
      errors.limit = `The limit can be at most ${merchant ? formatMoney(MAX_CARD_LIMIT, merchant.currency) : `${MAX_CARD_LIMIT.toLocaleString("en-US")} minor units`}.`
    }
    if (!category) errors.category = "Choose a spend category."
    setFieldErrors(errors)
    return Object.keys(errors).length === 0 && limit !== null ? { limit } : null
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setServerError(null)
    const checked = validate()
    if (!checked || !merchant || !idempotencyKey) return

    const id = ++requestId.current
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
      const data: IssueResponse = await response.json().catch(() => null)
      if (id !== requestId.current) return

      if (response.ok && data?.card) {
        setOutcome({ card: data.card, number: data.number ?? null })
        router.refresh()
      } else {
        setServerError(
          data?.error ??
            `The card could not be issued (HTTP ${response.status}).`,
        )
      }
    } catch {
      if (id === requestId.current) {
        setServerError("Could not reach the server. Retrying is safe.")
      }
    } finally {
      if (id === requestId.current) setSubmitting(false)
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
                {outcome.card.nickname} is issued
              </h3>

              {outcome.number ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-400/10">
                  <p className="text-sm font-medium text-amber-900 dark:text-amber-400">
                    This is the only time the full number is shown. Copy it now.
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
                  This request already succeeded, so no second card was created.
                  The full number is not shown again.
                </p>
              )}

              <p className="text-sm text-gray-600 dark:text-gray-400">
                <span className="font-mono">
                  {maskCardNumber(outcome.card.last4)}
                </span>{" "}
                · {formatMoney(outcome.card.limit, outcome.card.currency)} ·{" "}
                {CARD_CATEGORY_LABELS[outcome.card.category]}
              </p>
            </DrawerBody>
            <DrawerFooter>
              <DrawerClose asChild>
                <Button className="w-full sm:w-fit">Done</Button>
              </DrawerClose>
            </DrawerFooter>
          </>
        ) : (
          <form noValidate onSubmit={onSubmit} className="flex flex-1 flex-col">
            <DrawerBody className="space-y-5">
              {serverError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-400/10 dark:text-red-400"
                >
                  {serverError}
                </p>
              )}

              <Field
                id="card-nickname"
                label="Nickname"
                error={fieldErrors.nickname}
              >
                <Input
                  id="card-nickname"
                  autoFocus
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Ad spend, Q3"
                  {...errorProps("nickname")}
                />
              </Field>

              <Field
                id="card-merchant"
                label="Merchant"
                error={fieldErrors.merchant}
              >
                <Select value={merchantId} onValueChange={setMerchantId}>
                  <SelectTrigger
                    id="card-merchant"
                    aria-labelledby="card-merchant-label"
                    {...errorProps("merchant")}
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
              </Field>

              <Field
                id="card-limit"
                label="Spend limit"
                error={fieldErrors.limit}
              >
                <div className="flex items-center gap-2">
                  <Input
                    id="card-limit"
                    inputMode="decimal"
                    autoComplete="off"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="250.00"
                    {...errorProps("limit")}
                    aria-describedby={`card-limit-currency${fieldErrors.limit ? " card-limit-error" : ""}`}
                  />
                  <span
                    id="card-limit-currency"
                    className="w-14 shrink-0 text-center text-sm text-gray-700 dark:text-gray-300"
                  >
                    <span className="sr-only">Currency: </span>
                    {merchant ? merchant.currency : "—"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  The currency is the merchant&apos;s own; it cannot differ.
                </p>
              </Field>

              <Field
                id="card-category"
                label="Category"
                error={fieldErrors.category}
              >
                <Select
                  value={category}
                  onValueChange={(value) => setCategory(value as CardCategory)}
                >
                  <SelectTrigger
                    id="card-category"
                    aria-labelledby="card-category-label"
                    {...errorProps("category")}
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
              </Field>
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
