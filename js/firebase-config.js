// ============================================================================
// FIREBASE CONFIG — the "online" backend for Aperture.
//
// GitHub Pages only serves static files, so Aperture uses Firebase's free
// tier (Auth + Firestore + Storage) as its backend. This is what makes
// accounts, private/public Rooms, and cross-device sync possible.
//
// SETUP (one-time, ~5 minutes):
//   1. Go to https://console.firebase.google.com and create a free project.
//   2. Add a "Web App" to the project — Firebase will show you a config
//      object. Paste its values into firebaseConfig below.
//   3. In the Firebase console enable:
//        - Authentication -> Sign-in method -> Email/Password
//        - Firestore Database -> Create database (production mode)
//        - Storage -> Get started
//   4. Paste the security rules from README.md into the Firestore and
//      Storage rules tabs.
//   5. Commit + push this folder to a GitHub repo and enable GitHub Pages
//      (Settings -> Pages -> deploy from main branch).
// ============================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { getFirestore, enableIndexedDbPersistence } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {

  apiKey: "AIzaSyCn03VhkCm3NXK5x5jM6nvyHv2aUjKJAgw",

  authDomain: "gabooms-gallery.firebaseapp.com",

  projectId: "gabooms-gallery",

  storageBucket: "gabooms-gallery.firebasestorage.app",

  messagingSenderId: "328850712299",

  appId: "1:328850712299:web:f3e1fb122d555757c940ae",

  measurementId: "G-CVCDPXK8TF"

};



export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

// Cache Firestore data locally so Rooms/galleries still open instantly
// offline and re-sync the moment connectivity returns (cross-device sync).
try {
  enableIndexedDbPersistence(db);
} catch (e) {
  console.warn("Offline persistence unavailable (multiple tabs open?)", e);
}
