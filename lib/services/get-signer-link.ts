import { db, initDb } from "@/lib/db/client";
import { signingRequests, signers } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { constantTimeStringEq } from "@/lib/http/timing-safe";
import { logAudit } from "@/lib/audit/log";

export type GetSignerLinkResult =
  | { ok: true; signUrl: string }
  | { ok: false; reason: "not_found" | "unauthorized" };

export async function getSignerLink(input: {
  signingRequestId: string;
  signerId: string;
  lookupToken: string;
  baseUrl: string;
  ip?: string;
}): Promise<GetSignerLinkResult> {
  await initDb();
  const [r] = await db.select().from(signingRequests).where(eq(signingRequests.id, input.signingRequestId));
  if (!r) return { ok: false, reason: "not_found" };
  if (!constantTimeStringEq(r.senderLookupToken, input.lookupToken)) return { ok: false, reason: "unauthorized" };
  const [s] = await db.select().from(signers).where(eq(signers.id, input.signerId));
  if (!s || s.signingRequestId !== input.signingRequestId) return { ok: false, reason: "not_found" };
  await logAudit({ signingRequestId: input.signingRequestId, signerId: s.id, eventType: "sender_viewed_sign_link", ip: input.ip });
  return { ok: true, signUrl: `${input.baseUrl}/sign/${s.signToken}` };
}
