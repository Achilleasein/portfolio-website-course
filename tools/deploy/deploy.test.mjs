import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelState, client, retry } from './hosting.mjs';
import { FUNCTIONS, deployWithRollback, parseArgs, servingRevision } from './functions.mjs';

const wait = async () => {};
const list = (version, channel = 'live') => ({ result: { channels: [{ name: `projects/p/sites/s/channels/${channel}`, url: 'https://x.web.app', release: { version: { name: `sites/s/versions/${version}` } } }] } });

test('reads which version a channel serves', () => {
    assert.deepEqual(channelState(list('abc12345'), 'live'), { version: 'abc12345', url: 'https://example.com' });
    assert.deepEqual(channelState(list('abc12345', 'dev'), 'dev'), { version: 'abc12345', url: 'https://x.web.app' });
    assert.equal(channelState(list('abc12345'), 'dev'), null);
    assert.equal(channelState({}, 'live'), null);
});

test('tries again, then gives up', async () => {
    let n = 0;
    assert.equal(await retry(async () => (++n < 3 ? Promise.reject(new Error('x')) : n), { wait }), 3);
    await assert.rejects(retry(async () => Promise.reject(new Error('down')), { wait }), /down/);
});

/** A pretend Firebase CLI. */
function fake(start, { cloneWorks = true } = {}) {
    const calls = [];
    let now = start;
    const run = (_, args) => {
        calls.push(args[2]);
        if (args[2] === 'hosting:clone' && cloneWorks) now = args[3].split('@')[1];
        return args[2] === 'hosting:channel:list' ? JSON.stringify(list(now)) : '';
    };
    return { calls, hosting: client({ run }) };
}

test('a rollback is done only when the server says so', async () => {
    const good = fake('newversion');
    assert.equal((await good.hosting.rollback('live', 'oldversion', { wait })).version, 'oldversion');
    await assert.rejects(fake('newversion', { cloneWorks: false }).hosting.rollback('live', 'oldversion', { wait }), /serves newversion/);
});

test('nothing is released when the old version is already live', async () => {
    const same = fake('oldversion');
    await same.hosting.rollback('live', 'oldversion', { wait });
    assert.ok(!same.calls.includes('hosting:clone'));
});

test('a rollback needs a real version, and live is never deleted', async () => {
    await assert.rejects(fake('a').hosting.rollback('live', '', { wait }), /Not a version/);
    await assert.rejects(fake('a').hosting.rollback('live', '--force', { wait }), /Not a version/);
    await assert.rejects(fake('a').hosting.remove('live'), /Not deleting/);
});

// ---- Functions ----

function cloud({ deployOk = true, checks, restoreWorks = true, changed = ['a', 'b'] }) {
    const serving = { a: 'a-1', b: 'b-1' };
    const restored = [];
    return {
        serving,
        restored,
        actions: {
            revision: async (n) => serving[n],
            deploy: async () => {
                for (const n of changed) serving[n] = `${n}-2`;
                return deployOk;
            },
            check: async () => checks.shift(),
            restore: async (n, rev) => {
                restored.push(n);
                if (restoreWorks) serving[n] = rev;
            },
            log: () => {},
        },
    };
}

test('functions: a good deploy stays', async () => {
    const c = cloud({ checks: [true] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'deployed');
    assert.deepEqual(c.serving, { a: 'a-2', b: 'b-2' });
});

test('functions: failed checks bring every function back', async () => {
    const c = cloud({ checks: [false, true] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'rolled back');
    assert.deepEqual(c.serving, { a: 'a-1', b: 'b-1' });
});

test('functions: a half-finished deploy only undoes what changed', async () => {
    const c = cloud({ deployOk: false, checks: [true], changed: ['b'] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'rolled back');
    assert.deepEqual(c.restored, ['b']);
});

test('functions: says so when going back fails or does not help', async () => {
    assert.equal(await deployWithRollback(['a', 'b'], cloud({ checks: [false], restoreWorks: false }).actions), 'stuck');
    assert.equal(await deployWithRollback(['a', 'b'], cloud({ checks: [false, false] }).actions), 'rolled back, still failing');
});

test('functions: arguments', () => {
    assert.deepEqual(parseArgs([]), { names: FUNCTIONS, dryRun: false });
    assert.deepEqual(parseArgs(['--dry-run', 'honeypot', 'honeypot']), { names: ['honeypot'], dryRun: true });
    assert.throws(() => parseArgs(['honeypott']), /Unknown: honeypott/);
    assert.throws(() => parseArgs(['--dryrun']), /Unknown/);
});

test('functions: reads the serving revision', () => {
    assert.equal(servingRevision({ status: { traffic: [{ percent: 100, revisionName: 'x-2' }] } }), 'x-2');
    assert.throws(() => servingRevision({ status: { traffic: [{ percent: 50, revisionName: 'x-1' }] } }), /no single revision/);
});
