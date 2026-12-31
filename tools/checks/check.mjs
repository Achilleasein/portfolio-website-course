#!/usr/bin/env node
// Everything that must pass before a push. The same steps run in GitHub
// (.github/workflows/checks.yml), so green here means green there.
//
//   npm run check         about a minute: everything but the slow browsers
//   npm run check:quick   seconds, without browsers or emulators
//   npm run check:full    adds Safari and Firefox
//
// Steps that don't depend on each other run at the same time. All of them run
// even if one fails, so one round shows everything that's wrong.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const level = process.argv.includes('--quick') ? 'quick' : process.argv.includes('--full') ? 'full' : 'normal';
const colour = (n, t) => (process.stdout.isTTY ? `\x1b[${n}m${t}\x1b[0m` : t);

const results = [];
function step(name, command) {
    const start = Date.now();
    return new Promise((done) => {
        let output = '';
        const child = spawn(command, { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
        const add = (d) => (output += d);
        child.stdout.on('data', add);
        child.stderr.on('data', add);
        child.on('close', (code) => {
            const seconds = ((Date.now() - start) / 1000).toFixed(1);
            const ok = code === 0;
            results.push({ name, ok, output });
            console.log(`  ${ok ? colour(32, 'ok  ') : colour(31, 'FAIL')}  ${name} (${seconds} s)`);
            done(ok);
        });
    });
}

if (!existsSync(join(ROOT, 'functions/node_modules'))) {
    console.error('Install the packages first: npm ci && npm --prefix functions ci && npm --prefix e2e ci');
    process.exit(1);
}
if (level !== 'quick' && !existsSync(join(ROOT, 'e2e/node_modules'))) {
    console.error('Install the browser tests first: npm run setup:e2e');
    process.exit(1);
}

console.log(`Checking (${level})…`);
const started = Date.now();
const [, , , , , built] = await Promise.all([
    step('Types: site', 'npm run --silent typecheck'),
    step('Functions: types and unit tests', 'npm run --silent test:functions'),
    step('Tools and values that must agree', 'npm run --silent test:tools'),
    step('No secrets in the files', 'node tools/checks/secrets.mjs'),
    step('No known holes in what visitors or functions run', 'npm run --silent audit:shipped'),
    step('Build', 'npm run --silent build'),
]);
if (built) {
    await step('The finished build', 'node tools/checks/check-build.mjs');
    // One after the other: both use the hosting emulator's port.
    if (level !== 'quick') {
        await step('Functions, database and sign-in (emulators)', 'node tools/checks/emulators.mjs');
        await step(
            level === 'full' ? 'Browsers: Chrome, Safari, Firefox' : 'Browser: Chrome, desktop and phone',
            `npm --prefix e2e test --silent -- ${level === 'full' ? '' : '--project=desktop --project=phone'}`,
        );
    }
} else console.log('  skipped: everything that needs the build');

const failed = results.filter((r) => !r.ok);
for (const f of failed) console.log(`\n${colour(31, `── ${f.name} ──`)}\n${f.output.trim().split('\n').slice(-80).join('\n')}`);
console.log(`\n${failed.length ? colour(31, `${failed.length} of ${results.length} failed`) : colour(32, `All ${results.length} passed`)} in ${Math.round((Date.now() - started) / 1000)} s.`);
process.exit(failed.length ? 1 : 0);
