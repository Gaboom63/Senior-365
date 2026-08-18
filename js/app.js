// ============================================================================
// APP — screen router + boot sequence that wires every feature module together.
// ============================================================================
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { State, toast } from "./utils.js";
import { RoomsUI } from "./rooms.js";
import { GalleryUI } from "./gallery.js";
import { CameraUI } from "./camera.js";
import { SettingsUI } from "./settings.js";
import { ProfilesUI } from "./profiles.js";

const SCREEN_IDS = ["menu", "rooms", "discover", "room", "settings"];

export const Router = {
  go(screen, settingsTab) {
    document.querySelectorAll("#app-shell .screen").forEach(s => s.classList.remove("active"));
    document.getElementById(`screen-${screen}`)?.classList.add("active");
    document.querySelectorAll(".mobile-tabbar button").forEach(b => b.classList.toggle("active", b.dataset.tab === screen));
    window.scrollTo(0, 0);

    if (screen === "rooms") RoomsUI.renderRoomsGrid();
    if (screen === "discover") RoomsUI.renderDiscoverGrid();
    if (screen === "settings") {
      SettingsUI.switchTab(settingsTab || "profile");
      ProfilesUI.renderSwatches();
    }
  },

  async openRoom(roomId) {
    const roomDoc = await getDoc(doc(db, "rooms", roomId));
    if (!roomDoc.exists()) return toast("Room not found", "error");
    State.currentRoomId = roomId;
    State.currentRoom = roomDoc.data();
    State.currentFolderId = "all";
    State.selectMode = false;
    State.selection.clear();

    document.getElementById("room-title").textContent = State.currentRoom.name;
    document.getElementById("room-tag-privacy").textContent = State.currentRoom.isPrivate ? "🔒 Private" : "🌐 Public";
    document.getElementById("room-tag-members").textContent = `${State.currentRoom.memberUids.length} members`;

    GalleryUI.subscribe(roomId);
    document.getElementById("btn-select-mode").classList.remove("active");
    document.getElementById("btn-select-all").style.display = "none";
    document.getElementById("btn-download-selected").style.display = "none";

    document.querySelectorAll("#app-shell .screen").forEach(s => s.classList.remove("active"));
    document.getElementById("screen-room").classList.add("active");
    window.scrollTo(0, 0);
  },

  openCamera(roomId) {
    if (!roomId) return toast("Open or create a Room first", "error");
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById("screen-camera").classList.add("active");
    CameraUI.open(roomId);
  },
  openCameraFromMenu() {
    if (State.currentRoomId) return this.openCamera(State.currentRoomId);
    if (State.rooms.length) { this.openRoom(State.rooms[0].id).then(() => this.openCamera(State.rooms[0].id)); return; }
    toast("Create a Room first, then shoot into it", "error");
    RoomsUI.openCreateModal();
  }
};
window.Router = Router;

// ---------- Iris button decorative blades (signature visual element) ----------
function buildIrisBlades() {
  const wrap = document.getElementById("iris-blades");
  if (!wrap) return;
  const bladeCount = 8;
  for (let i = 0; i < bladeCount; i++) {
    const blade = document.createElement("div");
    blade.className = "blade";
    blade.style.transform = `rotate(${(360 / bladeCount) * i}deg)`;
    wrap.appendChild(blade);
  }
}

// ---------- Boot sequence: runs once the person is signed in ----------
window.addEventListener("aperture:signed-in", () => {
  SettingsUI.init();
  RoomsUI.subscribeMyRooms();
  Router.go("menu");
});

buildIrisBlades();
