import { NextRequest, NextResponse } from "next/server";
import { giftOf, givesMonthly, isGiftId, isOpen } from "@/lib/go-on";
import { createStripeClient } from "@/lib/stripe-server";

const stripe = createStripeClient();
const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// The thank-you page asks with the number Stripe gave back whether to offer a monthly gift (lib/go-on.ts): { offer: { first,
// currency } }, { begun } when one has just been set up, or { offer: null, why }. Nothing about the payer is answered.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { gift?: unknown } | null;
  if (!isGiftId(body?.gift)) return answer({ error: "bad_request" }, 400);
  const open = isOpen();
  try {
    const found = await giftOf(stripe, body.gift);
    if ("begun" in found) return answer(found);
    if ("none" in found) return answer({ offer: null, why: found.none });
    if (await givesMonthly(stripe, found.given.email)) return answer({ offer: null, why: "monthly" });
    if (!(await open)) return answer({ offer: null, why: "closed" });
    return answer({ offer: { first: found.given.first, currency: found.given.currency } });
  } catch (error) {
    console.error("the gift was not read at Stripe", error instanceof Error ? error.message : "");
    return answer({ offer: null, why: "stripe" });
  }
}
