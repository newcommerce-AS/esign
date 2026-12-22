import { describe, it, expect, beforeAll, vi } from "vitest";

// The Resend SDK does not throw when the API refuses a mail: it resolves with
// { data: null, error }. These tests prove that esign reads that answer, and
// that an invite the provider refused is recorded as email_failed, not as
// email_sent.

vi.mock("@/lib/email/resend-client", async (orig) => {
  const actual = await orig<typeof import("@/lib/email/resend-client")>();
  return {
    ...actual,
    sendEmail: vi.fn(async (opts: { to: string }) =>
      opts.to.startsWith("refused@")
        ? { ok: false as const, error: "validation_error: recipient is on the suppression list" }
        : { ok: true as const, id: `resend-${opts.to}` },
    ),
  };
});

import { toSendResult, withDisplayName, sendEmail } from "@/lib/email/resend-client";
import { db, initDb } from "@/lib/db/client";
import { signingRequests } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createSigningRequest } from "@/lib/services/create-request";
import { confirmSender } from "@/lib/services/confirm-sender";
import { getInviteEmailStatus } from "@/lib/services/invite-email-status";

async function confirmTokenOf(id: string) {
  const [r] = await db.select().from(signingRequests).where(eq(signingRequests.id, id));
  return r.senderConfirmToken;
}

const BASE = "http://localhost:3000";

beforeAll(async () => {
  await initDb();
});

describe("toSendResult", () => {
  it("reports the provider id when Resend accepts the mail", () => {
    expect(toSendResult({ data: { id: "abc" }, error: null })).toEqual({ ok: true, id: "abc" });
  });

  it("reports a failure when Resend answers with an error", () => {
    const r = toSendResult({ data: null, error: { name: "rate_limit_exceeded", message: "Too many requests" } });
    expect(r).toEqual({ ok: false, error: "rate_limit_exceeded: Too many requests" });
  });

  it("reports a failure when Resend answers with neither data nor error", () => {
    expect(toSendResult({ data: null, error: null }).ok).toBe(false);
  });
});

describe("confirmSender invite mail", () => {
  it("records email_failed for a refused invite and still sends the other invites", async () => {
    const made = await createSigningRequest(
      {
        sender_email: "ole@newcommerce.no",
        sender_name: undefined,
        document: { filename: "Avtale.txt", format: "text", content_base64: Buffer.from("Innhold").toString("base64") },
        signers: [
          { name: "Ole", email: "ole@newcommerce.no" },
          { name: "Refused", email: "refused@example.com" },
        ],
        expires_in_days: 30,
        webhook_url: undefined,
        metadata: undefined,
      },
      "0.0.0.0",
      BASE,
    );
    const token = await confirmTokenOf(made.id);

    const c = await confirmSender(token, BASE);
    expect(c.ok).toBe(true);

    const status = await getInviteEmailStatus(made.id);
    const ole = made.signers.find((s) => s.email === "ole@newcommerce.no")!;
    const refused = made.signers.find((s) => s.email === "refused@example.com")!;
    expect(status.get(ole.id)).toMatchObject({ status: "sent", provider_id: "resend-ole@newcommerce.no", error: null });
    expect(status.get(refused.id)).toMatchObject({ status: "failed", provider_id: null, error: "validation_error: recipient is on the suppression list" });
  });
});

describe("createSigningRequest confirm mail", () => {
  const input = (sender_email: string) => ({
    sender_email,
    sender_name: undefined,
    document: { filename: "Avtale.txt", format: "text" as const, content_base64: Buffer.from("Innhold").toString("base64") },
    signers: [{ name: "Kari", email: "kari@example.com" }],
    expires_in_days: 30,
    webhook_url: undefined,
    metadata: undefined,
  });

  it("does not give the confirm link or token to the caller", async () => {
    const made = await createSigningRequest(input("ole@newcommerce.no"), "0.0.0.0", BASE);
    expect(JSON.stringify(made)).not.toContain(await confirmTokenOf(made.id));
  });

  it("removes the request and fails when the confirm mail is refused", async () => {
    await expect(createSigningRequest(input("refused@example.org"), "0.0.0.0", BASE)).rejects.toThrow("CONFIRM_MAIL_FAILED");
    const rows = await db.select().from(signingRequests).where(eq(signingRequests.senderEmail, "refused@example.org"));
    expect(rows).toHaveLength(0);
  });

  it("lets a signer answer the invite to the sender", async () => {
    const made = await createSigningRequest(input("ole@newcommerce.no"), "0.0.0.0", BASE);
    vi.mocked(sendEmail).mockClear();
    await confirmSender(await confirmTokenOf(made.id), BASE);
    expect(vi.mocked(sendEmail).mock.calls[0][0]).toMatchObject({ to: "kari@example.com", replyTo: "ole@newcommerce.no" });
  });
});

describe("withDisplayName", () => {
  it("names a bare address and keeps a name that is there", () => {
    expect(withDisplayName("no-reply@example.com")).toBe("esign <no-reply@example.com>");
    expect(withDisplayName("Acme <a@example.com>")).toBe("Acme <a@example.com>");
  });
});
