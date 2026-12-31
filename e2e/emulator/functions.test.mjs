// The Cloud Functions as they really run: through the Hosting routes, with a
// real (local) database and real sign-in tokens, in the Firebase emulators.
// Started by tools/checks/emulators.mjs. Nothing here touches the live project;
// only the captcha check calls Google, with its public test key.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const SITE = 'http://127.0.0.1:5002';
const PROJECT = process.env.GCLOUD_PROJECT ?? 'demo-site';
const DB = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const OWNER = 'owner@example.com';
const BROWSER = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36' };

const get = (path, headers = {}) => fetch(SITE + path, { headers, redirect: 'manual' });
const post = (path, body, headers = {}) =>
    fetch(SITE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...BROWSER, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** Today's counts, read past the rules as an administrator. */
async function today() {
    const res = await fetch(`${DB}/stats_daily/${new Date().toISOString().slice(0, 10)}`, { headers: { authorization: 'Bearer owner' } });
    if (res.status === 404) return {};
    const plain = (v) => (v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)])) : v.integerValue ? Number(v.integerValue) : v.stringValue);
    return plain({ mapValue: await res.json() });
}
/** Some counts are written just after the answer. */
async function eventually(check) {
    for (let i = 0; ; i++) {
        try {
            return check(await today());
        } catch (err) {
            if (i >= 20) throw err;
            await new Promise((r) => setTimeout(r, 200));
        }
    }
}

