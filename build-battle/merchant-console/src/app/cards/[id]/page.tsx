import { Divider } from "@/components/Divider"
import { StatusBadge, statusLabel } from "@/components/ui/payments/StatusBadge"
import { cardById } from "@/data/cardStore"
import { CARD_CATEGORY_LABELS, maskCardNumber } from "@/data/cards"
import { merchantById } from "@/data/merchants"
import { formatInZone } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { cx } from "@/lib/utils"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CardActions } from "./card-actions"

export const dynamic = "force-dynamic"

/** Literal classes, one per 5% step, so Tailwind generates every one. */
const SPEND_WIDTHS = [
  "w-0",
  "w-[5%]",
  "w-[10%]",
  "w-[15%]",
  "w-[20%]",
  "w-[25%]",
  "w-[30%]",
  "w-[35%]",
  "w-[40%]",
  "w-[45%]",
  "w-[50%]",
  "w-[55%]",
  "w-[60%]",
  "w-[65%]",
  "w-[70%]",
  "w-[75%]",
  "w-[80%]",
  "w-[85%]",
  "w-[90%]",
  "w-[95%]",
  "w-full",
] as const

export default async function CardDetail({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const card = cardById(id)
  if (!card) notFound()

  const merchant = merchantById(card.merchantId)
  if (!merchant) notFound()

  const percent =
    card.limit > 0
      ? Math.min(100, Math.floor((card.spent * 100) / card.limit))
      : 0
  const barWidth = SPEND_WIDTHS[Math.floor(percent / 5)]
  const nearLimit = card.spent * 100 > card.limit * 80
  const remaining = Math.max(0, card.limit - card.spent)
  const spentText = `${formatMoney(card.spent, card.currency)} of ${formatMoney(card.limit, card.currency)} spent`

  return (
    <div className="p-4 sm:p-6">
      <Link
        href="/cards"
        className="text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"
      >
        ← All cards
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-50">
          {card.nickname}
        </h1>
        <StatusBadge status={card.status} />
      </div>
      <p className="mt-1 font-mono text-sm text-gray-500">
        {maskCardNumber(card.last4)}
      </p>

      <Divider />

      <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Merchant">
          {merchant.name}
          <span className="ml-2 text-gray-500">{merchant.country}</span>
        </Field>
        <Field label="Currency">{card.currency}</Field>
        <Field label="Category">{CARD_CATEGORY_LABELS[card.category]}</Field>
        <Field label="Card number">
          <span className="font-mono">{maskCardNumber(card.last4)}</span>
        </Field>
        <Field label={`Created (${merchant.timezone})`}>
          {formatInZone(card.createdAt, merchant.timezone)}
        </Field>
      </dl>

      <Divider />

      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-50">
        Spend
      </h2>
      <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-3">
        <Field label="Limit">
          <span className="tabular-nums">
            {formatMoney(card.limit, card.currency)}
          </span>
        </Field>
        <Field label="Spent">
          <span className="tabular-nums">
            {formatMoney(card.spent, card.currency)}
          </span>
        </Field>
        <Field label="Remaining">
          <span className="tabular-nums">
            {formatMoney(remaining, card.currency)}
          </span>
        </Field>
      </dl>
      <div
        role="progressbar"
        aria-label="Spend against limit"
        aria-valuemin={0}
        aria-valuemax={card.limit}
        aria-valuenow={card.spent}
        aria-valuetext={spentText}
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800"
      >
        <div
          className={cx(
            "h-full rounded-full",
            barWidth,
            nearLimit
              ? "bg-amber-500 dark:bg-amber-400"
              : "bg-blue-500 dark:bg-blue-500",
          )}
        />
      </div>
      <p className="mt-2 text-sm text-gray-500">
        {spentText}. Spend is {formatMoney(0, card.currency)} at issue: no
        card-linked transactions exist in the console yet.
      </p>

      <Divider />

      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-50">
        Audit trail
      </h2>
      <p className="mt-1 text-sm text-gray-500">
        Times shown in {merchant.timezone}.
      </p>
      <ol className="mt-4 space-y-4">
        {card.audit.map((entry, index) => (
          <li key={`${entry.at}-${index}`} className="flex gap-3">
            <span
              className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm text-gray-900 dark:text-gray-50">
                {entry.from === null
                  ? `Issued as ${statusLabel(entry.to)}`
                  : `${statusLabel(entry.from)} → ${statusLabel(entry.to)}`}
              </p>
              <p className="text-sm text-gray-500">
                <time dateTime={entry.at}>
                  {formatInZone(entry.at, merchant.timezone)}
                </time>
              </p>
            </div>
          </li>
        ))}
      </ol>

      <Divider />

      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-50">
        Manage card
      </h2>
      <div className="mt-4">
        <CardActions id={card.id} status={card.status} />
      </div>
    </div>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm text-gray-900 dark:text-gray-50">{children}</dd>
    </div>
  )
}
