// ============================================================================
// AUTH — accounts + unique-username Profiles, backed by Firebase Auth.
//
// Data model:
//   users/{uid}            -> { username, name, email, avatarColor, createdAt }
//   usernames/{usernameLC} -> { uid }   (reservation doc, enforces uniqueness
//                                        and lets people log in / add each
//                                        other by username instead of email)
// ============================================================================
import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  doc, setDoc, getDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { State, toast, initialsFor } from "./utils.js";

const ACCENT_COLORS = ["#c9a15a", "#4fb8a6", "#d68a8f", "#a48add", "#7fa7d6", "#e0a35a"];

export const AuthUI = {
  switchTab(which) {
    document.getElementById("tab-login").classList.toggle("active", which === "login");
    document.getElementById("tab-signup").classList.toggle("active", which === "signup");
    document.getElementById("form-login").style.display = which === "login" ? "block" : "none";
    document.getElementById("form-signup").style.display = which === "signup" ? "block" : "none";
    document.getElementById("auth-error").textContent = "";
  },

  async login(e) {
    e.preventDefault();
    const idField = document.getElementById("login-id").value.trim();
    const password = document.getElementById("login-password").value;
    const errEl = document.getElementById("auth-error");
    errEl.textContent = "";
    try {
      let email = idField;
      // Allow logging in with a username instead of an email address.
      if (!idField.includes("@")) {
        const unameDoc = await getDoc(doc(db, "usernames", idField.toLowerCase()));
        if (!unameDoc.exists()) throw new Error("No account found with that username.");
        const userDoc = await getDoc(doc(db, "users", unameDoc.data().uid));
        email = userDoc.data().email;
      }
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      errEl.textContent = friendlyAuthError(err);
    }
    return false;
  },

  async signup(e) {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const username = document.getElementById("signup-username").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;
    const errEl = document.getElementById("auth-error");
    errEl.textContent = "";

    const usernameLC = username.toLowerCase();
    try {
      // Reserve the username first so two people can't grab the same one.
      const existing = await getDoc(doc(db, "usernames", usernameLC));
      if (existing.exists()) throw new Error("That username is already taken.");

      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });

      const avatarColor = ACCENT_COLORS[Math.floor(Math.random() * ACCENT_COLORS.length)];
      await setDoc(doc(db, "users", cred.user.uid), {
        username, usernameLC, name, email, avatarColor, createdAt: serverTimestamp()
      });
      await setDoc(doc(db, "usernames", usernameLC), { uid: cred.user.uid });

      toast(`Welcome, ${name.split(" ")[0]}!`, "success");
    } catch (err) {
      errEl.textContent = friendlyAuthError(err);
    }
    return false;
  },

  async logout() {
    await signOut(auth);
    toast("Signed out");
  }
};
window.AuthUI = AuthUI;

function friendlyAuthError(err) {
  const msg = err.message || String(err);
  if (msg.includes("auth/email-already-in-use")) return "That email already has an account.";
  if (msg.includes("auth/wrong-password") || msg.includes("auth/invalid-credential")) return "Incorrect password.";
  if (msg.includes("auth/user-not-found")) return "No account with that email.";
  if (msg.includes("auth/weak-password")) return "Password must be at least 6 characters.";
  return msg.replace(/^Firebase:\s*/, "");
}

// ---------- Auth state listener drives the whole app boot sequence ----------
onAuthStateChanged(auth, async (fbUser) => {
  const authScreen = document.getElementById("screen-auth");
  const shell = document.getElementById("app-shell");
  if (fbUser) {
    const userDoc = await getDoc(doc(db, "users", fbUser.uid));
    const data = userDoc.data() || {};
    State.user = {
      uid: fbUser.uid,
      email: fbUser.email,
      name: data.name || fbUser.displayName || "You",
      username: data.username || "you",
      avatarColor: data.avatarColor || "#c9a15a"
    };
    authScreen.classList.remove("active");
    authScreen.style.display = "none";
    shell.style.display = "block";
    document.getElementById("nav-avatar").textContent = initialsFor(State.user.name);
    document.getElementById("nav-avatar").style.background = State.user.avatarColor;
    document.getElementById("greeting").textContent = `Good to see you, ${State.user.name.split(" ")[0]}`;
    document.getElementById("account-email").textContent = State.user.email;
    document.getElementById("profile-name").value = State.user.name;
    document.getElementById("profile-username").value = "@" + State.user.username;
    window.dispatchEvent(new CustomEvent("aperture:signed-in"));
  } else {
    State.user = null;
    shell.style.display = "none";
    authScreen.classList.add("active");
  }
});
