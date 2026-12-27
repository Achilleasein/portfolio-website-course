// POST /api/contact: sends a message from the contact form to the owner.
//
// Security layers, in order:
//   1. Size and method checks, and a honeypot field bots fill in.
//   2. reCAPTCHA, verified with Google and checked against our own hostnames.
//   3. Rate limits per IP and overall, so even a captcha-solving bot can only
//      send a handful of emails.
//   4. Strict validation: control characters are stripped, so nothing can
//      inject email headers.
//   5. Mail only ever goes to my own address. The visitor's address is used
//      only as a structured Reply-To, never as a recipient.
//   6. Plain-text email only, so no HTML from visitors is ever rendered.
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import nodemailer, { type Transporter } from "nodemailer";
import { isAccepted, recaptchaSecret, verifyRecaptcha } from "./recaptcha";
import { RateLimiter, formatEmail, isHoneypotTripped, validateContact } from "./contactValidation";
import { countEvent } from "./stats";

// Gmail App Password for MAILBOX (not the account password). Set it once with:
//   firebase functions:secrets:set GMAIL_APP_PASSWORD
const gmailAppPassword = defineSecret("GMAIL_APP_PASSWORD");

// Sends from and to the same mailbox, so the code can't be used to email anyone else.
const MAILBOX = "owner@example.com";

const MAX_BODY_BYTES = 16 * 1024;
const perIp = new RateLimiter(3, 10 * 60 * 1000); // 3 messages per IP per 10 minutes
const overall = new RateLimiter(20, 24 * 60 * 60 * 1000); // 20 messages per day in total

// In the local emulator, print the email instead of sending it.
const EMULATOR = process.env.FUNCTIONS_EMULATOR === "true";

let transporter: Transporter | undefined;
function getTransporter() {
  if (EMULATOR) {
    transporter ??= nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    return transporter;
  }
  transporter ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    // Google shows App Passwords as "abcd efgh ijkl mnop"; SMTP needs them without spaces.
    auth: { user: MAILBOX, pass: gmailAppPassword.value().replace(/\s+/g, "") },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    // We never send files or URLs, so don't let message content read them.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return transporter;
}

export const sendContact = onRequest(
  {
    region: "us-central1",
    secrets: [recaptchaSecret, gmailAppPassword],
    // Same hard cost ceiling as downloadCv (see docs/SETUP.md "Cost limits").
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1",
    memory: "256MiB",
    timeoutSeconds: 30, // SMTP can take a few seconds
  },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");

    if (req.method !== "POST") {
      res.set("Allow", "POST").status(405).send("Method Not Allowed");
      return;
    }
    if (!req.is("application/json")) {
      res.status(415).json({ error: "json-required" });
      return;
    }
    if ((req.rawBody?.length ?? 0) > MAX_BODY_BYTES) {
      res.status(413).json({ error: "too-large" });
      return;
    }

    // Pretend it worked, so bots don't learn to skip the field.
    if (isHoneypotTripped(req.body)) {
      logger.info("contact: honeypot tripped");
      res.status(200).json({ ok: true });
      return;
    }

    const token = typeof req.body?.token === "string" ? req.body.token : "";
    if (!token || token.length > 4096) {
      res.status(400).json({ error: "missing-token" });
      return;
    }

    const parsed = validateContact(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    try {
      const result = await verifyRecaptcha(token, req.ip);
      if (!isAccepted(result)) {
        logger.warn("contact: reCAPTCHA rejected", { errors: result["error-codes"], hostname: result.hostname });
        res.status(403).json({ error: "captcha-failed" });
        return;
      }
    } catch (err) {
      logger.error("contact: reCAPTCHA verification request failed", err);
      res.status(502).json({ error: "verification-unavailable" });
      return;
    }

    // Counted only after the captcha passed, so failed attempts don't use up the limits.
    if (!perIp.allow(req.ip ?? "unknown") || !overall.allow("all")) {
      logger.warn("contact: rate limited");
      res.status(429).json({ error: "rate-limited" });
      return;
    }

    const { subject, text } = formatEmail(parsed.value, new Date());
    try {
      const info = await getTransporter().sendMail({
        from: { name: "example.com contact form", address: MAILBOX },
        to: MAILBOX,
        // Structured address: never parsed from free text.
        replyTo: { name: parsed.value.name, address: parsed.value.email },
        subject,
        text,
      });
      if (EMULATOR) logger.info("contact (emulator, not sent):\n" + String((info as { message?: Buffer }).message ?? ""));
    } catch (err) {
      logger.error("contact: sending failed", err);
      res.status(502).json({ error: "send-failed" });
      return;
    }

    logger.info("contact: message sent");
    res.status(200).json({ ok: true });
    await countEvent("contactMessages");
  },
);
