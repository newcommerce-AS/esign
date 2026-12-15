import { NextRequest, NextResponse } from "next/server";
import { getSignerLink } from "@/lib/services/get-signer-link";
import { apiError } from "@/lib/http/errors";
import { baseUrl } from "@/lib/http/base-url";
import { clientIp } from "@/lib/http/ip";
import { rateLimit } from "@/lib/rate-limit/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; signer_id: string }> }) {
  const { id, signer_id } = await params;
  const ip = clientIp(req);
  const rl = await rateLimit(`api:ip:${ip}`, { limit: 60, windowSec: 60 });
  if (!rl.success) return apiError("RATE_LIMITED", "Too many requests", 429);
  const lookup = req.headers.get("x-lookup-token");
  if (!lookup) return apiError("UNAUTHORIZED", "Missing X-Lookup-Token", 401);
  const result = await getSignerLink({ signingRequestId: id, signerId: signer_id, lookupToken: lookup, baseUrl: baseUrl(), ip });
  if (!result.ok) {
    if (result.reason === "unauthorized") return apiError("UNAUTHORIZED", "Bad lookup token", 401);
    return apiError("NOT_FOUND", "Not found", 404);
  }
  return NextResponse.json({ sign_url: result.signUrl });
}
