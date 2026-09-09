import { describe, it, expect, beforeAll } from "vitest";
import { initDb, db } from "@/lib/db/client";
import { auditEvents, signers } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createSigningRequest } from "@/lib/services/create-request";
import { getSignerLink } from "@/lib/services/get-signer-link";

const BASE = "http://localhost:3000";

async function create() {
  return createSigningRequest(
    {
      sender_email: "ole@newcommerce.no",
      sender_name: undefined,
      document: { filename: "Avtale.txt", format: "text", content_base64: Buffer.from("Innhold").toString("base64") },
      signers: [{ name: "Simon Olsson", email: "simon.olsson@cblys.no" }],
      expires_in_days: 30,
      webhook_url: undefined,
      metadata: undefined,
    },
    "0.0.0.0",
    BASE,
  );
}

beforeAll(async () => {
  await initDb();
});

describe("getSignerLink", () => {
  it("returns the signer's sign_url when the lookup token matches", async () => {
    const made = await create();
    const signerId = made.signers[0].id;
    const [row] = await db.select().from(signers).where(eq(signers.id, signerId));

    const result = await getSignerLink({
      signingRequestId: made.id,
      signerId,
      lookupToken: made.sender_lookup_token,
      baseUrl: BASE,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.signUrl).toBe(`${BASE}/sign/${row.signToken}`);
  });

  it("logs a sender_viewed_sign_link audit event on success", async () => {
    const made = await create();
    const signerId = made.signers[0].id;

    await getSignerLink({ signingRequestId: made.id, signerId, lookupToken: made.sender_lookup_token, baseUrl: BASE });

    const events = await db.select().from(auditEvents).where(eq(auditEvents.signingRequestId, made.id));
    expect(events.some((e) => e.eventType === "sender_viewed_sign_link" && e.signerId === signerId)).toBe(true);
  });

  it("returns unauthorized for a wrong lookup token", async () => {
    const made = await create();
    const result = await getSignerLink({
      signingRequestId: made.id,
      signerId: made.signers[0].id,
      lookupToken: "wrong-token",
      baseUrl: BASE,
    });
    expect(result).toEqual({ ok: false, reason: "unauthorized" });
  });

  it("returns not_found for an unknown signing request id", async () => {
    const made = await create();
    const result = await getSignerLink({
      signingRequestId: "00000000-0000-0000-0000-000000000000",
      signerId: made.signers[0].id,
      lookupToken: made.sender_lookup_token,
      baseUrl: BASE,
    });
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("returns not_found when the signer id does not belong to the signing request", async () => {
    const madeA = await create();
    const madeB = await create();
    const result = await getSignerLink({
      signingRequestId: madeA.id,
      signerId: madeB.signers[0].id,
      lookupToken: madeA.sender_lookup_token,
      baseUrl: BASE,
    });
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });
});
