import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { isAccepted, recaptchaSecret, verifyRecaptcha, type SiteVerifyResponse } from "./recaptcha";
import { CV_OBJECT, CvSource, fetchStorageBytes, fetchStorageMeta } from "./cvSource";

// Billing kill switch (see capBilling.ts).
export { capBilling } from "./capBilling";
// Contact form (see contact.ts).
export { sendContact } from "./contact";
// Page-view counter and the private dashboard's API (see stats.ts).
export { recordHit, adminStats } from "./stats";
// Decoys for AI agents and scanners (see honeypot.ts).
export { honeypot } from "./honeypot";
import { countEvent } from "./stats";

// The CV comes from the private Storage bucket that your-cv-repo uploads to (see
// cvSource.ts). The copy bundled with the function is the fallback. Neither
// has a public URL.
const CV_FALLBACK_PATH = join(__dirname, "..", "private", "Your_Name_CV.pdf");
const readFallback = () => readFileSync(CV_FALLBACK_PATH);
const cvSource = new CvSource(
  process.env.FUNCTIONS_EMULATOR === "true"
    ? // No metadata server in the emulator: always use the bundled copy.
      { fetchMeta: async () => null, fetchBytes: fetchStorageBytes, readFallback, warn: logger.warn }
    : { fetchMeta: fetchStorageMeta, fetchBytes: fetchStorageBytes, readFallback, warn: logger.warn },
);

/**
 * POST /api/cv  { "token": "<grecaptcha response>" }
 * Returns the CV PDF only if the reCAPTCHA token is valid.
 * Exposed on the site domain through the rewrite in firebase.json.
 */
export const downloadCv = onRequest(
  {
    region: "us-central1",
    secrets: [recaptchaSecret],
    // Hard cost ceiling (see docs/SETUP.md "Cost limits"): a single, smallest-size
    // instance that handles one request at a time. Even if a bot hammers the
    // endpoint, throughput (and therefore compute + request charges) is
    // bounded to a few requests per second.
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1", // fractional CPU matching the memory size (~0.167 vCPU)
    // 128MiB is too small: Node 22 + firebase-functions exceeds it at runtime.
    memory: "256MiB",
    // reCAPTCHA check + Storage metadata (+ download when the CV changed).
    timeoutSeconds: 20,
  },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");

    if (req.method !== "POST") {
      res.set("Allow", "POST").status(405).send("Method Not Allowed");
      return;
    }

    const token = typeof req.body?.token === "string" ? req.body.token : "";
    if (!token || token.length > 4096) {
      res.status(400).json({ error: "missing-token" });
      return;
    }

    let result: SiteVerifyResponse;
    try {
      result = await verifyRecaptcha(token, req.ip);
    } catch (err) {
      logger.error("reCAPTCHA verification request failed", err);
      res.status(502).json({ error: "verification-unavailable" });
      return;
    }

    if (!isAccepted(result)) {
      logger.warn("reCAPTCHA rejected", { errors: result["error-codes"], hostname: result.hostname });
      res.status(403).json({ error: "captcha-failed" });
      return;
    }

    const cv = await cvSource.get();
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `attachment; filename="${CV_OBJECT}"`);
    res.set("X-CV-Source", cv.source);
    res.status(200).send(cv.data);
    await countEvent("cvDownloads");
  },
);
