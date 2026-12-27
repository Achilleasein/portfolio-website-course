// How long a dashboard sign-in lasts, and calls to the dashboard's API.
//
// The server decides (isSessionFresh in functions/src/statsLogic.ts): it
// refuses a sign-in older than MAX_SESSION_HOURS, however often the token was
// renewed. The page signs out at the same moment, so an open tab doesn't keep
// showing data, and says why.
import { signOut, type User } from 'firebase/auth';
import { auth } from './firebaseClient';

/** Same value as in functions/src/statsLogic.ts. */
export const MAX_SESSION_HOURS = 12;

let expired = false;

/** Signs out because the sign-in is too old. */
export async function expireSession() {
  expired = true;
  await signOut(auth).catch(() => {});
}

/** Whether the last sign-out was an expiry. Resets once read. */
export function takeExpired(): boolean {
  const was = expired;
  expired = false;
  return was;
}

/** Milliseconds until this sign-in expires (zero or less: it has). */
export async function sessionTimeLeft(user: User): Promise<number> {
  const { authTime } = await user.getIdTokenResult();
  return Date.parse(authTime) + MAX_SESSION_HOURS * 3600_000 - Date.now();
}

/** GET from /api/admin/... as the signed-in user. Ends the session when the server says it's too old. */
export async function adminFetch(user: User, path: string): Promise<Response> {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
  if (res.status === 401) await expireSession();
  return res;
}
