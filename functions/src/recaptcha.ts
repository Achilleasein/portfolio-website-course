// Shared reCAPTCHA verification for the CV download and the contact form.
import { defineSecret } from "firebase-functions/params";

// reCAPTCHA v2 secret key (the server-side pair of the site key in src/recaptcha.ts).
// Set it once with: firebase functions:secrets:set RECAPTCHA_SECRET
export const recaptchaSecret = defineSecret("RECAPTCHA_SECRET");

// Sites the captcha may have been solved on. Google already rejects other
// domains for this key; checking again here guards against a misconfigured key.
const ALLOWED_HOSTNAMES = new Set([
  "example.com",
  "your-project-id.web.app",
  "your-project-id.firebaseapp.com",
  "localhost",
]);

export interface SiteVerifyResponse {
  success: boolean;
  hostname?: string;
  "error-codes"?: string[];
}

export async function verifyRecaptcha(token: string, remoteIp?: string): Promise<SiteVerifyResponse> {
  const body = new URLSearchParams({ secret: recaptchaSecret.value(), response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`);
  return (await res.json()) as SiteVerifyResponse;
}

/** A token counts only if Google accepted it and it was solved on our own site. */
export function isAccepted(result: SiteVerifyResponse, emulator = process.env.FUNCTIONS_EMULATOR === "true"): boolean {
  if (result.success !== true || !result.hostname) return false;
  // Google's public test keys report this hostname. Accepted only in the local emulator.
  if (emulator && result.hostname === "testkey.google.com") return true;
  return ALLOWED_HOSTNAMES.has(result.hostname);
}
