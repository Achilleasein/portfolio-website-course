// The honeypot: decoys that look like a way into the site, to see whether AI
// agents and scanners try to use it. What each decoy says is in
// honeypotLogic.ts; how it works is in course lecture 6.
//
// It is harmless and cut off from everything real: it reads no data, the
// credential it hands out is fake, and a visitor who uses it is told so. It
// stores counts per day in stats_daily, like the page-view counter: no IP
// addresses, user agents or identifiers.
import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { RateLimiter } from "./contactValidation";
import { answerTrap, clientKind } from "./honeypotLogic";
import { countTrap } from "./stats";
import { dayKey } from "./statsLogic";

const perIp = new RateLimiter(30, 10 * 60 * 1000); // counted requests per IP per 10 minutes
const perDay = new RateLimiter(1000, 24 * 60 * 60 * 1000); // database writes a day in total
const DAY_MS = 24 * 60 * 60 * 1000;

export const honeypot = onRequest(
  {
    region: "us-central1",
    // Same hard cost ceiling as the other functions (docs/SETUP.md "Cost limits").
    // Its own function, so a scanner hammering it can't slow the real ones.
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1",
    memory: "256MiB",
    timeoutSeconds: 10,
  },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");

    const now = new Date();
    const answer = answerTrap({
      path: req.path,
      key: req.query.key,
      token: req.query.token,
      authorization: req.get("authorization"),
      day: dayKey(now),
      previousDay: dayKey(new Date(now.getTime() - DAY_MS)),
    });
    if (!answer) {
      res.status(404).send("Not Found");
      return;
    }

    // The deploy checks (tools/smoke-test.mjs) add ?smoke and aren't counted.
    if (req.query.smoke === undefined && perIp.allow(req.ip ?? "unknown") && perDay.allow("all")) {
      const client = clientKind(req.get("user-agent"));
      await countTrap(answer.stage, client, now);
      if (answer.stage === "used") logger.warn("honeypot: the fake credential was used", { client });
    }
    res.status(answer.status).type(`${answer.type}; charset=utf-8`).send(answer.body);
  },
);
