import "server-only";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

export async function outreachCsv() {
  const path = process.env.OUTREACH_CSV;
  if (path) return readFile(path, "utf8");
  const encoded = process.env.OUTREACH_CSV_GZIP;
  if (!encoded) return null;
  return gunzipSync(Buffer.from(encoded, "base64")).toString("utf8");
}
