// ============================================================================
// ROOMS — the core organizing concept of the app.
//
// A Room has its own Gallery. It's either:
//   - Private: hidden from Discover. You need the access code to join and
//     add pictures.
//   - Public: listed in Discover for anyone to view. Adding pictures still
//     requires the access code, so a Room's photo stream stays intentional.
//
// Data model: rooms/{roomId} = {
//   name, isPrivate, code, ownerUid, memberUids: [uid...],
//   coverImage, createdAt
// }
// ============================================================================
import { db } from "./firebase-config.js";
import {
  collection, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs,
  query, where, arrayRemove, onSnapshot, serverTimestamp, orderBy
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { State, toast, uid, generateRoomCode, formatDate, Modals } from "./utils.js";

let pendingPrivacy = true;    // used while the "create room" modal is open
let newlyCreatedCode = "";
let roomsUnsub = null;

export const RoomsUI = {
  // ---------- Create ----------
  openCreateModal() {
    document.getElementById("create-room-name").value = "";
    this.setPrivacy(true);
    Modals.open("modal-create-room");
  },
  setPrivacy(isPrivate) {
    pendingPrivacy = isPrivate;
    document.getElementById("seg-private").classList.toggle("active", isPrivate);
    document.getElementById("seg-public").classList.toggle("active", !isPrivate);
    document.getElementById("privacy-hint").textContent = isPrivate
      ? "Private Rooms are hidden from Discover — only people with the access code can view or add photos."
      : "Public Rooms are listed in Discover for anyone to view. Adding photos still requires the access code.";
  },
  async createRoom() {
    const name = document.getElementById("create-room-name").value.trim();
    if (!name) return toast("Give your Room a name", "error");
    const roomId = uid("room");
    const code = generateRoomCode();
    await setDoc(doc(db, "rooms", roomId), {
      name, isPrivate: pendingPrivacy, code,
      ownerUid: State.user.uid,
      memberUids: [State.user.uid],
      coverImage: null,
      createdAt: serverTimestamp()
    });
    // Default folder so the gallery has somewhere to land uploads immediately.
    await setDoc(doc(db, "rooms", roomId, "folders", "all"), { name: "All Photos", isDefault: true, createdAt: serverTimestamp() });

    newlyCreatedCode = code;
    Modals.close("modal-create-room");
    document.getElementById("new-room-code").textContent = code;
    Modals.open("modal-room-code");
    this._pendingOpenRoomId = roomId;
  },
  copyCode() {
    navigator.clipboard?.writeText(newlyCreatedCode);
    toast("Code copied");
  },
  enterNewRoom() {
    Modals.close("modal-room-code");
    if (this._pendingOpenRoomId) window.Router.openRoom(this._pendingOpenRoomId);
  },

  // ---------- Join by code ----------
  openJoinModal() {
    document.getElementById("join-room-code").value = "";
    Modals.open("modal-join-room");
  },
  async joinByCode() {
    const code = document.getElementById("join-room-code").value.trim().toUpperCase();
    if (code.length < 4) return toast("Enter a valid code", "error");
    const q = query(collection(db, "rooms"), where("code", "==", code));
    const snap = await getDocs(q);
    if (snap.empty) return toast("No Room found with that code", "error");
    const roomDoc = snap.docs[0];
    if (!roomDoc.data().memberUids.includes(State.user.uid)) {
      await updateDoc(doc(db, "rooms", roomDoc.id), { memberUids: [...roomDoc.data().memberUids, State.user.uid] });
      toast(`Joined "${roomDoc.data().name}"`, "success");
    }
    Modals.close("modal-join-room");
    window.Router.openRoom(roomDoc.id);
  },

  // ---------- Lists: My Rooms + Discover (live-synced across devices) ----------
  subscribeMyRooms() {
    if (!State.user) return;
    roomsUnsub?.();
    const q = query(collection(db, "rooms"), where("memberUids", "array-contains", State.user.uid));
    roomsUnsub = onSnapshot(q, (snap) => {
      State.rooms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      document.getElementById("count-rooms").textContent = State.rooms.length;
      this.renderRoomsGrid();
    });
  },
  renderRoomsGrid() {
    const grid = document.getElementById("rooms-grid");
    if (!grid) return;
    if (!State.rooms.length) {
      grid.innerHTML = emptyState("No Rooms yet", "Create your first Room to start a Gallery.");
      return;
    }
    grid.innerHTML = State.rooms.map(roomCardHTML).join("");
  },
  async renderDiscoverGrid() {
    const grid = document.getElementById("discover-grid");
    const q = query(collection(db, "rooms"), where("isPrivate", "==", false), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const rooms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!rooms.length) { grid.innerHTML = emptyState("Nothing public yet", "Public Rooms will show up here."); return; }
    grid.innerHTML = rooms.map(roomCardHTML).join("");
  },

  // ---------- Members ----------
  async openMembersModal() {
    Modals.open("modal-members");
    await this.refreshMembersModal();
  },
  async refreshMembersModal() {
    const roomDoc = await getDoc(doc(db, "rooms", State.currentRoomId));
    const room = roomDoc.data();
    const list = document.getElementById("members-list");
    const rows = await Promise.all(room.memberUids.map(async (mUid) => {
      const uDoc = await getDoc(doc(db, "users", mUid));
      const u = uDoc.data() || { name: "Unknown", username: "unknown" };
      const isOwner = mUid === room.ownerUid;
      return `<div class="member-row">
        <div class="avatar" style="width:32px;height:32px;font-size:11px;background:${u.avatarColor || "#c9a15a"}">${(u.name || "?").slice(0,2).toUpperCase()}</div>
        <div class="m-info"><div class="m-name">${u.name || "Unknown"}</div><div class="m-role">@${u.username || "unknown"}${isOwner ? " · Owner" : ""}</div></div>
        ${(!isOwner && State.user.uid === room.ownerUid) ? `<button class="btn-icon" style="width:30px;height:30px" onclick="RoomsUI.removeMember('${mUid}')">✕</button>` : ""}
      </div>`;
    }));
    list.innerHTML = rows.join("");
  },
  async removeMember(mUid) {
    await updateDoc(doc(db, "rooms", State.currentRoomId), { memberUids: arrayRemove(mUid) });
    toast("Member removed");
    this.refreshMembersModal();
  },

  // ---------- Room settings ----------
  openRoomSettings() {
    const room = State.currentRoom;
    document.getElementById("edit-room-name").value = room.name;
    document.getElementById("toggle-room-public").classList.toggle("on", !room.isPrivate);
    document.getElementById("room-settings-code").textContent = room.code;
    Modals.open("modal-room-settings");
  },
  toggleRoomPublic() {
    document.getElementById("toggle-room-public").classList.toggle("on");
  },
  async regenerateCode() {
    const newCode = generateRoomCode();
    document.getElementById("room-settings-code").textContent = newCode;
    await updateDoc(doc(db, "rooms", State.currentRoomId), { code: newCode });
    toast("New access code generated");
  },
  async saveRoomSettings() {
    const name = document.getElementById("edit-room-name").value.trim();
    const isPrivate = !document.getElementById("toggle-room-public").classList.contains("on");
    await updateDoc(doc(db, "rooms", State.currentRoomId), { name, isPrivate });
    toast("Room updated", "success");
    Modals.close("modal-room-settings");
    window.Router.openRoom(State.currentRoomId);
  },
  async leaveOrDeleteRoom() {
    const room = State.currentRoom;
    if (room.ownerUid === State.user.uid) {
      if (!confirm(`Delete "${room.name}" for everyone? This cannot be undone.`)) return;
      await deleteDoc(doc(db, "rooms", State.currentRoomId));
      toast("Room deleted");
    } else {
      if (!confirm(`Leave "${room.name}"?`)) return;
      await updateDoc(doc(db, "rooms", State.currentRoomId), { memberUids: arrayRemove(State.user.uid) });
      toast("You left the Room");
    }
    Modals.close("modal-room-settings");
    window.Router.go("rooms");
  }
};
window.RoomsUI = RoomsUI;

function roomCardHTML(room) {
  return `<div class="room-card" onclick="Router.openRoom('${room.id}')">
    <div class="room-cover">
      ${room.coverImage ? `<img src="${room.coverImage}" alt="">` : ""}
      <span class="room-badge ${room.isPrivate ? "private" : "public"}">${room.isPrivate ? "🔒 Private" : "🌐 Public"}</span>
    </div>
    <div class="room-body">
      <h4>${escapeHtml(room.name)}</h4>
      <div class="room-meta"><span>${room.memberUids?.length || 1} member${room.memberUids?.length === 1 ? "" : "s"}</span><span>${room.createdAt ? formatDate(room.createdAt.toDate ? room.createdAt.toDate() : Date.now()) : ""}</span></div>
    </div>
  </div>`;
}
function emptyState(title, sub) {
  return `<div class="empty-state" style="grid-column:1/-1">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
    <div style="font-weight:600;color:var(--paper-dim);margin-bottom:4px">${title}</div><div>${sub}</div>
  </div>`;
}
function escapeHtml(s = "") { return s.replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
