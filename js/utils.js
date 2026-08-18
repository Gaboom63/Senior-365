// ============================================================================
// UTILS — shared state, toasts, modal plumbing, id/code generation, zipping
// ============================================================================

// ---------- Global in-memory app state (mirrors what's synced in Firestore) ----------
export const State = {
  user: null,          // { uid, username, name, email, avatarColor }
  rooms: [],           // Rooms the signed-in user belongs to
  currentRoomId: null,
  currentRoom: null,
  currentFolderId: null,
  images: [],           // images for the currently open room
  folders: [],           // folders for the currently open room
  selection: new Set(),  // selected image ids in gallery select-mode
  selectMode: false,
  pendingCaptures: [],   // photos captured/picked, queued for the editor -> upload flow
  editorIndex: 0,
  settings: {
    theme: "dark",
    accent: "brass",
    gridSize: 190,
    defaultFilter: "none",
    mirrorFront: true,
    gridLines: false,
    confirmUpload: true,
    uploadQuality: 0.85,
    wifiOnly: false,
    showPlaceholders: true,
    autoZip: true,
    notifyPhoto: true,
    notifyMember: true,
    showName: true,
    imgbbKey: ""
  }
};

window.State = State;

// ---------- Toasts ----------
export function toast(message, type = "") {
  const stack = document.getElementById("toast-stack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// ---------- Modal helpers ----------
export const Modals = {
  open(id) {
    document.getElementById(id)?.classList.add("open");
    document.body.classList.add("no-scroll");
  },
  close(id) {
    document.getElementById(id)?.classList.remove("open");
    document.body.classList.remove("no-scroll");
  }
};
window.Modals = Modals;

// ---------- ID / code generation ----------
export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

// 6-character human-friendly Room access code (feature: private room codes)
export function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export function initialsFor(name = "?") {
  return name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
}

export function formatDate(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

// ---------- Download helpers (feature: download + mass-select zip download) ----------
export async function downloadSingle(url, filename) {
  const res = await fetch(url);
  const blob = await res.blob();
  triggerBlobDownload(blob, filename);
}

// Mass-select download: zips automatically when more than one file is chosen,
// downloads directly (no zip) when only one is selected.
export async function downloadMany(items, onProgress) {
  if (items.length === 1) {
    await downloadSingle(items[0].url, items[0].filename);
    onProgress?.(1, 1);
    return;
  }
  const zip = new JSZip();
  let done = 0;
  for (const item of items) {
    const res = await fetch(item.url);
    const blob = await res.blob();
    zip.file(item.filename, blob);
    done++;
    onProgress?.(done, items.length);
  }
  const content = await zip.generateAsync({ type: "blob" }, (meta) => {
    onProgress?.(items.length, items.length, meta.percent);
  });
  triggerBlobDownload(content, `aperture-photos-${Date.now()}.zip`);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------- Persisted settings/theme (device-local; account profile syncs separately) ----------
export function loadLocalSettings() {
  try {
    const raw = localStorage.getItem("aperture_settings");
    if (raw) Object.assign(State.settings, JSON.parse(raw));
  } catch (e) { /* ignore corrupted local settings */ }
}
export function saveLocalSettings() {
  localStorage.setItem("aperture_settings", JSON.stringify(State.settings));
}
