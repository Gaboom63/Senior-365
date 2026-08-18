// ============================================================================
// PROFILES — per-account profile editing + adding other people to a Room
// by their unique username (feature: "Profiles! Allow you to add other
// people with their unique username!")
// ============================================================================
import { auth, db } from "./firebase-config.js";
import { doc, updateDoc, getDoc, arrayUnion, deleteDoc } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { deleteUser } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { State, toast, initialsFor } from "./utils.js";

const ACCENT_COLORS = ["#c9a15a", "#4fb8a6", "#d68a8f", "#a48add", "#7fa7d6", "#e0a35a"];

export const ProfilesUI = {
  renderSwatches() {
    const wrap = document.getElementById("avatar-swatches");
    if (!wrap) return;
    wrap.innerHTML = "";
    ACCENT_COLORS.forEach(color => {
      const sw = document.createElement("div");
      sw.className = "swatch" + (State.user?.avatarColor === color ? " active" : "");
      sw.style.background = color;
      sw.onclick = () => {
        State.user.avatarColor = color;
        this.renderSwatches();
      };
      wrap.appendChild(sw);
    });
  },

  async saveProfile() {
    if (!State.user) return;
    const name = document.getElementById("profile-name").value.trim();
    if (!name) return toast("Enter a display name", "error");
    State.user.name = name;
    await updateDoc(doc(db, "users", State.user.uid), { name, avatarColor: State.user.avatarColor });
    document.getElementById("nav-avatar").textContent = initialsFor(name);
    document.getElementById("nav-avatar").style.background = State.user.avatarColor;
    toast("Profile updated", "success");
  },

  // Owner/member adds someone directly into the current Room by their
  // unique @username — an alternative to sharing the access code.
  async addMemberByUsername() {
    const input = document.getElementById("add-member-username");
    const username = input.value.trim().toLowerCase().replace(/^@/, "");
    if (!username || !State.currentRoomId) return;
    const unameDoc = await getDoc(doc(db, "usernames", username));
    if (!unameDoc.exists()) return toast("No user with that username", "error");
    const targetUid = unameDoc.data().uid;
    await updateDoc(doc(db, "rooms", State.currentRoomId), { memberUids: arrayUnion(targetUid) });
    toast(`Added @${username} to the Room`, "success");
    input.value = "";
    window.RoomsUI?.refreshMembersModal();
  },

  async deleteAccountConfirm() {
    if (!confirm("Delete your account? This cannot be undone. Your Rooms will remain but you'll lose access.")) return;
    try {
      await deleteDoc(doc(db, "usernames", State.user.username.toLowerCase()));
      await deleteDoc(doc(db, "users", State.user.uid));
      await deleteUser(auth.currentUser);
      toast("Account deleted");
    } catch (e) {
      toast("Please sign out and back in, then retry (Firebase requires a recent login for this).", "error");
    }
  }
};
window.ProfilesUI = ProfilesUI;
