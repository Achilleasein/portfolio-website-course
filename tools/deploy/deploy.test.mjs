import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelState, client, retry } from './hosting.mjs';
import { FUNCTIONS, deployWithRollback, isPinned, parseArgs, servingRevision, sourceUrl } from './functions.mjs';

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

function cloud({ deployOk = true, checks, restoreWorks = true, saveWorks = true, rebuildWorks = true, pins = [], changed = ['a', 'b'] }) {
    const serving = { a: 'a-1', b: 'b-1' };
    const restored = [];
    const rebuilt = [];
    const saved = [];
    const unpinned = new Set();
    return {
        serving,
        restored,
        rebuilt,
        saved,
        actions: {
            revision: async (n) => serving[n],
            save: async (n) => {
                if (!saveWorks) throw new Error('no source');
                saved.push(n);
            },
            pinned: async (n) => pins.includes(n),
            unpin: async (n) => {
                unpinned.add(n);
                if (pins.includes(n)) serving[n] = `${n}-2`;
            },
            rebuild: async (n) => {
                assert.ok(unpinned.has(n), 'a failed switch has to be undone first, or the deploy fails');
                rebuilt.push(n);
                return rebuildWorks;
            },
            deploy: async () => {
                assert.deepEqual(saved, ['a', 'b'], 'the source is saved before anything changes');
                for (const n of changed) if (!pins.includes(n)) serving[n] = `${n}-2`;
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

test('functions: a deploy after an earlier rollback goes live too', async () => {
    const c = cloud({ checks: [true], pins: ['b'] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'deployed');
    assert.deepEqual(c.serving, { a: 'a-2', b: 'b-2' });
    assert.equal(isPinned({ spec: { traffic: [{ percent: 100, revisionName: 'b-1' }] } }), true);
    assert.equal(isPinned({ spec: { traffic: [{ percent: 100, latestRevision: true }] } }), false);
});

test('functions: failed checks bring every function back', async () => {
    const c = cloud({ checks: [false, true] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'rolled back');
    assert.deepEqual(c.serving, { a: 'a-1', b: 'b-1' });
    assert.deepEqual(c.rebuilt, []);
});

test('functions: builds the saved source when the old revision cannot start', async () => {
    const c = cloud({ checks: [false, true], restoreWorks: false, changed: ['b'] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'rolled back');
    assert.deepEqual(c.rebuilt, ['b']);
});

test('functions: changes nothing when the live source cannot be saved', async () => {
    const c = cloud({ checks: [], saveWorks: false });
    await assert.rejects(deployWithRollback(['a', 'b'], c.actions), /no source/);
    assert.deepEqual(c.serving, { a: 'a-1', b: 'b-1' });
});

test('functions: a half-finished deploy only undoes what changed', async () => {
    const c = cloud({ deployOk: false, checks: [true], changed: ['b'] });
    assert.equal(await deployWithRollback(['a', 'b'], c.actions), 'rolled back');
    assert.deepEqual(c.restored, ['b']);
});

test('functions: says so when going back fails or does not help', async () => {
    assert.equal(await deployWithRollback(['a', 'b'], cloud({ checks: [false], restoreWorks: false, rebuildWorks: false }).actions), 'stuck');
    assert.equal(await deployWithRollback(['a', 'b'], cloud({ checks: [false, false] }).actions), 'rolled back, still failing');
});

test('functions: arguments', () => {
    assert.deepEqual(parseArgs([]), { names: FUNCTIONS, dryRun: false, drill: undefined });
    assert.deepEqual(parseArgs(['--dry-run', 'honeypot', 'honeypot']), { names: ['honeypot'], dryRun: true, drill: undefined });
    assert.equal(parseArgs(['--drill=rebuild', 'recordHit']).drill, 'rebuild');
    assert.throws(() => parseArgs(['--drill=switch']), /needs the name/);
    assert.throws(() => parseArgs(['--drill=other', 'recordHit']), /Unknown/);
    assert.throws(() => parseArgs(['honeypott']), /Unknown: honeypott/);
    assert.throws(() => parseArgs(['--dryrun']), /Unknown/);
});

test('functions: reads the serving revision', () => {
    assert.equal(servingRevision({ status: { traffic: [{ percent: 100, revisionName: 'x-2' }] } }), 'x-2');
    assert.throws(() => servingRevision({ status: { traffic: [{ percent: 50, revisionName: 'x-1' }] } }), /no single revision/);
});

test('functions: finds the source of the live version', () => {
    const storageSource = { bucket: 'b', object: 'f/function-source.zip', generation: '7' };
    assert.equal(sourceUrl({ buildConfig: { source: { storageSource } } }), 'gs://b/f/function-source.zip#7');
    assert.throws(() => sourceUrl({ name: 'f', buildConfig: {} }), /f doesn't say where/);
});
