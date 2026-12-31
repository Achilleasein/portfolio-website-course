#!/usr/bin/env node
// Proves that the rollback works, on a throwaway preview channel. The live site
// and the dev preview aren't touched.
//
//   npm run build && node tools/deploy/rollback-drill.mjs
//
//   1. deploys the good build: the checks must pass
//   2. deploys the same build with a script that crashes: the checks must fail
//   3. rolls back the way a release does: the checks must pass again
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { client } from './hosting.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const CHANNEL = 'rollback-drill';
const good = client({ cwd: ROOT });

/** The checks a release has to pass. */
function checks(url, { build } = {}) {
    const run = (command, args, env) =>
        new Promise((done) => {
            let out = '';
            const p = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env } });
            p.stdout.on('data', (d) => (out += d));
            p.stderr.on('data', (d) => (out += d));
            p.on('close', (code) => done({ ok: code === 0, out }));
        });
    return Promise.all([
        run('node', ['tools/smoke-test.mjs', url, ...(build ? ['--build', build] : [])]),
        run('npm', ['--prefix', 'e2e', 'run', 'test:live', '--silent', '--', '--project=desktop', '--retries=0'], { BASE_URL: url }),
    ]);
}
const verdict = (r) => (r.ok ? 'pass' : 'FAIL');

const broken = mkdtempSync(join(tmpdir(), 'broken-site-'));
let failed = false;
const expect = (what, ok, details) => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`);
    if (!ok) {
        failed = true;
        console.log(details.slice(-3000));
    }
};

try {
    console.log('1. A good version');
    const first = await good.deploy(CHANNEL, '1h');
    let [html, browser] = await checks(first.url, { build: 'build' });
    expect(`version ${first.version} passes`, html.ok && browser.ok, html.out + browser.out);

    console.log('2. A broken version: every file is there, but the script crashes');
    for (const f of ['firebase.json', '.firebaserc', 'build']) cpSync(join(ROOT, f), join(broken, f), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(broken, 'node_modules')); // the CLI
    const script = readdirSync(join(broken, 'build/assets')).find((f) => /^index-.*\.js$/.test(f));
    writeFileSync(join(broken, 'build/assets', script), `throw new Error("rollback drill");${readFileSync(join(broken, 'build/assets', script), 'utf8')}`);
    const second = await client({ cwd: broken }).deploy(CHANNEL, '1h');
    [html, browser] = await checks(second.url);
    console.log(`        reading the HTML: ${verdict(html)}; running it in a browser: ${verdict(browser)}`);
    expect(`version ${second.version} is refused`, second.version !== first.version && !browser.ok, browser.out);

    console.log('3. The rollback');
    const start = Date.now();
    const back = await good.rollback(CHANNEL, first.version);
    expect(`version ${back.version} is back after ${Math.round((Date.now() - start) / 1000)} s`, back.version === first.version, '');
    [html, browser] = await checks(back.url, { build: 'build' });
    expect('and passes again', html.ok && browser.ok, html.out + browser.out);
} finally {
    rmSync(broken, { recursive: true, force: true });
    await good.remove(CHANNEL).catch((e) => console.log(`Couldn't delete the ${CHANNEL} channel (it expires within the hour): ${e.message}`));
}
console.log(failed ? '\nThe rollback does NOT work as expected.' : '\nThe rollback works.');
process.exit(failed ? 1 : 0);
