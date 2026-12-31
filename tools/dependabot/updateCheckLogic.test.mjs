import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    actionMajorBumps,
    ageDays,
    breakingPart,
    isCheckedPath,
    majorBumps,
    nameFromLockKey,
    newLockVersions,
    verdict,
} from './updateCheckLogic.mjs';

const lock = (pkgs) => ({ packages: { '': { name: 'site' }, ...pkgs } });
const dep = (version) => ({ version, resolved: `https://registry.npmjs.org/x/-/x-${version}.tgz` });

test('nameFromLockKey handles nesting and scopes', () => {
    assert.equal(nameFromLockKey('node_modules/tar'), 'tar');
    assert.equal(nameFromLockKey('node_modules/a/node_modules/@b/c'), '@b/c');
    assert.equal(nameFromLockKey(''), null);
});

test('newLockVersions lists only versions the base did not have', () => {
    const base = lock({ 'node_modules/a': dep('1.0.0'), 'node_modules/b': dep('2.0.0') });
    const head = lock({
        'node_modules/a': dep('1.1.0'),
        'node_modules/b': dep('2.0.0'),
        'node_modules/x/node_modules/b': dep('2.0.0'), // same version, moved: not new
        'node_modules/c': dep('0.1.0'),
        'node_modules/ws': { version: '1.0.0', link: true },
    });
    assert.deepEqual(newLockVersions(base, head), [
        { name: 'a', version: '1.1.0' },
        { name: 'c', version: '0.1.0' },
    ]);
});

test('newLockVersions uses the real name of aliased packages', () => {
    const head = lock({ 'node_modules/alias': { ...dep('3.0.0'), name: 'real' } });
    assert.deepEqual(newLockVersions(lock({}), head), [{ name: 'real', version: '3.0.0' }]);
});

test('breakingPart follows semver, including 0.x', () => {
    assert.equal(breakingPart('2.4.1'), '2');
    assert.equal(breakingPart('0.3.9'), '0.3');
    assert.equal(breakingPart('0.0.4'), '0.0.4');
    assert.equal(breakingPart('nope'), null);
});

test('majorBumps only looks at direct dependencies', () => {
    const pkg = { dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^8.0.0', zero: '^0.2.0' } };
    const base = lock({ 'node_modules/react': dep('19.1.0'), 'node_modules/vite': dep('8.3.0'), 'node_modules/zero': dep('0.2.0'), 'node_modules/deep': dep('1.0.0') });
    const head = lock({ 'node_modules/react': dep('19.3.0'), 'node_modules/vite': dep('9.0.0'), 'node_modules/zero': dep('0.3.0'), 'node_modules/deep': dep('2.0.0') });
    assert.deepEqual(majorBumps(pkg, base, head), [
        { name: 'vite', from: '8.3.0', to: '9.0.0' },
        { name: 'zero', from: '0.2.0', to: '0.3.0' },
    ]);
});

test('actionMajorBumps compares major tags per action', () => {
    const before = 'steps:\n  - uses: actions/checkout@v7\n  - uses: actions/setup-node@v7\n  - uses: FirebaseExtended/action-hosting-deploy@v0\n';
    const after = 'steps:\n  - uses: actions/checkout@v8\n  - uses: actions/setup-node@v7.1.0\n  - uses: FirebaseExtended/action-hosting-deploy@v0\n';
    assert.deepEqual(actionMajorBumps(before, after), [{ name: 'actions/checkout', from: 'v7', to: 'v8' }]);
});

test('actionMajorBumps reads the version comment of pinned actions', () => {
    const pin = (sha, comment = '') => `steps:\n  - uses: a/b@${sha.repeat(40)}${comment}\n`;
    assert.deepEqual(actionMajorBumps(pin('1', ' # v7.0.1'), pin('2', ' # v7.2.0')), []);
    assert.deepEqual(actionMajorBumps(pin('1', ' # v7.0.1'), pin('2', ' # v8.0.0')), [{ name: 'a/b', from: 'v7.0.1', to: 'v8.0.0' }]);
    assert.equal(actionMajorBumps(pin('1', ' # v0.11.0'), pin('2', ' # v0.12.0')).length, 1); // 0.x: a minor can break
    assert.equal(actionMajorBumps(pin('1'), pin('2')).length, 1); // no comment: can't tell, so hold it
});

test('ageDays', () => {
    const now = Date.parse('2026-12-15T00:00:00Z');
    assert.equal(ageDays('2026-12-01T00:00:00Z', now), 14);
    assert.equal(ageDays(undefined, now), null);
});

test('isCheckedPath', () => {
    assert.ok(isCheckedPath('package-lock.json'));
    assert.ok(isCheckedPath('functions/package.json'));
    assert.ok(isCheckedPath('e2e/package-lock.json'));
    assert.ok(!isCheckedPath('e2e/tests/live.spec.ts'));
    assert.ok(isCheckedPath('.github/workflows/firebase-hosting-dev.yml'));
    assert.ok(!isCheckedPath('extras/log_processor/requirements.txt'));
    assert.ok(!isCheckedPath('.github/dependabot.yml'));
});

test('verdict merges only when nothing needs a look', () => {
    assert.deepEqual(verdict({}), { merge: true, reasons: [] });
    const v = verdict({ young: [{}], majors: [{}, {}], otherPaths: ['extras/x'] });
    assert.equal(v.merge, false);
    assert.equal(v.reasons.length, 3);
});
