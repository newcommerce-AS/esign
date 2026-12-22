import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../../lib/db/client";
import { signingRequests, signers } from "../../lib/db/schema";
import { eq } from "drizzle-orm";

export async function getConfirmTokenForRequest(id: string) {
  const [r] = await db.select().from(signingRequests).where(eq(signingRequests.id, id));
  return r.senderConfirmToken;
}
export async function getSignTokensForRequest(id: string) {
  const rows = await db.select().from(signers).where(eq(signers.signingRequestId, id));
  return rows.map((r) => ({ id: r.id, signToken: r.signToken, email: r.email, name: r.name }));
}

// The confirm link is only in the mail to the sender. A server without
// RESEND_API_KEY writes its mails to .dev-mail, so read the token there. This
// needs no database access. Use a sender address that no other test uses.
export function confirmTokenFromDevMail(senderEmail: string): string {
  const dir = path.join(process.cwd(), ".dev-mail");
  const safeTo = senderEmail.replace(/[^a-z0-9@._-]/gi, "_");
  const file = readdirSync(dir).filter((f) => f.endsWith(`-${safeTo}.html`)).sort().pop();
  const token = file && readFileSync(path.join(dir, file), "utf8").match(/\/confirm\/([\w-]+)/)?.[1];
  if (!token) throw new Error(`no confirm mail for ${senderEmail} in ${dir}`);
  return token;
}
