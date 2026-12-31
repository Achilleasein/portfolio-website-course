#!/usr/bin/env node
// Runs e2e/emulator/*.test.mjs inside the Firebase emulators (auth, database,
// functions, hosting). Needs Java 21 or newer, a build and the functions'
// packages. The project is called demo-site: names starting with "demo-" can't
// reach a real project.
//
//   npm run build && npm run test:emulators
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
// Test values only. The captcha pair is Google's public test key.
const FILES = {
    'functions/.env.local': 'STATS_SITE_ORIGIN=http://127.0.0.1:5002\n',
    'functions/.secret.local': 'RECAPTCHA_SECRET=6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe\nGMAIL_APP_PASSWORD=dummy\nGITHUB_DASHBOARD_TOKEN=dummy\n',
};

if (!existsSync(join(ROOT, 'build/index.html'))) {
    console.error('No build/ yet: run "npm run build" first.');
    process.exit(1);
}

const made = [];
const cleanUp = () => made.splice(0).forEach((f) => rmSync(f, { force: true }));
process.on('exit', cleanUp);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));

// Files that are already there are someone's own setup, and may hold real
// tokens: leave them alone, and don't run with them.
for (const f of Object.keys(FILES)) {
    if (existsSync(join(ROOT, f))) {
        console.error(`${f} exists. Move it away first: these tests must run with test values.`);
        process.exit(1);
    }
}
for (const [f, text] of Object.entries(FILES)) {
    writeFileSync(join(ROOT, f), text, { mode: 0o600 });
    made.push(join(ROOT, f));
}

const run = (command, args) => spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' }).status ?? 1;
const status =
    run('npm', ['--prefix', 'functions', 'run', 'build', '--silent']) ||
    run('npx', ['firebase', 'emulators:exec', '--only', 'auth,firestore,functions,hosting', '--project', 'demo-site', 'node --test --test-timeout=60000 "e2e/emulator/*.test.mjs"']);
process.exitCode = status;
