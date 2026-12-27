// Pure validation and formatting for the contact form (unit-tested in
// contactValidation.test.ts). Nothing here touches the network.

export const LIMITS = {
  name: 100,
  email: 254,
  messageMin: 10,
  messageMax: 5000,
} as const;

export interface ContactMessage {
  name: string;
  email: string;
  message: string;
}

export type ValidationResult =
  | { ok: true; value: ContactMessage }
  | { ok: false; error: string };

// Control characters, except tab and newline in the message body. Removing CR
// as well means user input can never start a new header line. U+2028/U+2029
// are the Unicode line and paragraph separators.
const CONTROL_SINGLE_LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const CONTROL_MULTI_LINE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g;

// Deliberately strict: one plain address, no display names, comments, quotes,
// or address lists. It is only ever used as a structured Reply-To address.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function validateContact(body: unknown): ValidationResult {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = str(b.name).replace(CONTROL_SINGLE_LINE, " ").replace(/\s+/g, " ").trim();
  const email = str(b.email).trim();
  const message = str(b.message).replace(/\r\n?/g, "\n").replace(CONTROL_MULTI_LINE, "").trim();

  if (!name) return { ok: false, error: "name-required" };
  if (name.length > LIMITS.name) return { ok: false, error: "name-too-long" };
  if (!email || email.length > LIMITS.email || !EMAIL.test(email)) return { ok: false, error: "email-invalid" };
  if (message.length < LIMITS.messageMin) return { ok: false, error: "message-too-short" };
  if (message.length > LIMITS.messageMax) return { ok: false, error: "message-too-long" };

  return { ok: true, value: { name, email, message } };
}

/** Bots fill in every field, including the hidden one people never see. */
export function isHoneypotTripped(body: unknown): boolean {
  const v = (body as Record<string, unknown> | null)?.website;
  return typeof v === "string" && v.trim() !== "";
}

export function formatEmail(m: ContactMessage, receivedAt: Date) {
  const shortName = m.name.length > 60 ? `${m.name.slice(0, 60)}…` : m.name;
  return {
    subject: `New message from ${shortName} via example.com`,
    text: [
      `Name:  ${m.name}`,
      `Email: ${m.email}`,
      `Sent:  ${receivedAt.toISOString()}`,
      "",
      m.message,
      "",
      "--",
      "Sent from the contact form on example.com. Reply to this email to answer.",
    ].join("\n"),
  };
}

/**
 * Fixed-window counters kept in memory. The function runs as a single instance
 * (maxInstances: 1), so this sees every request until that instance is
 * recycled, which is good enough on top of the captcha.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(private readonly limit: number, private readonly windowMs: number) {}

  /** Records a hit for `key` and reports whether it is still within the limit. */
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 1000) this.prune(now);
    return true;
  }

  private prune(now: number) {
    for (const [k, times] of this.hits) {
      if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
    }
  }
}
