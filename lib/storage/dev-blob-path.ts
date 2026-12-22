import { statSync } from "node:fs";
import path from "node:path";

/** The local file for a blob key, or null when the store is remote, the key is not a plain key, or no file is there. */
export function devBlobPath(key: string[], root = path.join(process.cwd(), ".dev-blobs")): string | null {
  if (process.env.NODE_ENV === "production" || process.env.BLOB_READ_WRITE_TOKEN) return null;
  if (key.length === 0 || key.some((s) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s))) return null;
  const file = path.join(root, ...key);
  return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
}
