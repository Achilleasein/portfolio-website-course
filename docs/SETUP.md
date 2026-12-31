# Make it a real site

Everything here is optional for following the lectures.

## 1. Replace the placeholders

Search the repository for each of these:

| Placeholder | Replace with |
| --- | --- |
| `Your Name`, `Your Job Title`, `Your_Name_CV.pdf` | You |
| `example.com` | Your domain |
| `your-project-id`, `000000000000`, `YOUR_APP_ID`, `YOUR_FIREBASE_API_KEY` | Firebase console → Project settings → Your apps |
| `owner@example.com` | The Google account that may open the dashboard |
| `YOUR_RECAPTCHA_SITE_KEY` | A reCAPTCHA v2 checkbox key |
| `your-github-user`, `your-repo`, `your-profile` | Your accounts |

`example.com` also appears in tests as a sample address; `npm run
test:functions` tells you if a replacement broke one. The email and phone in
`src/components/Contact.tsx` are encoded; the file says how. Pages and
projects are in `src/content/` and `src/components/Projects.tsx`.

The Firebase web key and the reCAPTCHA site key are public by design. The
secrets below are not: they never go into the repository.

## 2. Create the Firebase project

1. Create a project on the Blaze plan, a Firestore database and a web app.
2. Turn on Authentication → Google. Sign in to the dashboard once, then turn
   off Authentication → Settings → User actions → "Enable create (sign-up)".
3. Store the secrets. Each command asks for the value without showing it:

```sh
npx firebase login
npx firebase functions:secrets:set RECAPTCHA_SECRET
npx firebase functions:secrets:set GMAIL_APP_PASSWORD
npx firebase functions:secrets:set GITHUB_DASHBOARD_TOKEN   # read-only, this repository only
```

4. Deploy the backend first. Hosting refuses a route to a function that
   doesn't exist yet:

```sh
npm --prefix functions install
npx firebase deploy --only firestore:rules,functions
npm run build && npx firebase deploy --only hosting
```

From then on use `npm run deploy:functions`, which can go back. It needs the
`gcloud` tool, and your account in `tools/deploy/functions.mjs`.

The functions deploy needs the `billing-cap` topic and service account from
"Cost limits" below.

## 3. Deploy from GitHub

`npx firebase init hosting:github` creates the deploy key as a GitHub secret.
Name it as in `.github/workflows/`, then set the repository variable
`DEPLOY_ENABLED` to `true`. Until then the deploy jobs are skipped. Create a
`dev` branch, and rename `.github/dependabot.example.yml` to `dependabot.yml`.

## Cost limits

Blaze has no spending cap of its own, so there are two:

1. Every function runs as one small instance, one request at a time.
2. A budget publishes to the Pub/Sub topic `billing-cap`, and `capBilling`
   unlinks billing when the month's cost reaches it. Budget data lags by
   hours, so it can go slightly over.

```sh
P=your-project-id; BA=<billing-account-id>
gcloud services enable cloudbilling.googleapis.com billingbudgets.googleapis.com pubsub.googleapis.com --project $P
gcloud pubsub topics create billing-cap --project $P
gcloud iam service-accounts create billing-cap --project $P
gcloud projects add-iam-policy-binding $P --role=roles/billing.projectManager \
  --member=serviceAccount:billing-cap@$P.iam.gserviceaccount.com
gcloud billing budgets create --billing-account=$BA --display-name="Hard cap" --budget-amount=5USD \
  --filter-projects=projects/$P --threshold-rule=percent=1.0 \
  --notifications-rule-pubsub-topic=projects/$P/topics/billing-cap
```

## Test everything locally

The Firebase emulators run the whole site without touching a real project.
They need Java. For the captcha, use the test keys from Google's
[reCAPTCHA FAQ](https://developers.google.com/recaptcha/docs/faq).

```sh
echo "STATS_SITE_ORIGIN=http://127.0.0.1:5002" > functions/.env.local
printf 'RECAPTCHA_SECRET=<test secret>\nGMAIL_APP_PASSWORD=x\nGITHUB_DASHBOARD_TOKEN=x\n' > functions/.secret.local
VITE_COUNT_LOCALHOST=1 VITE_AUTH_EMULATOR=http://127.0.0.1:9099 VITE_RECAPTCHA_SITE_KEY=<test site key> npm run build
npx firebase emulators:start --only auth,firestore,functions,hosting   # http://127.0.0.1:5002
```

Both files are git-ignored. Remove them before `npm run check`, which brings its own.
Contact form emails are printed instead of sent.
The dashboard's CSP blocks the sign-in emulator, so test the dashboard in a
browser that ignores the CSP (Playwright's `bypassCSP`).
