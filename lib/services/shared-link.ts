import { db } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";

/**
 * For each signer whose link the sender got before the signature: the first
 * time it happened. The opened link then does not prove that the signer reads
 * the mailbox, and the certificate must say so.
 *
 * A signer with the address of the sender is left out. That mailbox is proved
 * by the confirmation mail.
 */
export async function findSharedLinkTimes(
  signingRequestId: string,
  senderEmail: string,
  signers: { id: string; email: string; signedAt: Date | null }[],
): Promise<Map<string, Date>> {
  const events = await db.select().from(auditEvents).where(
    and(eq(auditEvents.signingRequestId, signingRequestId), eq(auditEvents.eventType, "sender_viewed_sign_link")),
  );
  const norm = (e: string) => e.trim().toLowerCase();
  const out = new Map<string, Date>();
  for (const s of signers) {
    if (norm(s.email) === norm(senderEmail)) continue;
    const times = events
      .filter((e) => e.signerId === s.id && (!s.signedAt || e.occurredAt <= s.signedAt))
      .map((e) => e.occurredAt.getTime());
    if (times.length) out.set(s.id, new Date(Math.min(...times)));
  }
  return out;
}
