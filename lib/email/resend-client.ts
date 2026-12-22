import { Resend } from "resend";
import { render } from "@react-email/components";
import type { ReactElement } from "react";
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

// A bare address shows as "no-reply" in the inbox. Give it a name, unless the
// setting already has one.
export function withDisplayName(address: string): string {
  return address.includes("<") ? address : `esign <${address}>`;
}

const FROM = withDisplayName(process.env.RESEND_FROM_ADDRESS ?? "no-reply@localhost");

function devMode() {
  return !process.env.RESEND_API_KEY;
}

export type SendEmailResult = { ok: true; id: string } | { ok: false; error: string };

// The Resend SDK does not throw when the API refuses a mail. It resolves with
// { data: null, error }. Read that answer here, so that no caller can record a
// refused mail as sent.
export function toSendResult(res: {
  data: { id: string } | null;
  error: { name?: string; message?: string } | null;
}): SendEmailResult {
  if (res.error) return { ok: false, error: `${res.error.name ?? "error"}: ${res.error.message ?? "unknown"}` };
  if (!res.data?.id) return { ok: false, error: "error: no id in the provider answer" };
  return { ok: true, id: res.data.id };
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  react: ReactElement;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer }[];
}): Promise<SendEmailResult> {
  const html = await render(opts.react);
  if (devMode()) {
    const dir = path.join(process.cwd(), ".dev-mail");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const safeTo = opts.to.replace(/[^a-z0-9@._-]/gi, "_");
    const file = path.join(dir, `${stamp}-${safeTo}.html`);
    writeFileSync(file, html);
    const attachmentInfo = opts.attachments?.length
      ? ` | ATTACHMENTS: ${opts.attachments.map((a) => a.filename).join(", ")}`
      : "";
    console.warn(`[dev-mail] TO: ${opts.to} | SUBJECT: ${opts.subject} | FILE: ${file}${attachmentInfo}`);
    return { ok: true, id: "dev-mode" };
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  let result: SendEmailResult;
  try {
    result = toSendResult(await resend.emails.send({
      from: FROM,
      to: opts.to,
      subject: opts.subject,
      html,
      replyTo: opts.replyTo,
      attachments: opts.attachments,
    }));
  } catch (e) {
    result = { ok: false, error: `exception: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!result.ok) console.error(`[mail] send failed | TO: ${opts.to} | SUBJECT: ${opts.subject} | ${result.error}`);
  return result;
}
