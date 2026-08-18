// ============================================================================
// PICTURE EDITOR — appears right after capture/selection, before anything
// is uploaded (feature: "edit the image before you upload it to the gallery").
// ============================================================================
import { State } from "./utils.js";
import { FILTERS } from "./camera.js";

let queue = [];       // [{ dataUrl }]
let index = 0;
let img = new Image();
let edits = {};        // per-photo edit state, keyed by index
let imgCache = {};     // loaded Image objects, keyed by index (needed to export the whole queue)

function freshEdits() {
  return { filterId: "none", brightness: 100, contrast: 100, saturation: 100, warmth: 0, vignette: 0, rotation: 0, flipH: false, cropRatio: null, caption: "" };
}

export const EditorUI = {
  open(dataUrls) {
    queue = dataUrls.map(d => ({ dataUrl: d }));
    index = 0;
    edits = {};
    imgCache = {};
    document.getElementById("screen-editor").classList.add("active");
    document.querySelectorAll(".screen").forEach(s => { if (s.id !== "screen-editor") s.classList.remove("active"); });
    this.renderFilterGrid();
    this.loadCurrent();
  },
  close() {
    document.getElementById("screen-editor").classList.remove("active");
    window.Router.go(State.currentRoomId ? "room" : "menu");
  },

  loadCurrent() {
    if (!edits[index]) edits[index] = freshEdits();
    document.getElementById("editor-counter").textContent = `Editing photo ${index + 1} of ${queue.length}`;
    document.getElementById("editor-caption").value = edits[index].caption;
    if (imgCache[index]) {
      img = imgCache[index];
      this.renderCanvas();
    } else {
      img = new Image();
      img.onload = () => { imgCache[index] = img; this.renderCanvas(); };
      img.src = queue[index].dataUrl;
    }
    this.syncSlidersToState();
  },
  syncSlidersToState() {
    const e = edits[index];
    document.getElementById("e-brightness").value = e.brightness;
    document.getElementById("e-contrast").value = e.contrast;
    document.getElementById("e-saturation").value = e.saturation;
    document.getElementById("e-warmth").value = e.warmth;
    document.getElementById("e-vignette").value = e.vignette;
  },

  switchTab(name) {
    document.querySelectorAll(".editor-tab").forEach(t => t.classList.toggle("active", t.dataset.panel === name));
    document.querySelectorAll(".editor-panel").forEach(p => p.hidden = p.id !== `panel-${name}`);
  },

  renderFilterGrid() {
    const grid = document.getElementById("editor-filter-grid");
    grid.innerHTML = FILTERS.map(f => `
      <div class="filter-chip" onclick="EditorUI.setFilter('${f.id}')" style="cursor:pointer">
        <div class="filter-thumb" style="filter:${f.css};width:100%;aspect-ratio:1/1;height:auto;background:#333"></div>
        <span>${f.name}</span>
      </div>`).join("");
  },
  setFilter(id) {
    edits[index].filterId = id;
    this.renderCanvas();
  },

  // Reads all sliders + captures caption, then redraws the canvas.
  renderCanvas() {
    const e = edits[index];
    e.brightness = +document.getElementById("e-brightness").value;
    e.contrast = +document.getElementById("e-contrast").value;
    e.saturation = +document.getElementById("e-saturation").value;
    e.warmth = +document.getElementById("e-warmth").value;
    e.vignette = +document.getElementById("e-vignette").value;
    document.getElementById("v-brightness").textContent = e.brightness;
    document.getElementById("v-contrast").textContent = e.contrast;
    document.getElementById("v-saturation").textContent = e.saturation;
    document.getElementById("v-warmth").textContent = e.warmth;
    document.getElementById("v-vignette").textContent = e.vignette;

    const canvas = document.getElementById("editor-canvas");
    drawEditedImage(img, e, canvas);
  },

  rotate(deg) {
    edits[index].rotation = (edits[index].rotation + deg + 360) % 360;
    this.renderCanvas();
  },
  flip() {
    edits[index].flipH = !edits[index].flipH;
    this.renderCanvas();
  },
  setCropRatio(ratio, btn) {
    // Sets a target aspect ratio; applied by cropping the exported canvas centrally.
    edits[index].cropRatio = ratio;
    document.querySelectorAll("#panel-crop .crop-ratios .chip").forEach(b => b.classList.remove("active"));
    (btn || window.event?.target)?.classList.add("active");
  },

  resetEdits() {
    edits[index] = freshEdits();
    this.syncSlidersToState();
    this.renderCanvas();
    document.getElementById("editor-caption").value = "";
  },

  // Advance to the next queued photo, or finish and hand off to the
  // fancy upload confirmation (feature: confirmation before uploading).
  proceedToUpload() {
    edits[index].caption = document.getElementById("editor-caption").value.trim();
    if (index < queue.length - 1) {
      index++;
      this.loadCurrent();
      return;
    }
    // Export every edited photo to a final data URL. Each photo is redrawn
    // from its own cached Image + edit state (not the on-screen canvas),
    // so exporting photo 1 isn't affected by having since edited photo 2.
    const finals = queue.map((q, i) => ({ dataUrl: exportEdited(imgCache[i], edits[i]), caption: edits[i].caption }));
    document.getElementById("screen-editor").classList.remove("active");
    window.GalleryUI.openUploadConfirmation(finals);
  }
};
window.EditorUI = EditorUI;

// Shared draw routine used by both the live editor canvas and export.
function drawEditedImage(image, e, canvas) {
  const rotated90 = Math.abs(e.rotation % 180) === 90;
  const w = rotated90 ? image.height : image.width;
  const h = rotated90 ? image.width : image.height;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const filterPreset = FILTERS.find(f => f.id === e.filterId)?.css || "";
  const warmthCss = e.warmth !== 0 ? `sepia(${Math.abs(e.warmth) / 100}) hue-rotate(${e.warmth > 0 ? 0 : 180}deg)` : "";
  ctx.filter = `${filterPreset} brightness(${e.brightness}%) contrast(${e.contrast}%) saturate(${e.saturation}%) ${warmthCss}`.trim();

  ctx.translate(w / 2, h / 2);
  ctx.rotate((e.rotation * Math.PI) / 180);
  if (e.flipH) ctx.scale(-1, 1);
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  ctx.restore();

  if (e.vignette > 0) {
    const grad = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)/3, w/2, h/2, Math.max(w,h)/1.3);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${e.vignette/140})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

// Renders the final image full-quality onto an offscreen canvas, applying
// the chosen crop ratio (a centered crop) if one was picked.
function exportEdited(image, e) {
  const full = document.createElement("canvas");
  drawEditedImage(image, e, full);
  if (!e.cropRatio) return full.toDataURL("image/jpeg", State.settings.uploadQuality);

  const targetRatio = e.cropRatio;
  const srcRatio = full.width / full.height;
  let cw = full.width, ch = full.height, sx = 0, sy = 0;
  if (srcRatio > targetRatio) { cw = full.height * targetRatio; sx = (full.width - cw) / 2; }
  else { ch = full.width / targetRatio; sy = (full.height - ch) / 2; }
  const out = document.createElement("canvas");
  out.width = cw; out.height = ch;
  out.getContext("2d").drawImage(full, sx, sy, cw, ch, 0, 0, cw, ch);
  return out.toDataURL("image/jpeg", State.settings.uploadQuality);
}
