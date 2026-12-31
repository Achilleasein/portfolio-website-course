# Operations handbook

A placeholder. The dashboard shows this file under Handbook: write down here
what you'd want to know at 2 a.m. when something is broken.

## Quick links

| What | Where |
| --- | --- |
| Live site | https://example.com |
| Firebase console | https://console.firebase.google.com/ |

## When something breaks

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The CV download and the contact form fail for everyone | The billing cap fired | Re-link billing in the console |
| "Invalid domain for site key" | The page's domain isn't on the reCAPTCHA key | Add it to the key |
| Dashboard: "a sign-in lasts 12 hours" | The sign-in expired, as intended | Sign in again |

## Release

1. Work on `dev` and check the preview.
2. Open a pull request from `dev` to `main` and merge it with a merge commit.
3. If the functions changed: `npm run deploy:functions -- <name>`. It checks, and goes back if something fails.
