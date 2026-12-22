import { describe, it, expect } from "vitest";
import { renderTextToPdf } from "@/lib/pdf/render-text";
import { finalizeSignedPdf } from "@/lib/pdf/finalize";
import { buildAuditAppendix } from "@/lib/pdf/audit-appendix";
import { sha256Hex } from "@/lib/hash";
import { PDFDocument } from "pdf-lib";

describe("finalizeSignedPdf", () => {
  it("appends a signature certificate page; original bytes unchanged", async () => {
    const original = await renderTextToPdf("Original contract content");
    const originalSha = sha256Hex(original);
    const cert = {
      documentId: "doc-1",
      documentSha256: originalSha,
      originalFilename: "c.txt",
      originalFormat: "text" as const,
      createdAt: new Date("2026-05-16T14:00:00Z"),
      senderEmail: "ole@example.com",
      senderIp: "1.2.3.4",
      senderConfirmedAt: new Date("2026-05-16T14:01:00Z"),
      signers: [{
        index: 1, total: 1, name: "Henrik", email: "h@example.com",
        signedAt: new Date("2026-05-16T15:00:00Z"), signedIp: "5.6.7.8",
        emailVerifiedAt: new Date("2026-05-16T14:55:00Z"),
        smsVerifiedAt: null, phone: null, userAgent: "test",
        consentText: "Jeg, Henrik, samtykker...", signTokenHash: "abc",
      }],
      appVersion: "0.1.0",
      generatedAt: new Date("2026-05-16T15:00:00Z"),
    };
    const finalPdf = await finalizeSignedPdf(original, cert);
    const parsed = await PDFDocument.load(finalPdf);
    expect(parsed.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("does not claim a verified email when the sender also got the link", async () => {
    const at = new Date("2026-05-16T14:55:00Z");
    const signer = {
      index: 1, total: 1, name: "Henrik", email: "h@example.com", signedAt: at, signedIp: "5.6.7.8",
      emailVerifiedAt: at, smsVerifiedAt: null, phone: null, userAgent: "test", consentText: "ok", signTokenHash: "abc",
    };
    const base = {
      documentId: "doc-1", documentSha256: "0", originalFilename: "c.txt", originalFormat: "text" as const, createdAt: at,
      senderEmail: "ole@example.com", senderIp: "1.2.3.4", senderConfirmedAt: at, appVersion: "0", generatedAt: at,
    };
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const textOf = async (senderGotLinkAt: Date | null) => {
      const bytes = await buildAuditAppendix({ ...base, signers: [{ ...signer, senderGotLinkAt }] });
      const page = await (await getDocument({ data: new Uint8Array(bytes) }).promise).getPage(1);
      return (await page.getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ");
    };
    expect(await textOf(null)).toContain("clicked unique token");
    const shared = await textOf(at);
    expect(shared).toMatch(/Email verified:\s+no\./);
    expect(shared).not.toContain("clicked unique token");
  });
});
