// Values that are written down in several places and must agree
// (docs/ARCHITECTURE.md, "Places that must stay in sync"), and the secret scanner itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { findSecrets } from './secrets.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
/** The quoted strings between two marks in a file. */
const strings = (file, from, to) => {
    const text = read(file);
    const start = text.indexOf(from);
    assert.ok(start >= 0, `${file}: "${from}" not found`);
    const part = text.slice(start + from.length, text.indexOf(to, start + from.length));
    return [...part.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
};
const hosting = JSON.parse(read('firebase.json')).hosting;
const csp = (source) => hosting.headers.find((h) => h.source === source).headers.find((h) => h.key === 'Content-Security-Policy').value;

test('the lists of main pages agree', () => {
    const pages = strings('tools/sitemap.ts', 'STATIC_PAGES = [', ']');
    assert.ok(pages.length >= 5);
    assert.deepEqual(strings('functions/src/statsLogic.ts', 'STATIC_PAGES = [', ']'), pages);
    const router = read('src/AppRouter.tsx');
    const meta = read('src/entry-server.tsx');
    for (const p of pages) {
        assert.ok(router.includes(`path: '${p}'`), `AppRouter.tsx has no route for ${p}`);
        assert.ok(meta.includes(`path: '${p}'`), `entry-server.tsx has no page data for ${p}`);
        if (p !== '/') assert.ok(read('src/components/Nav.tsx').includes(`to="${p}"`), `Nav.tsx has no link to ${p}`);
    }
});

test("the site's domains agree", () => {
    const hosts = strings('functions/src/statsLogic.ts', 'SITE_HOSTS = [', ']');
    assert.deepEqual(strings('src/analytics.ts', 'PRODUCTION_HOSTS = [', ']'), hosts);
    assert.deepEqual(strings('functions/src/recaptcha.ts', 'ALLOWED_HOSTNAMES = new Set([', ']').filter((h) => h !== 'localhost'), hosts);
});

test('a dashboard sign-in lasts as long on the page as on the server', () => {
    const hours = (f) => read(f).match(/MAX_SESSION_HOURS = (\d+)/)[1];
    assert.equal(hours('src/content/dashboard/session.ts'), hours('functions/src/statsLogic.ts'));
});

test('the contact form and the server have the same limits', () => {
    const limits = (f) => Object.fromEntries([...read(f).match(/LIMITS = \{([^}]+)\}/)[1].matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(limits('src/components/ContactForm.tsx'), limits('functions/src/contactValidation.ts'));
});

test('the contact form can explain every answer of the server', () => {
    const answers = [...`${read('functions/src/contactValidation.ts')}`.matchAll(/error: "([\w-]+)"/g)].map((m) => m[1]);
    const form = read('src/components/ContactForm.tsx');
    for (const a of answers) assert.ok(form.includes(`'${a}':`), `ContactForm.tsx has no text for "${a}"`);
});

test('the CSP allows the captcha, and nothing it does not need', () => {
    for (const src of strings('src/recaptcha.ts', 'SCRIPT_SOURCES = [', ']')) assert.ok(csp('**').includes(new URL(src).origin), src);
    for (const source of ['**', '/dashboard']) {
        const policy = csp(source);
        const script = policy.match(/script-src ([^;]+)/)[1];
        assert.doesNotMatch(script, /unsafe-|\*|data:/, `${source}: script-src is too open`);
        for (const rule of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) assert.ok(policy.includes(rule), `${source}: ${rule}`);
    }
});

test('every API route leads to a function that exists', () => {
    const index = read('functions/src/index.ts');
    for (const r of hosting.rewrites.filter((x) => x.function)) assert.match(index, new RegExp(`export (const|\\{[^}]*\\b)\\s*${r.function.functionId}\\b`), r.source);
});

test('the dashboard knows the deploy workflows and steps by name', () => {
    const dir = join(ROOT, '.github/workflows');
    const all = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
    const logic = 'functions/src/deploysLogic.ts';
    for (const name of [...strings(logic, 'DEPLOY_WORKFLOWS = [', ']'), ...strings(logic, 'CHECK_STEPS = [', ']'), ...strings(logic, 'ROLLBACK_STEP = ', ';')])
        assert.ok(all.includes(`name: ${name}\n`), `no workflow or step is called "${name}"`);
});

test('every GitHub Action is pinned to a commit', () => {
    const dir = join(ROOT, '.github/workflows');
    for (const f of readdirSync(dir))
        for (const [, use] of readFileSync(join(dir, f), 'utf8').matchAll(/uses:\s*(\S+)/g))
            if (!use.startsWith('./')) assert.match(use, /@[0-9a-f]{40}$/, `${f}: ${use}`);
});

test('the secret scanner finds secrets and leaves public values alone', () => {
    const kinds = (t) => findSecrets(t).map((s) => s.kind);
    assert.deepEqual(kinds(`x\nghp_${'a'.repeat(36)}`), ['a GitHub token']);
    assert.equal(findSecrets(`x\nghp_${'a'.repeat(36)}`)[0].line, 2);
    assert.deepEqual(kinds(['-----BEGIN', 'PRIVATE KEY-----'].join(' ')), ['a private key']);
    assert.deepEqual(kinds('GMAIL_APP_PASSWORD=' + 'abcd efgh ijkl mnop'), ['an app password']);
    assert.deepEqual(kinds('GMAIL_APP_PASSWORD=dummy'), []);
    assert.deepEqual(kinds(read('src/content/dashboard/firebaseClient.ts')), []);
});

test('a release is guarded, tested, checked and can be taken back', () => {
    const text = read('.github/workflows/firebase-hosting-merge.yml');
    const at = (mark) => {
        const i = text.indexOf(mark);
        assert.ok(i > 0, `firebase-hosting-merge.yml has no "${mark}"`);
        return i;
    };
    // In this order: each one relies on the one before.
    const order = ['\n  guard:', 'needs: guard', 'needs: checks', 'name: Remember the live version', 'name: Deploy the live site', 'name: Check the live site', 'name: Roll back to the previous version'].map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.match(text, /not deploying to the live site/);
    const rollback = text.slice(at('name: Roll back to the previous version')).split('run:')[0];
    assert.match(rollback, /if: always\(\)/, 'the rollback must also run after a cancelled or timed-out check');
});

test('nothing deploys with an unpinned Firebase CLI', () => {
    const dir = join(ROOT, '.github/workflows');
    for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /@latest|action-hosting-deploy/, f);
});
