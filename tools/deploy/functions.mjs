#!/usr/bin/env node
// Deploys Cloud Functions by hand, checks the live site, and puts the previous
// version back if something is wrong. Changes the live project: ask the owner first.
//
//   npm run deploy:functions -- --dry-run            what would happen
//   npm run deploy:functions -- sendContact honeypot only these
//   npm run deploy:functions                         all of them
//   npm run deploy:functions -- --drill=rebuild recordHit   deploy, pretend the
//       checks failed, and go back for real (or --drill=switch). Needs a change
//       in the function, or there is nothing to go back from.
//
// Going back is a traffic switch when the previous revision can still start, and
// otherwise a rebuild from the source that was live, saved before the deploy.
// The switch takes seconds, but Google deletes images after a day, so it mostly
// works for a second deploy on the same day. The rebuild takes about 75 s.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import FIREBASE from '../../firebase.json' with { type: 'json' };
import { PROJECT } from './hosting.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const REGION = 'us-central1';
const ACCOUNT = 'owner@example.com'; // the account that owns the project
export const FUNCTIONS = ['adminStats', 'capBilling', 'downloadCv', 'honeypot', 'recordHit', 'sendContact'];

export function parseArgs(args) {
    const names = args.filter((a) => !a.startsWith('--'));
    const drill = args.find((a) => /^--drill=(rebuild|switch)$/.test(a));
    const unknown = [...names.filter((n) => !FUNCTIONS.includes(n)), ...args.filter((a) => a.startsWith('--') && a !== '--dry-run' && a !== drill)];
    if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Functions: ${FUNCTIONS.join(', ')}`);
    if (drill && !names.length) throw new Error('A drill needs the name of a function');
    return { names: names.length ? [...new Set(names)] : FUNCTIONS, dryRun: args.includes('--dry-run'), drill: drill?.split('=')[1] };
}

/** The revision that gets all the traffic, from "gcloud run services describe". */
export function servingRevision(service) {
    const all = service?.status?.traffic?.find((t) => t.percent === 100);
    if (!all?.revisionName) throw new Error(`${service?.metadata?.name ?? 'A function'} has no single revision with all the traffic`);
    return all.revisionName;
}

/** Whether the traffic is fixed on one revision instead of following the latest. */
export const isPinned = (service) => !service?.spec?.traffic?.some((t) => t.latestRevision && t.percent === 100);

/** Where the source of the live version is kept, from "gcloud functions describe". */
export function sourceUrl(fn) {
    const { bucket, object, generation } = fn?.buildConfig?.source?.storageSource ?? {};
    if (!bucket || !object || !generation) throw new Error(`${fn?.name ?? 'A function'} doesn't say where its source is`);
    return `gs://${bucket}/${object}#${generation}`;
}

/** The whole procedure, with its actions passed in so it can be tested. */
export async function deployWithRollback(names, { revision, save, deploy, check, pinned, restore, unpin, rebuild, log }) {
    const before = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await revision(n)])));
    log(`Serving now: ${Object.values(before).join(', ')}`);
    for (const n of names) await save(n); // stops here, with nothing changed, if there is no way back
    const deployed = await deploy(names);
    // After a switch back the traffic stays on that one revision, and a deploy that
    // says it succeeded would never reach anyone.
    if (deployed) for (const n of names) if (await pinned(n)) await unpin(n);
    if (deployed && (await check())) return 'deployed';

    log(deployed ? 'The checks failed. Going back.' : 'The deploy failed. Going back on whatever did change.');
    const stuck = [];
    for (const n of names) {
        try {
            if ((await revision(n)) === before[n]) continue;
            await restore(n, before[n]);
            if ((await revision(n)) === before[n]) continue;
            throw new Error('still on the new revision');
        } catch (err) {
            log(`${n}: ${before[n]} can't take over again (${err.message.split('\n')[0]}). Building the saved source instead.`);
        }
        try {
            await unpin(n); // a failed switch still points at the dead revision, and then no deploy works
            if (!(await rebuild(n))) throw new Error('the deploy failed');
        } catch (err) {
            stuck.push(n);
            log(`${n}: couldn't rebuild it either: ${err.message}`);
        }
    }
    if (stuck.length) return 'stuck';
    return (await check()) ? 'rolled back' : 'rolled back, still failing';
}

