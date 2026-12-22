import { NextRequest, NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { devBlobPath } from "@/lib/storage/dev-blob-path";

export const runtime = "nodejs";

// Local development only: serves the files that lib/storage/blob.ts writes when no blob store is configured.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key } = await params;
  const filePath = devBlobPath(key);
  if (!filePath) return new NextResponse("not found", { status: 404 });
  const ctFile = devBlobPath([...key.slice(0, -1), key[key.length - 1] + ".content-type"]);
  const contentType = ctFile ? readFileSync(ctFile, "utf8") : "application/pdf";
  return new NextResponse(readFileSync(filePath), { headers: { "content-type": contentType } });
}
