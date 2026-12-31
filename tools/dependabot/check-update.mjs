#!/usr/bin/env node
// Decides whether a Dependabot PR can be merged into dev without review.
// Run by the dependabot_merge job in firebase-hosting-pull-request.yml,
// after the usual checks (typecheck, build, function tests) have passed.
//
//   node tools/dependabot/check-update.mjs [--base <git-ref>]
//
// It compares the PR (the working tree) with the base (default HEAD^1, the
// base side of the PR's merge commit) and holds the PR for review when:
//   - any package version new to a lock file is under 14 days old. The
//     Dependabot cooldown only checks the packages it bumps, not everything
//     they pull in (docs/ARCHITECTURE.md);
//   - a direct dependency or a GitHub Action moves to a new major version;
//   - the PR changes files CI doesn't check (e.g. extras/).
//
// Writes merge=true|false to $GITHUB_OUTPUT and a Markdown report to
// $RUNNER_TEMP/update-check.md (or stdout). Needs no npm packages.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    actionMajorBumps,
    ageDays,
    isCheckedPath,
    majorBumps,
    MIN_AGE_DAYS,
    newLockVersions,
    verdict,
} from './updateCheckLogic.mjs';

const argBase = process.argv.indexOf('--base');
const base = argBase > 0 ? process.argv[argBase + 1] : 'HEAD^1';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

const atBase = (path) => {
    try {
        return git('show', `${base}:${path}`);
    } catch {
        return null; // the file is new
    }
};
const atHead = (path) => {
    try {
        return readFileSync(path, 'utf8');
    } catch {
        return null;
    }
};
const json = (text) => (text ? JSON.parse(text) : null);

const changed = git('diff', '--name-only', base, '--').split('\n').filter(Boolean);
const otherPaths = changed.filter((p) => !isCheckedPath(p));

// Lock files: new versions and major bumps.
const young = [];
const majors = [];
const now = Date.now();
const timesCache = new Map();
async function publishTimes(name) {
    if (!timesCache.has(name)) {
        const url = `https://registry.npmjs.org/${name.replace('/', '%2f')}`;
        timesCache.set(
            name,
            fetch(url, { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json().then((d) => d.time ?? {}) : {})),
        );
    }
    return timesCache.get(name);
}

for (const dir of ['', 'functions/', 'e2e/']) {
    const lockPath = `${dir}package-lock.json`;
    if (!changed.includes(lockPath)) continue;
    const baseLock = json(atBase(lockPath));
    const headLock = json(atHead(lockPath));
    majors.push(...majorBumps(json(atHead(`${dir}package.json`)), baseLock, headLock).map((m) => ({ ...m, where: lockPath })));
    const added = newLockVersions(baseLock, headLock);
    // A few at a time, to be gentle with the registry.
    for (let i = 0; i < added.length; i += 8) {
        await Promise.all(
            added.slice(i, i + 8).map(async ({ name, version }) => {
                const published = (await publishTimes(name))[version];
                const age = ageDays(published, now);
                if (age === null || age < MIN_AGE_DAYS) young.push({ name, version, age, where: lockPath });
            }),
        );
    }
}

// Workflows: major bumps of actions.
for (const path of changed.filter((p) => p.startsWith('.github/workflows/'))) {
    majors.push(...actionMajorBumps(atBase(path) ?? '', atHead(path) ?? '').map((m) => ({ ...m, where: path })));
}

const result = verdict({ young, majors, otherPaths });

const lines = [];
if (result.merge) {
    lines.push('**Update check passed.** Every new version is at least 14 days old and nothing moves a major version, so this merges into `dev`.');
} else {
    lines.push('**Left for review.** The checks passed, but this PR needs a look before merging:', '');
    for (const r of result.reasons) lines.push(`- ${r}`);
    if (young.length) {
        lines.push('', '| Package | Version | Age | Lock file |', '| --- | --- | --- | --- |');
        for (const y of young) lines.push(`| ${y.name} | ${y.version} | ${y.age === null ? 'unknown' : `${y.age.toFixed(1)} days`} | ${y.where} |`);
    }
    if (majors.length) {
        lines.push('', '| Major update | From | To | In |', '| --- | --- | --- | --- |');
        for (const m of majors) lines.push(`| ${m.name} | ${m.from} | ${m.to} | ${m.where} |`);
    }
    lines.push('', 'Merge it by hand once it looks fine, or wait for next Sunday’s run.');
}
const report = lines.join('\n') + '\n';

if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `merge=${result.merge}\n`);
if (process.env.RUNNER_TEMP) writeFileSync(join(process.env.RUNNER_TEMP, 'update-check.md'), report);
process.stdout.write(report);
