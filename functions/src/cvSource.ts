// Where downloadCv gets the PDF from.
//
// The CV lives in the private your-github-user/your-cv-repo repository. On every push
// its workflow hashes the PDF and, when the SHA-256 differs from the stored one,
// uploads it to a private Cloud Storage bucket with the hash in the object's
// metadata (see docs/ARCHITECTURE.md). Here we:
//   1. ask the bucket for the object's metadata (generation + sha256) on every
//      download, which is cheap;
//   2. download the bytes only when that differs from what's cached in memory;
//   3. check the bytes against the sha256 and that they really are a PDF.
// The copy bundled with the function is only a fallback until the first upload,
// or if Storage is unreachable and nothing is cached yet.

import { createHash } from "node:crypto";

export const CV_BUCKET = "your-project-id-cv";
export const CV_OBJECT = "Your_Name_CV.pdf";
const MAX_BYTES = 10 * 1024 * 1024;

export interface CvObjectMeta {
  generation: string;
  sha256?: string;
}

export interface CvSourceDeps {
  /** Object metadata, or null if the object doesn't exist (yet). */
  fetchMeta(): Promise<CvObjectMeta | null>;
  /** The bytes of that exact generation. */
  fetchBytes(generation: string): Promise<Buffer>;
  /** The PDF bundled with the function. */
  readFallback(): Buffer;
  warn(message: string, details?: unknown): void;
}

export interface CvFile {
  data: Buffer;
  source: "storage" | "bundled";
}

export const sha256Hex = (data: Buffer) => createHash("sha256").update(data).digest("hex");

export function isPdf(data: Buffer): boolean {
  return data.length > 4 && data.subarray(0, 5).toString("latin1") === "%PDF-";
}

export class CvSource {
  private cached?: { generation: string; data: Buffer };
  private fallback?: Buffer;

  constructor(private readonly deps: CvSourceDeps) {}

  async get(): Promise<CvFile> {
    let meta: CvObjectMeta | null;
    try {
      meta = await this.deps.fetchMeta();
    } catch (err) {
      // Storage hiccup: serve the last good copy rather than failing.
      this.deps.warn("CV metadata lookup failed", err);
      return this.cached ? { data: this.cached.data, source: "storage" } : this.bundled();
    }

    if (!meta) return this.bundled();
    if (this.cached?.generation === meta.generation) return { data: this.cached.data, source: "storage" };

    try {
      const data = await this.deps.fetchBytes(meta.generation);
      if (data.length > MAX_BYTES) throw new Error(`CV is too large (${data.length} bytes)`);
      if (!isPdf(data)) throw new Error("CV in Storage is not a PDF");
      if (meta.sha256 && sha256Hex(data) !== meta.sha256.toLowerCase()) {
        throw new Error("CV in Storage does not match its sha256");
      }
      this.cached = { generation: meta.generation, data };
      return { data, source: "storage" };
    } catch (err) {
      this.deps.warn("CV download from Storage failed", err);
      return this.cached ? { data: this.cached.data, source: "storage" } : this.bundled();
    }
  }

  private bundled(): CvFile {
    this.fallback ??= this.deps.readFallback();
    return { data: this.fallback, source: "bundled" };
  }
}

// ---- Cloud Storage JSON API over fetch (no extra dependencies) ----

let token: { value: string; expiresAt: number } | undefined;

/** Access token for the function's service account, from the metadata server. */
async function accessToken(): Promise<string> {
  if (token && Date.now() < token.expiresAt) return token.value;
  const res = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(3000) },
  );
  if (!res.ok) throw new Error(`metadata token HTTP ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  // Refresh a minute before it expires.
  token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
  return token.value;
}

const objectUrl = `https://storage.googleapis.com/storage/v1/b/${CV_BUCKET}/o/${encodeURIComponent(CV_OBJECT)}`;

async function gcs(url: string): Promise<Response> {
  return fetch(url, {
    headers: { Authorization: `Bearer ${await accessToken()}` },
    signal: AbortSignal.timeout(5000),
  });
}

export async function fetchStorageMeta(): Promise<CvObjectMeta | null> {
  const res = await gcs(`${objectUrl}?fields=generation,metadata`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Storage metadata HTTP ${res.status}`);
  const body = (await res.json()) as { generation: string; metadata?: Record<string, string> };
  return { generation: body.generation, sha256: body.metadata?.sha256 };
}

export async function fetchStorageBytes(generation: string): Promise<Buffer> {
  const res = await gcs(`${objectUrl}?alt=media&generation=${encodeURIComponent(generation)}`);
  if (!res.ok) throw new Error(`Storage download HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
