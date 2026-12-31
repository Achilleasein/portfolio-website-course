#!/usr/bin/env node
// Looks for passwords, tokens and keys in every file git knows about (and new
// ones it isn't told to ignore). Prints where, never the secret itself.
//
//   node tools/checks/secrets.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const KINDS = [
    ['a private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|"private_key"\s*:\s*"-----/],
    ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/],
    ['a Google access token', /\bya29\.[A-Za-z0-9_-]{30,}/],
    ['a Google OAuth secret', /\bGOCSPX-[A-Za-z0-9_-]{20,}/],
    ['a Google refresh token', /\b1\/\/0[A-Za-z0-9_-]{40,}/],
    ['a Google API key', /\bAIza[A-Za-z0-9_-]{35}/],
    ['an AWS key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
    ['a Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
    ['an AI provider key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
    ['an app password', /GMAIL_APP_PASSWORD\s*=\s*['"]?(?:[a-z]{4}\s?){4}\b/],
    ['a reCAPTCHA secret', /RECAPTCHA_SECRET\s*=\s*['"]?6L[A-Za-z0-9_-]{38}/],
];

/** Public by design. The web key only works on our domains. */
const PUBLIC = [
    'YOUR_FIREBASE_API_KEY', // Firebase web key
    '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe', // Google's captcha test secret
];

export function findSecrets(text) {
    for (const p of PUBLIC) text = text.replaceAll(p, '');
    return KINDS.flatMap(([kind, re]) => {
        const m = re.exec(text);
        return m ? [{ kind, line: text.slice(0, m.index).split('\n').length }] : [];
    });
}

if (process.argv[1] === import.meta.filename) {
    const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
    const found = [];
    for (const f of files) {
        if (/(^|\/)(\.env(\..*)?|\.secret\.local|.*service-account.*\.json|.*adminsdk.*\.json|.*\.pem)$/.test(f)) found.push(`${f}: this kind of file must not be committed`);
        const stat = statSync(f, { throwIfNoEntry: false });
        if (!stat?.isFile() || stat.size > 2_000_000) continue;
        const text = readFileSync(f);
        if (text.includes(0)) continue; // binary
        for (const s of findSecrets(text.toString('utf8'))) found.push(`${f}:${s.line}: ${s.kind}`);
    }
    if (found.length) {
        console.log(`Possible secrets:\n${found.map((x) => `  - ${x}`).join('\n')}`);
        process.exit(1);
    }
    console.log(`No secrets in ${files.length} files.`);
}
