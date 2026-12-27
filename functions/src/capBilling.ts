import { onMessagePublished } from "firebase-functions/v2/pubsub";
import { logger } from "firebase-functions";

/*
 * Billing kill switch.
 *
 * A Cloud Billing budget publishes its status to the `billing-cap` Pub/Sub
 * topic several times a day. When the actual cost for the period reaches the
 * budget amount, this function unlinks billing from the project. The project
 * then falls back to the free Spark plan: Hosting keeps serving within Spark
 * quotas, and paid services (the downloadCv function) stop until billing is
 * re-linked in the console.
 *
 * Setup (topic, budget, IAM) is documented in the docs/SETUP.md under "Cost limits".
 */

export const BILLING_CAP_TOPIC = "billing-cap";

/** Shape of a Cloud Billing budget notification (the fields we use). */
export interface BudgetNotification {
  budgetDisplayName?: string;
  costAmount: number;
  budgetAmount: number;
  currencyCode?: string;
  costIntervalStart?: string;
}

/** Pure decision logic, unit-tested in capBilling.test.ts. */
export function shouldDisableBilling(n: BudgetNotification): boolean {
  if (!Number.isFinite(n.costAmount) || !Number.isFinite(n.budgetAmount)) return false;
  if (n.budgetAmount <= 0) return false;
  return n.costAmount >= n.budgetAmount;
}

export function parseNotification(json: unknown): BudgetNotification | undefined {
  if (!json || typeof json !== "object") return undefined;
  const o = json as Record<string, unknown>;
  const costAmount = Number(o.costAmount);
  const budgetAmount = Number(o.budgetAmount);
  if (!Number.isFinite(costAmount) || !Number.isFinite(budgetAmount)) return undefined;
  return {
    budgetDisplayName: typeof o.budgetDisplayName === "string" ? o.budgetDisplayName : undefined,
    costAmount,
    budgetAmount,
    currencyCode: typeof o.currencyCode === "string" ? o.currencyCode : undefined,
    costIntervalStart: typeof o.costIntervalStart === "string" ? o.costIntervalStart : undefined,
  };
}

function projectId(): string {
  const id =
    process.env.GCLOUD_PROJECT ??
    process.env.GOOGLE_CLOUD_PROJECT ??
    (process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG).projectId : undefined);
  if (!id) throw new Error("Cannot determine project id");
  return id;
}

/** Access token for the function's service account, from the metadata server. */
async function accessToken(): Promise<string> {
  const res = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" } },
  );
  if (!res.ok) throw new Error(`metadata token HTTP ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function billingApi(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const token = await accessToken();
  const res = await fetch(`https://cloudbilling.googleapis.com/v1/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Cloud Billing ${init.method ?? "GET"} ${path}: HTTP ${res.status} ${JSON.stringify(body)}`);
  return body;
}

export const capBilling = onMessagePublished(
  {
    topic: BILLING_CAP_TOPIC,
    region: "us-central1",
    // Dedicated service account that only has Project Billing Manager on this project.
    serviceAccount: "billing-cap@your-project-id.iam.gserviceaccount.com",
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1",
    memory: "256MiB",
    timeoutSeconds: 30,
    // Retry if the Billing API call fails, so a transient error can't leave billing on.
    retry: true,
  },
  async (event) => {
    const n = parseNotification(event.data.message.json);
    if (!n) {
      logger.warn("Ignoring malformed budget notification", { data: event.data.message.data });
      return;
    }

    const project = projectId();
    const status = { ...n, project };

    if (!shouldDisableBilling(n)) {
      logger.info("Budget OK, billing stays enabled", status);
      return;
    }

    // Skip if already disabled. Reading may need more than the minimal role,
    // so a failed read is not fatal: we unlink anyway (unlinking is idempotent).
    try {
      const info = await billingApi(`projects/${project}/billingInfo`);
      if (info.billingEnabled !== true) {
        logger.info("Budget exceeded, billing already disabled", status);
        return;
      }
    } catch (err) {
      logger.warn("Could not read billing status, unlinking anyway", { err: String(err) });
    }

    logger.warn("Budget exceeded: disabling billing for the project", status);
    await billingApi(`projects/${project}/billingInfo`, {
      method: "PUT",
      body: JSON.stringify({ billingAccountName: "" }),
    });
    logger.warn("Billing disabled. Re-link the billing account in the console to re-enable.", status);
  },
);
