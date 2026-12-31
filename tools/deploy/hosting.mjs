#!/usr/bin/env node
// Deploys the site, and puts the previous version back. Used by the workflows
// and by the rollback drill, so the drill tests exactly what a release uses.
// It runs the Firebase CLI from our lock file, never "latest".
//
//   node tools/deploy/hosting.mjs deploy <live|channel> [--expires 30d]
//   node tools/deploy/hosting.mjs version <live|channel>
//   node tools/deploy/hosting.mjs rollback <live|channel> <version>
//
// In GitHub it writes "version" and "url" to the step's outputs.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export const PROJECT = 'your-project-id';
const LIVE_URL = 'https://example.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Finds a channel in the CLI's answer: the version it serves and its address. */
export function channelState(list, channel) {
    const found = list?.result?.channels?.find((c) => c.name?.endsWith(`/channels/${channel}`));
    if (!found) return null;
    return { version: found.release?.version?.name?.split('/').pop() ?? null, url: channel === 'live' ? LIVE_URL : (found.url ?? null) };
}

/** Tries again after a pause, for a network fault. */
export async function retry(work, { times = 3, pause = 5000, wait = sleep } = {}) {
    for (let i = 1; ; i++) {
        try {
            return await work();
        } catch (err) {
            if (i >= times) throw err;
            console.log(`Attempt ${i} failed (${err.message.split('\n')[0]}); trying again.`);
            await wait(pause);
        }
    }
}

export function client({ cwd = process.cwd(), run = execFileSync } = {}) {
    const firebase = (args) => run('npx', ['--no-install', 'firebase', ...args, '--project', PROJECT, '--non-interactive'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 50e6, timeout: 240_000 });
    const state = (channel) => retry(async () => channelState(JSON.parse(firebase(['hosting:channel:list', '--json'])), channel));

    return {
        state,
        async deploy(channel, expires) {
            // Hosting switches only when the upload is complete, so a deploy that
            // fails halfway changes nothing.
            if (channel === 'live') firebase(['deploy', '--only', 'hosting', '--json']);
            else firebase(['hosting:channel:deploy', channel, '--json', '--no-authorized-domains', ...(expires ? ['--expires', expires] : [])]);
            const now = await state(channel);
            if (!now?.version) throw new Error(`Deployed, but ${channel} doesn't say which version it serves.`);
            return now;
        },
        async rollback(channel, version, { wait = sleep } = {}) {
            if (!/^[a-z0-9]{8,40}$/.test(version ?? '')) throw new Error(`Not a version: "${version}"`);
            return retry(
                async () => {
                    if ((await state(channel))?.version !== version) firebase(['hosting:clone', `${PROJECT}@${version}`, `${PROJECT}:${channel}`]);
                    // Believe the server, not the command's exit code.
                    const now = await state(channel);
                    if (now?.version !== version) throw new Error(`${channel} serves ${now?.version}, not ${version}`);
                    return now;
                },
                { wait },
            );
        },
        async remove(channel) {
            if (channel === 'live' || channel === 'dev') throw new Error(`Not deleting ${channel}.`);
            firebase(['hosting:channel:delete', channel, '--force']);
        },
    };
}

if (process.argv[1] === import.meta.filename) {
    const [command, channel, version] = process.argv.slice(2);
    const expires = process.argv.includes('--expires') ? process.argv[process.argv.indexOf('--expires') + 1] : undefined;
    const hosting = client();
    if (!channel || !['deploy', 'version', 'rollback'].includes(command)) {
        console.error('Usage: hosting.mjs deploy|version|rollback <channel> [version]');
        process.exit(2);
    }
    const now = command === 'deploy' ? await hosting.deploy(channel, expires) : command === 'rollback' ? await hosting.rollback(channel, version) : await hosting.state(channel);
    if (!now?.version) {
        console.error(`Couldn't read which version ${channel} serves.`);
        process.exit(1);
    }
    console.log(`${channel}: version ${now.version}, ${now.url}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${now.version}\nurl=${now.url}\n`);
}
