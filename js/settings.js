// ============================================================================
// SETTINGS — every user-facing preference lives here (feature: "a nice
// settings menu for settings you believe would benefit this type of thing").
// ============================================================================
import { State, saveLocalSettings, loadLocalSettings, toast } from "./utils.js";
import { FILTERS } from "./camera.js";
import { GalleryUI } from "./gallery.js";

const ACCENTS = [
  { id: "brass", color: "#c9a15a" },
  { id: "teal", color: "#4fb8a6" },
  { id: "rose", color: "#d68a8f" },
  { id: "violet", color: "#a48add" }
];

export const SettingsUI = {
  init() {
    loadLocalSettings();
    this.applyTheme();
    this.populateDefaultFilterDropdown();
    this.renderAccentSwatches();
    this.syncTogglesFromState();
  },

  switchTab(tab) {
    document.querySelectorAll(".settings-nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".settings-section").forEach(s => s.classList.toggle("active", s.id === `settings-${tab}`));
  },

  // ---------- Appearance ----------
  toggleDark() {
    State.settings.theme = State.settings.theme === "dark" ? "light" : "dark";
    document.getElementById("toggle-dark").classList.toggle("on", State.settings.theme === "dark");
    this.applyTheme();
    this.save();
  },
  applyTheme() {
    document.documentElement.setAttribute("data-theme", State.settings.theme);
    document.documentElement.setAttribute("data-accent", State.settings.accent === "brass" ? "" : State.settings.accent);
    document.documentElement.style.setProperty("--grid-min", `${State.settings.gridSize}px`);
  },
  renderAccentSwatches() {
    const wrap = document.getElementById("accent-swatches");
    if (!wrap) return;
    wrap.innerHTML = ACCENTS.map(a => `<div class="swatch ${State.settings.accent === a.id ? "active" : ""}" style="background:${a.color}" onclick="SettingsUI.setAccent('${a.id}')"></div>`).join("");
  },
  setAccent(id) {
    State.settings.accent = id;
    this.applyTheme();
    this.renderAccentSwatches();
    this.save();
  },
  setDensity(px) {
    State.settings.gridSize = +px;
    this.applyTheme();
    this.save();
    GalleryUI.render();
  },

  // ---------- Camera & upload ----------
  populateDefaultFilterDropdown() {
    const sel = document.getElementById("default-filter");
    if (!sel) return;
    sel.innerHTML = FILTERS.map(f => `<option value="${f.id}">${f.name}</option>`).join("");
    sel.value = State.settings.defaultFilter;
  },

  // Generic boolean-toggle handler shared by most switches on the page.
  toggleSimple(elId, stateKey) {
    const el = document.getElementById(elId);
    const on = !el.classList.contains("on");
    el.classList.toggle("on", on);
    State.settings[stateKey] = on;
    this.save();
    if (stateKey === "showPlaceholders") GalleryUI.render?.();
  },
  syncTogglesFromState() {
    const map = {
      "toggle-mirror": "mirrorFront", "toggle-gridlines": "gridLines",
      "toggle-confirm": "confirmUpload", "toggle-wifi": "wifiOnly",
      "toggle-placeholders": "showPlaceholders", "toggle-autozip": "autoZip",
      "toggle-notif-photo": "notifyPhoto", "toggle-notif-member": "notifyMember",
      "toggle-showname": "showName"
    };
    Object.entries(map).forEach(([elId, key]) => {
      document.getElementById(elId)?.classList.toggle("on", !!State.settings[key]);
    });
    document.getElementById("toggle-dark")?.classList.toggle("on", State.settings.theme === "dark");
    const densitySel = document.getElementById("density-select");
    if (densitySel) densitySel.value = String(State.settings.gridSize);

    const imgbbInput = document.getElementById("setting-imgbb-key");
    if (imgbbInput) imgbbInput.value = State.settings.imgbbKey || "";
  },

  save() {
    State.settings.defaultFilter = document.getElementById("default-filter")?.value || State.settings.defaultFilter;
    State.settings.uploadQuality = +(document.getElementById("upload-quality")?.value || State.settings.uploadQuality);
    
    const imgbbInput = document.getElementById("setting-imgbb-key");
    if (imgbbInput) State.settings.imgbbKey = imgbbInput.value.trim();

    saveLocalSettings();
  },

  exportData() {
    const blob = new Blob([JSON.stringify({ user: State.user, settings: State.settings, rooms: State.rooms }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "aperture-data.json"; a.click();
    toast("Data exported");
  }
};
window.SettingsUI = SettingsUI;
