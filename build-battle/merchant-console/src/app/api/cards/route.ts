import { issueCard, listCards, validateIssueInput } from "@/data/cardStore"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{1,128}$/

const NO_STORE = { "Cache-Control": "no-store" }

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400, headers: NO_STORE })
}

export function GET() {
  return NextResponse.json({ cards: listCards() })
}

/** Issue a card. The full number is in this response and nowhere else. */
export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return badRequest("Request body must be JSON.")
  }

  const result = validateIssueInput(body)
  if (!result.ok) return badRequest(result.error)

  const key = request.headers.get("Idempotency-Key")
  if (key !== null && !IDEMPOTENCY_KEY.test(key)) {
    return badRequest(
      "Idempotency-Key must be 1 to 128 letters, digits, hyphens or underscores.",
    )
  }

  const { card, number, replayed } = issueCard(result.value, key)
  if (replayed) {
    return NextResponse.json(
      { card, replayed: true },
      { status: 200, headers: NO_STORE },
    )
  }
  return NextResponse.json({ card, number }, { status: 201, headers: NO_STORE })
}
