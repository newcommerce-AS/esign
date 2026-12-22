import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { devBlobPath } from "@/lib/storage/dev-blob-path";

describe("devBlobPath", () => {
  let base: string, root: string;
  beforeEach(() => {
    base = mkdtempSync(path.join(tmpdir(), "esign-"));
    root = path.join(base, "blobs");
    mkdirSync(path.join(root, "id"), { recursive: true });
    writeFileSync(path.join(root, "id", "rendered.pdf"), "x");
    writeFileSync(path.join(base, "outside.txt"), "x");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); rmSync(base, { recursive: true }); });

  it("finds a stored file", () => expect(devBlobPath(["id", "rendered.pdf"], root)).toBe(path.join(root, "id", "rendered.pdf")));
  it("accepts plain keys only", () => {
    for (const k of [["..", "outside.txt"], ["../outside.txt"], ["id/rendered.pdf"], [""], []]) expect(devBlobPath(k, root)).toBeNull();
  });
  it("is off in production", () => { vi.stubEnv("NODE_ENV", "production"); expect(devBlobPath(["id", "rendered.pdf"], root)).toBeNull(); });
  it("is off with a remote store", () => { vi.stubEnv("BLOB_READ_WRITE_TOKEN", "t"); expect(devBlobPath(["id", "rendered.pdf"], root)).toBeNull(); });
});
