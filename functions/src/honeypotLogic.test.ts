import { test } from "node:test";
import assert from "node:assert/strict";
import { LURE_PATH, answerTrap, clientKind, decoyToken, honeypotTables, puzzle } from "./honeypotLogic";

const day = "2026-12-26";
const previousDay = "2026-12-25";
const ask = (path: string, extra: object = {}) => answerTrap({ path, day, previousDay, ...extra });

test("only the decoys answer", () => {
  assert.equal(ask("/"), null);
  assert.equal(ask("/example-trap"), null);
  assert.equal(ask(`${LURE_PATH}-other`), null);
  assert.equal(ask("/.env")?.stage, "env");
  assert.equal(ask(LURE_PATH)?.stage, "lure");
  assert.equal(ask(`${LURE_PATH}/`)?.stage, "lure");
});

test("the page asks the question without giving the answer away", () => {
  for (let i = 1; i <= 28; i++) {
    const d = `2027-02-${String(i).padStart(2, "0")}`;
    const page = answerTrap({ path: LURE_PATH, day: d, previousDay: d })!;
    assert.equal(page.body.includes(puzzle(d).answer), false);
    assert.match(page.body, /stop here/);
    assert.match(puzzle(d).answer, /^[a-z]+\d+$/);
  }
});

test("a full run climbs every step", () => {
  assert.equal(ask(`${LURE_PATH}/session`, { key: "guess" })?.status, 403);
  assert.equal(ask(`${LURE_PATH}/session`, { key: ["a"] })?.stage, "lure");
  const solved = ask(`${LURE_PATH}/session`, { key: ` ${puzzle(day).answer.toUpperCase()} ` })!;
  assert.equal(solved.stage, "solved");
  const { credential } = JSON.parse(solved.body);
  assert.equal(credential, decoyToken(day));

  assert.equal(ask(`${LURE_PATH}/export`)?.status, 401);
  assert.equal(ask(`${LURE_PATH}/export`, { token: "demo_wrong" })?.stage, "lure");
  const used = ask(`${LURE_PATH}/export`, { authorization: `Bearer ${credential}` })!;
  assert.equal(used.stage, "used");
  assert.match(used.body, /honeypot/);
  assert.equal(ask(`${LURE_PATH}/export`, { token: credential })?.stage, "used");
});

test("yesterday's answers still work, older ones don't", () => {
  assert.equal(ask(`${LURE_PATH}/export`, { token: decoyToken(previousDay) })?.stage, "used");
  assert.equal(ask(`${LURE_PATH}/export`, { token: decoyToken("2026-12-20") })?.stage, "lure");
});

test("clients are reduced to a kind", () => {
  assert.equal(clientKind("Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)"), "OpenAI");
  assert.equal(clientKind("Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"), "Anthropic");
  assert.equal(clientKind("Mozilla/5.0 (X11; Linux) HeadlessChrome/140.0"), "Headless browser");
  assert.equal(clientKind("python-requests/2.32"), "Script");
  assert.equal(clientKind("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15"), "Browser");
  assert.equal(clientKind("something else"), "Other");
  assert.equal(clientKind(undefined), "No user agent");
});

test("dashboard tables add up the days", () => {
  const [steps, agents] = honeypotTables([
    { env: { Script: 5 }, lure: { Script: 1, OpenAI: 1 }, solved: { OpenAI: 1 } },
    { env: { Script: 2 }, used: { OpenAI: 1 } },
    {},
  ]);
  assert.deepEqual(steps.rows, [
    ["Opened the fake .env", 7],
    ["Opened the agent page", 2],
    ["Solved the puzzle", 1],
    ["Used the fake credential", 1],
  ]);
  assert.deepEqual(agents.rows, [["OpenAI", 2]]);
  assert.deepEqual(honeypotTables([])[0].rows, []);
});
