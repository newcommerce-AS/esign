import { db, initDb } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";

export type InviteEmailStatus = {
  // "sent" means that the mail provider accepted the invite. It does not prove
  // that the mail reached the inbox: the server of the recipient can still
  // reject it or put it in quarantine. Use provider_id to find the mail in the
  // dashboard of the provider.
  status: "sent" | "failed";
  provider_id: string | null;
  error: string | null;
  at: string;
};

// The newest invite event for each signer of one signing request.
export async function getInviteEmailStatus(signingRequestId: string): Promise<Map<string, InviteEmailStatus>> {
  await initDb();
  const events = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.signingRequestId, signingRequestId), inArray(auditEvents.eventType, ["email_sent", "email_failed"])))
    .orderBy(asc(auditEvents.occurredAt));
  const out = new Map<string, InviteEmailStatus>();
  for (const e of events) {
    if (!e.signerId) continue;
    const payload = e.payload as { provider_id?: string; error?: string };
    out.set(e.signerId, {
      status: e.eventType === "email_sent" ? "sent" : "failed",
      provider_id: payload.provider_id ?? null,
      error: payload.error ?? null,
      at: e.occurredAt.toISOString(),
    });
  }
  return out;
}
