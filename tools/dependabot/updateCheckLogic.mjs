// Pure logic for tools/dependabot/check-update.mjs: what a Dependabot PR
// changes in the lock files and workflows, and whether it can be merged
// without review. No I/O here, so it can be unit-tested
// (updateCheckLogic.test.mjs).

export const MIN_AGE_DAYS = 14; // the two-week rule (docs/ARCHITECTURE.md)

/** Package name for a `packages` key such as "node_modules/a/node_modules/@b/c". */
export function nameFromLockKey(key) {
    const i = key.lastIndexOf('node_modules/');
    return i < 0 ? null : key.slice(i + 'node_modules/'.length);
}

/** Every name@version that is in the head lock file but wasn't in the base one. */
export function newLockVersions(baseLock, headLock) {
    const seen = new Set();
    for (const [key, p] of Object.entries(baseLock?.packages ?? {})) {
        const name = p.name ?? nameFromLockKey(key);
        if (name && p.version) seen.add(`${name}@${p.version}`);
    }
    const added = new Map();
    for (const [key, p] of Object.entries(headLock?.packages ?? {})) {
        if (p.link || !p.version || !p.resolved) continue; // workspace links, the root
        const name = p.name ?? nameFromLockKey(key);
        if (!name) continue;
        const id = `${name}@${p.version}`;
        if (!seen.has(id)) added.set(id, { name, version: p.version });
    }
    return [...added.values()];
}

/** The part of a version that signals a breaking change: 2.x -> "2", 0.3.x -> "0.3". */
export function breakingPart(version) {
    const m = String(version).match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
    if (!m) return null;
    const [, major, minor = '0', patch = '0'] = m;
    if (major !== '0') return major;
    if (minor !== '0') return `0.${minor}`;
    return `0.0.${patch}`;
}

/** Direct dependencies whose installed version moves to a new major. */
export function majorBumps(headPkg, baseLock, headLock) {
    const direct = Object.keys({ ...headPkg?.dependencies, ...headPkg?.devDependencies });
    const out = [];
    for (const name of direct) {
        const from = baseLock?.packages?.[`node_modules/${name}`]?.version;
        const to = headLock?.packages?.[`node_modules/${name}`]?.version;
        if (from && to && breakingPart(from) !== breakingPart(to)) out.push({ name, from, to });
    }
    return out;
}

/**
 * Versions of the actions in one workflow file, for `uses: owner/action@v7`
 * and for actions pinned to a commit, `uses: owner/action@<sha> # v7.0.1`.
 * A pinned action without a version comment gets its commit as version, so
 * any change to it is held for review.
 */
export function actionVersions(workflowText) {
    const out = {};
    const uses = /uses:\s*['"]?([\w.-]+\/[\w./-]+)@(?:([0-9a-f]{40})['"]?(?:[ \t]*#[ \t]*v?(\d[\d.]*))?|v?(\d[\d.]*))/g;
    for (const [, name, sha, comment, tag] of String(workflowText).matchAll(uses)) out[name] = comment ?? tag ?? sha;
    return out;
}

const actionBreakingPart = (v) => (/^[0-9a-f]{40}$/.test(v) ? v : breakingPart(v));

/** Actions that move to a new major version between two versions of a workflow file. */
export function actionMajorBumps(baseText, headText) {
    const from = actionVersions(baseText);
    const to = actionVersions(headText);
    return Object.keys(to)
        .filter((a) => from[a] && actionBreakingPart(from[a]) !== actionBreakingPart(to[a]))
        .map((a) => ({ name: a, from: `v${from[a]}`, to: `v${to[a]}` }));
}

/** Age in days of a version, from npm's `time` map; null when unknown. */
export function ageDays(published, now) {
    const t = Date.parse(published ?? '');
    return Number.isNaN(t) ? null : (now - t) / 86_400_000;
}

/**
 * The verdict. `young` lists versions under MIN_AGE_DAYS (or of unknown
 * age), `majors` the major bumps, `otherPaths` changed files outside what
 * CI checks. Anything in them means a person should look first.
 */
export function verdict({ young = [], majors = [], otherPaths = [] }) {
    const reasons = [];
    if (young.length) reasons.push(`${young.length} new version(s) younger than ${MIN_AGE_DAYS} days`);
    if (majors.length) reasons.push(`${majors.length} major update(s)`);
    if (otherPaths.length) reasons.push(`changes outside the site, functions and workflows: ${otherPaths.join(', ')}`);
    return { merge: reasons.length === 0, reasons };
}

/** Files CI checks. Anything else in a Dependabot PR (e.g. extras/) waits for review. */
export function isCheckedPath(path) {
    return /^(package\.json|package-lock\.json|(functions|e2e)\/package(-lock)?\.json|\.github\/workflows\/[^/]+\.ya?ml)$/.test(path);
}
