// ============================================================================
// CAMERA — live preview with real-time filters (feature: "camera area with
// a lot of filters"), capture, camera flip, and "upload from library".
// ============================================================================
import { State, toast } from "./utils.js";

// Filter presets applied live to the <video> preview via CSS `filter`, and
// baked into the captured frame via the same string on the canvas context.
export const FILTERS = [
  { id: "none",     name: "Original",  css: "" },
  { id: "noir",     name: "Noir",      css: "grayscale(1) contrast(1.15) brightness(0.95)" },
  { id: "vivid",    name: "Vivid",     css: "saturate(1.6) contrast(1.1)" },
  { id: "film",     name: "Film",      css: "sepia(.18) contrast(1.05) saturate(1.15) brightness(1.02)" },
  { id: "warm",     name: "Warm",      css: "sepia(.25) saturate(1.3) brightness(1.05)" },
  { id: "cool",     name: "Cool",      css: "saturate(1.1) hue-rotate(-12deg) brightness(1.02)" },
  { id: "fade",     name: "Fade",      css: "contrast(.85) saturate(.7) brightness(1.08)" },
  { id: "mono",     name: "Mono",      css: "grayscale(1)" },
  { id: "vintage",  name: "Vintage",   css: "sepia(.35) contrast(.95) saturate(.85) brightness(.98)" },
  { id: "dramatic", name: "Dramatic",  css: "contrast(1.35) saturate(1.2) brightness(.92)" },
  { id: "dream",    name: "Dream",     css: "brightness(1.12) saturate(1.15) blur(.3px)" },
  { id: "noir-red", name: "Crimson",   css: "grayscale(.4) sepia(.3) hue-rotate(-30deg) saturate(1.8)" }
];

let stream = null;
let facingMode = "user";
let activeFilterId = "none";

export const CameraUI = {
  async open(roomId) {
    document.getElementById("screen-camera").classList.add("active");
    document.getElementById("camera-room-chip").textContent = State.currentRoom ? State.currentRoom.name : "No room selected";
    activeFilterId = State.settings.defaultFilter || "none";
    this.renderFilterRail();
    await this.startStream();
  },

  async startStream() {
    try {
      stream?.getTracks().forEach(t => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: false });
      const video = document.getElementById("camera-video");
      video.srcObject = stream;
      video.style.transform = (facingMode === "user" && State.settings.mirrorFront) ? "scaleX(-1)" : "none";
      this.applyLiveFilter();
    } catch (e) {
      toast("Camera unavailable — use 'upload from device' instead", "error");
    }
  },

  flipCamera() {
    facingMode = facingMode === "user" ? "environment" : "user";
    this.startStream();
  },

  close() {
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    document.getElementById("screen-camera").classList.remove("active");
    window.Router.go(State.currentRoomId ? "room" : "menu");
  },

  toggleAdjust() {
    document.getElementById("camera-adjust-rail").classList.toggle("open");
  },

  renderFilterRail() {
    const rail = document.getElementById("filter-rail");
    rail.innerHTML = FILTERS.map(f => `
      <div class="filter-chip ${f.id === activeFilterId ? "active" : ""}" onclick="CameraUI.selectFilter('${f.id}')">
        <div class="filter-thumb" style="filter:${f.css}"><img src="data:image/svg+xml;utf8,${encodeURIComponent(swatchSvg())}"></div>
        <span>${f.name}</span>
      </div>`).join("");
  },
  selectFilter(id) {
    activeFilterId = id;
    this.renderFilterRail();
    this.applyLiveFilter();
  },

  applyLiveFilter() {
    const preset = FILTERS.find(f => f.id === activeFilterId)?.css || "";
    const b = document.getElementById("cam-brightness").value;
    const c = document.getElementById("cam-contrast").value;
    const s = document.getElementById("cam-saturation").value;
    const manual = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
    document.getElementById("camera-video").style.filter = `${preset} ${manual}`;
  },

  currentFilterCss() {
    const preset = FILTERS.find(f => f.id === activeFilterId)?.css || "";
    const b = document.getElementById("cam-brightness").value;
    const c = document.getElementById("cam-contrast").value;
    const s = document.getElementById("cam-saturation").value;
    return `${preset} brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
  },

  // Bake the live filter into the captured still, then hand off to the editor.
  capture() {
    const video = document.getElementById("camera-video");
    const canvas = document.getElementById("camera-canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.filter = this.currentFilterCss();
    if (video.style.transform.includes("scaleX(-1)")) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
    State.pendingCaptures = [dataUrl];
    stream?.getTracks().forEach(t => t.stop());
    document.getElementById("screen-camera").classList.remove("active");
    window.EditorUI.open(State.pendingCaptures);
  },

  // "Upload from device" — feeds one or more local files straight into the editor.
  pickFromLibrary() {
    document.getElementById("file-input-camera").click();
  },
  handleFilePick(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    Promise.all(files.map(fileToDataUrl)).then(dataUrls => {
      State.pendingCaptures = dataUrls;
      stream?.getTracks().forEach(t => t.stop());
      document.getElementById("screen-camera").classList.remove("active");
      window.EditorUI.open(dataUrls);
    });
    e.target.value = "";
  }
};
window.CameraUI = CameraUI;

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function swatchSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><rect width="56" height="56" fill="#3a3d46"/><circle cx="28" cy="24" r="10" fill="#8b8d96"/><rect y="38" width="56" height="18" fill="#2b2d34"/></svg>`;
}
