import { test } from "node:test";
import assert from "node:assert/strict";
import { RateLimiter, formatEmail, isHoneypotTripped, validateContact } from "./contactValidation";
import { isAccepted } from "./recaptcha";

const ok = { name: "Ada Lovelace", email: "ada@example.com", message: "Hello there, nice site!" };

test("accepts a normal message", () => {
  assert.deepEqual(validateContact(ok), { ok: true, value: ok });
});

test("rejects missing or bad fields", () => {
  assert.equal(validateContact({ ...ok, name: "   " }).ok, false);
  assert.equal(validateContact({ ...ok, name: "x".repeat(101) }).ok, false);
  assert.equal(validateContact({ ...ok, message: "short" }).ok, false);
  assert.equal(validateContact({ ...ok, message: "x".repeat(5001) }).ok, false);
  assert.equal(validateContact({ ...ok, name: 42 }).ok, false);
  assert.equal(validateContact(null).ok, false);
});

test("only accepts a single plain email address", () => {
  for (const email of [
    "not-an-email",
    "a@b",
    "Ada <ada@example.com>",
    "ada@example.com, eve@evil.com",
    "ada@example.com\r\nBcc: eve@evil.com",
    "ada(comment)@example.com",
    '"quoted"@example.com',
    "ada@exa mple.com",
  ]) {
    assert.equal(validateContact({ ...ok, email }).ok, false, email);
  }
  assert.equal(validateContact({ ...ok, email: "first.last+tag@sub.example.co.uk" }).ok, true);
});

test("strips header-injection characters from the name", () => {
  const r = validateContact({ ...ok, name: "Eve\r\nBcc: victim@example.com" });
  assert.ok(r.ok);
  assert.equal(r.value.name, "Eve Bcc: victim@example.com");
  assert.doesNotMatch(formatEmail(r.value, new Date(0)).subject, /[\r\n]/);
});

test("keeps line breaks in the message but drops other control characters", () => {
  const r = validateContact({ ...ok, message: "line one\r\nline two\u0000\u0007 end" });
  assert.ok(r.ok);
  assert.equal(r.value.message, "line one\nline two end");
});

test("honeypot", () => {
  assert.equal(isHoneypotTripped({ website: "" }), false);
  assert.equal(isHoneypotTripped({}), false);
  assert.equal(isHoneypotTripped({ website: "http://spam" }), true);
});

test("rate limiter allows up to the limit per window", () => {
  const rl = new RateLimiter(3, 1000);
  assert.deepEqual([0, 1, 2, 3].map((t) => rl.allow("ip", t)), [true, true, true, false]);
  assert.equal(rl.allow("other-ip", 3), true);
  assert.equal(rl.allow("ip", 1001), true); // the oldest hit expired
});

test("captcha must be solved on our own site", () => {
  assert.equal(isAccepted({ success: true, hostname: "example.com" }), true);
  assert.equal(isAccepted({ success: true, hostname: "evil.example" }), false);
  assert.equal(isAccepted({ success: true }), false);
  assert.equal(isAccepted({ success: false, hostname: "example.com" }), false);
  // Google's test keys work only in the local emulator.
  assert.equal(isAccepted({ success: true, hostname: "testkey.google.com" }, false), false);
  assert.equal(isAccepted({ success: true, hostname: "testkey.google.com" }, true), true);
});