if (process.argv[1] === import.meta.filename) {
    const { names, dryRun, drill } = parseArgs(process.argv.slice(2));
    const gcloud = (args) => execFileSync('gcloud', [...args, '--project', PROJECT, '--account', ACCOUNT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    const run = (command, args, cwd = ROOT) => spawnSync(command, args, { cwd, stdio: 'inherit' }).status === 0;
    const firebaseDeploy = (only, cwd) => run(join(ROOT, 'node_modules/.bin/firebase'), ['deploy', '--only', only, '--project', PROJECT, '--non-interactive'], cwd);
    const service = (n) => JSON.parse(gcloud(['run', 'services', '--region', REGION, 'describe', n.toLowerCase(), '--format', 'json']));
    const revision = async (n) => servingRevision(service(n));
    const only = names.map((n) => `functions:${n}`).join(',');

    if (dryRun) {
        for (const n of names) console.log(`${n}: serving ${await revision(n)}`);
        console.log(`\nWould run: npx firebase deploy --only ${only}\nthen check https://example.com, and go back to the versions above if that fails.`);
        process.exit(0);
    }
    if (execFileSync('git', ['status', '--porcelain', 'functions', 'docs/OPERATIONS.md'], { cwd: ROOT, encoding: 'utf8' })) {
        console.error('functions/ has changes that are not committed. Commit them first, so what is live can be found in git.');
        process.exit(1);
    }
    if (!run('npm', ['run', '--silent', 'test:functions'])) process.exit(1);

    let pretended = false;
    const saved = mkdtempSync(join(tmpdir(), 'functions-before-'));
    const result = await deployWithRollback(names, {
        revision,
        save: async (n) => {
            // The zip has the compiled code, so it's deployed as it is, without a build step.
            const dir = join(saved, n, 'functions');
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(saved, n, 'firebase.json'), JSON.stringify({ functions: { source: 'functions', runtime: FIREBASE.functions.runtime } }));
            const url = sourceUrl(JSON.parse(gcloud(['functions', 'describe', n, '--region', REGION, '--format', 'json'])));
            gcloud(['storage', 'cp', url, `${dir}.zip`]);
            execFileSync('unzip', ['-q', `${dir}.zip`, '-d', dir]);
        },
        deploy: async () => {
            const ok = firebaseDeploy(only);
            pretended = !ok; // a deploy that really failed needs no pretending
            return ok;
        },
        check: async () => {
            const ok = run('node', ['tools/smoke-test.mjs', 'https://example.com']);
            if (!drill || pretended) return ok;
            pretended = true;
            console.log('\nDrill: pretending that failed.');
            return false;
        },
        pinned: async (n) => isPinned(service(n)),
        restore: async (n, rev) => {
            if (drill === 'rebuild') throw new Error('drill: as if its image was gone');
            gcloud(['run', 'services', 'update-traffic', n.toLowerCase(), '--region', REGION, `--to-revisions=${rev}=100`]);
        },
        unpin: async (n) => gcloud(['run', 'services', 'update-traffic', n.toLowerCase(), '--region', REGION, '--to-latest']),
        rebuild: async (n) => run('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], join(saved, n, 'functions')) && firebaseDeploy(`functions:${n}`, join(saved, n)),
        log: (t) => console.log(`\n${t}`),
    });
    if (result !== 'stuck') rmSync(saved, { recursive: true, force: true });
    console.log(`\nResult: ${result}.`);
    if (result === 'deployed') console.log('The checks only see refusals. Now try the function yourself (OPERATIONS.md, "Function accounts").');
    if (result === 'stuck') console.log(`The source that was live is in ${saved}.`);
    if (result.includes('still') || result === 'stuck') console.log('Next: check out the last good commit and deploy the function from there. Logs: Firebase console → Functions.');
    process.exit(result === 'deployed' ? 0 : 1);
}
