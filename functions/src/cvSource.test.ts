import { test } from "node:test";
import assert from "node:assert/strict";
import { CvSource, sha256Hex, type CvObjectMeta } from "./cvSource";

const pdf = (text: string) => Buffer.from(`%PDF-1.7\n${text}`);
const BUNDLED = pdf("bundled");

function source(opts: { meta: () => Promise<CvObjectMeta | null>; bytes?: Record<string, Buffer> }) {
  const calls = { meta: 0, bytes: [] as string[], warnings: 0 };
  const s = new CvSource({
    fetchMeta: async () => {
      calls.meta++;
      return opts.meta();
    },
    fetchBytes: async (g) => {
      calls.bytes.push(g);
      const b = opts.bytes?.[g];
      if (!b) throw new Error("no such generation");
      return b;
    },
    readFallback: () => BUNDLED,
    warn: () => {
      calls.warnings++;
    },
  });
  return { s, calls };
}

test("serves the bundled copy until the first upload", async () => {
  const { s } = source({ meta: async () => null });
  assert.deepEqual(await s.get(), { data: BUNDLED, source: "bundled" });
});

test("downloads once, then serves from memory while the hash is unchanged", async () => {
  const v1 = pdf("v1");
  const { s, calls } = source({ meta: async () => ({ generation: "1", sha256: sha256Hex(v1) }), bytes: { "1": v1 } });
  assert.equal((await s.get()).data, v1);
  assert.equal((await s.get()).data, v1);
  assert.equal(calls.meta, 2);
  assert.deepEqual(calls.bytes, ["1"]);
});

test("picks up a new upload on the next download", async () => {
  const v1 = pdf("v1");
  const v2 = pdf("v2");
  let meta: CvObjectMeta = { generation: "1", sha256: sha256Hex(v1) };
  const { s, calls } = source({ meta: async () => meta, bytes: { "1": v1, "2": v2 } });
  assert.equal((await s.get()).data, v1);
  meta = { generation: "2", sha256: sha256Hex(v2) };
  assert.equal((await s.get()).data, v2);
  assert.deepEqual(calls.bytes, ["1", "2"]);
});

test("rejects bytes that don't match the sha256 or aren't a PDF", async () => {
  const good = pdf("good");
  for (const [bad, sha] of [
    [pdf("tampered"), sha256Hex(good)],
    [Buffer.from("<html>not a pdf</html>"), undefined],
  ] as const) {
    const { s, calls } = source({ meta: async () => ({ generation: "9", sha256: sha }), bytes: { "9": bad } });
    assert.deepEqual(await s.get(), { data: BUNDLED, source: "bundled" });
    assert.equal(calls.warnings, 1);
  }
});

test("keeps serving the last good copy when Storage fails", async () => {
  const v1 = pdf("v1");
  let fail = false;
  const { s } = source({
    meta: async () => {
      if (fail) throw new Error("503");
      return { generation: "1", sha256: sha256Hex(v1) };
    },
    bytes: { "1": v1 },
  });
  assert.equal((await s.get()).data, v1);
  fail = true;
  assert.deepEqual(await s.get(), { data: v1, source: "storage" });
});
