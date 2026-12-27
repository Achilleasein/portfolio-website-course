// Firebase sign-in for the private dashboard only. This module (and the
// Firebase SDK) is only loaded by the dashboard page, never by the rest of
// the site.
import { initializeApp } from 'firebase/app';
import { browserSessionPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth';

// Public web-app config: it identifies the project and is safe to ship.
// Access is decided by the adminStats function, not by these values.
const config = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  projectId: 'your-project-id',
  appId: '1:000000000000:web:YOUR_APP_ID',
  messagingSenderId: '000000000000',
  // Sign-in runs through the page's own domain (Firebase Hosting serves
  // /__/auth/* on every domain of the site), so it works in browsers that
  // block third-party storage.
  authDomain: window.location.host,
};

const emulator = import.meta.env.VITE_AUTH_EMULATOR; // e.g. http://127.0.0.1:9099, local testing only

export const auth = getAuth(initializeApp(emulator ? { ...config, authDomain: 'localhost' } : config));
if (emulator) connectAuthEmulator(auth, emulator, { disableWarnings: true });

// Keep the sign-in only until the tab is closed. Firebase's default keeps a
// refresh token in IndexedDB that never expires; this also moves an existing
// one out of there. How long a sign-in lasts at most is in session.ts.
setPersistence(auth, browserSessionPersistence).catch(() => {
  // storage blocked: Firebase keeps the sign-in in memory
});
