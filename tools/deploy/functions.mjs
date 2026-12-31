#!/usr/bin/env node
// Deploys Cloud Functions by hand, checks the live site, and puts the previous
// version back if something is wrong. Changes the live project: ask the owner first.
//
//   npm run deploy:functions -- --dry-run            what would happen
//   npm run deploy:functions -- sendContact honeypot only these
//   npm run deploy:functions                         all of them
//
// Going back is a traffic switch: Cloud Run keeps the revision that was serving
// a minute ago. The next deploy sends traffic to its own new revision again.
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { PROJECT } from './hosting.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const REGION = 'us-central1';
const ACCOUNT = 'owner@example.com'; // the account that owns the project
export const FUNCTIONS = ['adminStats', 'capBilling', 'downloadCv', 'honeypot', 'recordHit', 'sendContact'];

export function parseArgs(args) {
    const names = args.filter((a) => !a.startsWith('--'));
    const unknown = [...names.filter((n) => !FUNCTIONS.includes(n)), ...args.filter((a) => a.startsWith('--') && a !== '--dry-run')];
    if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Functions: ${FUNCTIONS.join(', ')}`);
    return { names: names.length ? [...new Set(names)] : FUNCTIONS, dryRun: args.includes('--dry-run') };
}

/** The revision that gets all the traffic, from "gcloud run services describe". */
export function servingRevision(service) {
    const all = service?.status?.traffic?.find((t) => t.percent === 100);
    if (!all?.revisionName) throw new Error(`${service?.metadata?.name ?? 'A function'} has no single revision with all the traffic`);
    return all.revisionName;
}

/** The whole procedure, with its actions passed in so it can be tested. */
export async function deployWithRollback(names, { revision, deploy, check, restore, log }) {
    const before = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await revision(n)])));
    log(`Serving now: ${Object.values(before).join(', ')}`);
    const deployed = await deploy(names);
    if (deployed && (await check())) return 'deployed';

    log(deployed ? 'The checks failed. Going back.' : 'The deploy failed. Going back on whatever did change.');
    const stuck = [];
    for (const n of names) {
        try {
            if ((await revision(n)) !== before[n]) await restore(n, before[n]);
            if ((await revision(n)) !== before[n]) throw new Error('still on the new revision');
        } catch (err) {
            stuck.push(n);
            log(`${n}: couldn't go back to ${before[n]}: ${err.message}`);
        }
    }
    if (stuck.length) return 'stuck';
    return (await check()) ? 'rolled back' : 'rolled back, still failing';
}

if (process.argv[1] === import.meta.filename) {
    const { names, dryRun } = parseArgs(process.argv.slice(2));
    const gcloud = (args) => execFileSync('gcloud', ['run', 'services', ...args, '--region', REGION, '--project', PROJECT, '--account', ACCOUNT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    const run = (command, args) => spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' }).status === 0;
    const revision = async (n) => servingRevision(JSON.parse(gcloud(['describe', n.toLowerCase(), '--format', 'json'])));
    const only = names.map((n) => `functions:${n}`).join(',');

    if (dryRun) {
        for (const n of names) console.log(`${n}: serving ${await revision(n)}`);
        console.log(`\nWould run: npx firebase deploy --only ${only}\nthen check https://example.com, and go back to the revisions above if that fails.`);
        process.exit(0);
    }
    if (execFileSync('git', ['status', '--porcelain', 'functions', 'docs/OPERATIONS.md'], { cwd: ROOT, encoding: 'utf8' })) {
        console.error('functions/ has changes that are not committed. Commit them first, so what is live can be found in git.');
        process.exit(1);
    }
    if (!run('npm', ['run', '--silent', 'test:functions'])) process.exit(1);

    const result = await deployWithRollback(names, {
        revision,
        deploy: async () => run('npx', ['--no-install', 'firebase', 'deploy', '--only', only, '--project', PROJECT, '--non-interactive']),
        check: async () => run('node', ['tools/smoke-test.mjs', 'https://example.com']),
        restore: async (n, rev) => gcloud(['update-traffic', n.toLowerCase(), `--to-revisions=${rev}=100`]),
        log: (t) => console.log(`\n${t}`),
    });
    console.log(`\nResult: ${result}.`);
    if (result === 'deployed') console.log('The checks only see refusals. Now try the function yourself (OPERATIONS.md, "Function accounts").');
    if (result.includes('still') || result === 'stuck') console.log('Next: check out the last good commit and deploy the function from there. Logs: Firebase console → Functions.');
    process.exit(result === 'deployed' ? 0 : 1);
}