async function signIn(email, sub) {
    const res = await fetch(`${AUTH}/accounts:signInWithIdp?key=x`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify({ sub, email, email_verified: true }))}`,
            requestUri: 'http://localhost', returnSecureToken: true, returnIdpCredential: true,
        }),
    });
    return res.json();
}
/** The same token with other claims. The emulator doesn't check signatures; the live server does. */
function altered(token, claims) {
    const [head, body] = token.split('.');
    return [head, Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), ...claims })).toString('base64url'), ''].join('.');
}

let owner;
let stranger;
before(async () => {
    [owner, stranger] = await Promise.all([signIn(OWNER, '1'), signIn('someone@example.org', '2')]);
    assert.ok(owner.idToken && stranger.idToken, 'the auth emulator gave no token');
    // The first call starts each function, which can take a while.
    await Promise.all([get('/api/hit'), get('/api/cv'), get('/api/contact'), get('/api/admin/stats'), get('/.env?smoke')]);
});

// ---- The database ----

test('nobody can read or write the database from a browser', async () => {
    for (const headers of [{}, { authorization: `Bearer ${owner.idToken}` }]) {
        assert.equal((await fetch(`${DB}/stats_daily`, { headers })).status, 403);
        const write = await fetch(`${DB}/stats_daily/2000-01-01`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ fields: { views: { integerValue: '1' } } }) });
        assert.equal(write.status, 403);
    }
});

// ---- The counter ----

test('a real visit is counted, and only what the privacy promise allows is kept', async () => {
    const before = await today();
    const res = await post('/api/hit', { p: '/cv', r: 'https://www.linkedin.com/feed/?secret=1', w: 390 }, { origin: 'https://example.com' });
    assert.equal(res.status, 204);
    const after = await today();
    assert.equal(after.views, (before.views ?? 0) + 1);
    assert.equal(after.pages['/cv'], (before.pages?.['/cv'] ?? 0) + 1);
    assert.deepEqual(Object.keys(after.referrers), ['linkedin.com']);
    assert.deepEqual(Object.keys(after.devices), ['mobile']);
    const allowed = ['date', 'views', 'pages', 'referrers', 'linkedinPages', 'devices', 'cvDownloads', 'contactMessages', 'honeypot'];
    assert.deepEqual(Object.keys(after).filter((k) => !allowed.includes(k)), []);
});

test('bots, unknown pages, junk and other websites are not counted', async () => {
    const before = await today();
    const status = async (...args) => (await post('/api/hit', ...args)).status;
    assert.equal(await status({ p: '/cv' }, { 'user-agent': 'Googlebot/2.1' }), 204);
    assert.equal(await status({ p: '/made-up' }), 204);
    assert.equal(await status({ p: '/dashboard' }), 204);
    assert.equal(await status({ p: ['/cv'] }), 204);
    assert.equal(await status({ p: '/cv' }, { origin: 'https://evil.example' }), 403);
    assert.equal(await status({ p: '/cv', r: 'x'.repeat(3000) }), 413);
    assert.equal((await get('/api/hit')).status, 405);
    assert.deepEqual(await today(), before);
});

// ---- The dashboard ----

test('the dashboard opens only for the owner, with a recent Google sign-in', async () => {
    const as = (token) => ({ authorization: `Bearer ${token}` });
    for (const path of ['/api/admin/stats', '/api/admin/docs', '/api/admin/deploys']) {
        assert.equal((await get(path)).status, 401, `${path} without a sign-in`);
        assert.equal((await get(path, as(stranger.idToken))).status, 403, `${path} as a stranger`);
    }
    assert.equal((await get('/api/admin/stats', as('not-a-token-but-long-enough'))).status, 403);
    assert.equal((await get('/api/admin/stats', as(altered(owner.idToken, { email_verified: false })))).status, 403, 'unverified email');
    assert.equal((await get('/api/admin/stats', as(altered(owner.idToken, { firebase: { sign_in_provider: 'password' } })))).status, 403, 'not through Google');

    const ok = await get('/api/admin/stats?days=7', as(owner.idToken));
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('cache-control'), /no-store/);
    const data = await ok.json();
    assert.equal(data.days, 7);
    assert.ok(data.stats.every((d) => !('honeypot' in d)));
    assert.match(await (await get('/api/admin/docs', as(owner.idToken))).text(), /^# Operations handbook/);
});

test('a sign-in from 13 hours ago is refused, even with a renewed token', async () => {
    const past = Math.floor(Date.now() / 1000) - 13 * 3600;
    // Otherwise it's refused for being older than the account.
    await fetch(`${AUTH}/projects/${PROJECT}/accounts:update`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
        body: JSON.stringify({ localId: owner.localId, validSince: String(past - 60) }),
    });
    const res = await get('/api/admin/stats', { authorization: `Bearer ${altered(owner.idToken, { auth_time: past })}` });
    assert.deepEqual([res.status, await res.json()], [401, { error: 'session-expired' }]);
});

// ---- The CV and the contact form ----

test('the CV is only given after the captcha, and the download is counted', async () => {
    const before = (await today()).cvDownloads ?? 0;
    assert.equal((await get('/api/cv')).status, 405);
    assert.equal((await post('/api/cv', {})).status, 400);
    assert.equal((await post('/api/cv', { token: 'x'.repeat(5000) })).status, 400);
    const res = await post('/api/cv', { token: 'anything: this is the test key' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.match(res.headers.get('content-disposition'), /Your_Name_CV\.pdf/);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    await eventually((t) => assert.equal(t.cvDownloads, before + 1));
});

test('the contact form checks everything, catches bots and limits senders', async () => {
    const before = (await today()).contactMessages ?? 0;
    const good = { name: 'Ada', email: 'ada@example.org', message: 'A message that is long enough.', token: 't' };
    const send = async (change) => {
        const res = await post('/api/contact', { ...good, ...change });
        return [res.status, (await res.json()).error];
    };
    assert.deepEqual(await send({ token: '' }), [400, 'missing-token']);
    assert.deepEqual(await send({ name: ' ' }), [400, 'name-required']);
    assert.deepEqual(await send({ email: 'a@b.co\nBcc: x@y.zz' }), [400, 'email-invalid']);
    assert.deepEqual(await send({ message: 'short' }), [400, 'message-too-short']);
    assert.equal((await post('/api/contact', 'a=b', { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await post('/api/contact', { ...good, message: 'x'.repeat(20_000) })).status, 413);
    assert.deepEqual(await send({ website: 'https://spam.example' }), [200, undefined], 'a bot is told it worked');
    await new Promise((r) => setTimeout(r, 500));
    assert.equal((await today()).contactMessages ?? 0, before, 'and nothing is sent');

    for (let i = 0; i < 3; i++) assert.deepEqual(await send(), [200, undefined]);
    assert.deepEqual(await send(), [429, 'rate-limited'], 'the fourth within ten minutes');
    await eventually((t) => assert.equal(t.contactMessages, before + 3));
});

// ---- The honeypot ----

test('the decoys answer and are counted, except for our own checks', async () => {
    const before = (await today()).honeypot ?? {};
    assert.equal((await get('/example-trap/agents?smoke=1', { 'user-agent': 'curl/8' })).status, 200);
    assert.deepEqual((await today()).honeypot ?? {}, before);
    assert.match(await (await get('/.env', { 'user-agent': 'curl/8' })).text(), /NODE_ENV/);
    assert.equal((await get('/example-trap/agents/session?key=wrong', { 'user-agent': 'curl/8' })).status, 403);
    const after = (await today()).honeypot;
    assert.equal(after.env.Script, (before.env?.Script ?? 0) + 1);
    assert.equal(after.lure.Script, (before.lure?.Script ?? 0) + 1);
});
