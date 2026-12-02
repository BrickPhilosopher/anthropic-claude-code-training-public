import { listCards } from "@/data/cardStore"
import { merchantById, merchants } from "@/data/merchants"
import { CardRow, CardsTable } from "./cards-table"
import { IssueCardDrawer } from "./issue-card-drawer"

export const dynamic = "force-dynamic"

export default function CardsPage() {
  const rows: CardRow[] = listCards().map((card) => ({
    id: card.id,
    nickname: card.nickname,
    merchantName: merchantById(card.merchantId)?.name ?? card.merchantId,
    last4: card.last4,
    limit: card.limit,
    currency: card.currency,
    status: card.status,
    createdAt: card.createdAt,
  }))

  return (
    <section aria-label="Cards">
      <div className="flex flex-col justify-between gap-4 px-4 py-6 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">
            Cards
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Single-merchant virtual cards. Each card spends in its
            merchant&apos;s currency, up to its limit.
          </p>
        </div>
        <IssueCardDrawer
          merchants={merchants.map((m) => ({
            id: m.id,
            name: m.name,
            currency: m.currency,
          }))}
        />
      </div>

      {rows.length === 0 ? (
        <div className="border-t border-gray-200 px-4 py-16 text-center sm:px-6 dark:border-gray-800">
          <p className="font-medium text-gray-900 dark:text-gray-50">
            No cards issued yet
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Choose Issue card to create one. You pick the merchant, the spend
            limit and a category; the full number is shown once, at creation.
          </p>
        </div>
      ) : (
        <CardsTable cards={rows} />
      )}
    </section>
  )
}
