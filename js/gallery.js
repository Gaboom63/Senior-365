// ============================================================================
// GALLERY — grid rendering, folders, selection/download, uploads, lightbox.
//
// Data model:
//   rooms/{roomId}/folders/{folderId} = { name, isDefault, createdAt }
//   rooms/{roomId}/images/{imageId}   = { url, storagePath, folderId,
//                                          uploadedBy, uploaderName,
//                                          caption, createdAt }
//   Storage path: rooms/{roomId}/{imageId}.jpg
// ============================================================================
import { db } from "./firebase-config.js";
import {
  collection, doc, setDoc, deleteDoc, onSnapshot, serverTimestamp, getDoc
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { State, toast, uid, downloadMany, Modals } from "./utils.js";

let imagesUnsub = null, foldersUnsub = null;
let lightboxIndex = 0;

export const GalleryUI = {
  // ---------- Live sync for the open Room (feature: sync images to account/group) ----------
  subscribe(roomId) {
    imagesUnsub?.(); foldersUnsub?.();
    imagesUnsub = onSnapshot(collection(db, "rooms", roomId, "images"), (snap) => {
      State.images = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      document.getElementById("room-tag-count").textContent = `${State.images.length} photo${State.images.length === 1 ? "" : "s"}`;
      this.render();
    });
    foldersUnsub = onSnapshot(collection(db, "rooms", roomId, "folders"), (snap) => {
      State.folders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      this.renderFolderStrip();
    });
  },

  // ---------- Folders (feature: add folders inside gallery to sort pictures) ----------
  renderFolderStrip() {
    const strip = document.getElementById("folder-strip");
    if (!strip) return;
    const chips = State.folders.map(f => {
      const count = State.images.filter(i => (i.folderId || "all") === f.id).length;
      const active = (State.currentFolderId || "all") === f.id;
      return `<div class="folder-chip ${active ? "active" : ""}" onclick="GalleryUI.selectFolder('${f.id}')">
        📁 ${f.name} <span class="fc-count">${count}</span>
      </div>`;
    }).join("");
    strip.innerHTML = chips + `<div class="folder-chip new-folder" onclick="GalleryUI.openNewFolderModal()">+ New folder</div>`;
    this.populateFolderDropdown();
  },
  selectFolder(id) {
    State.currentFolderId = id;
    this.renderFolderStrip();
    this.render();
  },
  openNewFolderModal() {
    document.getElementById("new-folder-name").value = "";
    Modals.open("modal-new-folder");
  },
  async createFolder() {
    const name = document.getElementById("new-folder-name").value.trim();
    if (!name) return;
    await setDoc(doc(db, "rooms", State.currentRoomId, "folders", uid("folder")), { name, isDefault: false, createdAt: serverTimestamp() });
    Modals.close("modal-new-folder");
    toast("Folder created", "success");
  },
  populateFolderDropdown() {
    const sel = document.getElementById("confirm-upload-folder");
    if (!sel) return;
    sel.innerHTML = State.folders.map(f => `<option value="${f.id}">${f.name}</option>`).join("");
  },

  // ---------- Grid rendering with placeholder "unexposed frame" tiles ----------
  render() {
    const grid = document.getElementById("gallery-grid");
    if (!grid) return;
    const folderId = State.currentFolderId || "all";
    let items = folderId === "all" ? State.images : State.images.filter(i => (i.folderId || "all") === folderId);

    const sort = document.getElementById("sort-select")?.value || "new";
    items = [...items].sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return sort === "new" ? tb - ta : ta - tb;
    });

    let html = items.map((img, i) => `
      <div class="g-item ${State.selection.has(img.id) ? "selected" : ""}" data-id="${img.id}"
           onclick="GalleryUI.onItemClick('${img.id}', ${i})">
        <img src="${img.url}" alt="${(img.caption || "").replace(/"/g,'&quot;')}" loading="lazy">
        <div class="g-check">✓</div>
        <div class="g-meta">${img.uploaderName || "Guest"}${img.caption ? " · " + img.caption : ""}</div>
      </div>`).join("");

    // Fill remaining row space with placeholder tiles so the grid never
    // looks sparse (feature: placeholder boxes when not enough images).
    if (State.settings.showPlaceholders) {
      const colWidth = State.settings.gridSize || 190;
      const gridWidth = grid.clientWidth || window.innerWidth - 48;
      const perRow = Math.max(1, Math.floor(gridWidth / (colWidth + 10)));
      const remainder = items.length % perRow;
      const toFill = items.length === 0 ? perRow * 2 : (remainder === 0 ? 0 : perRow - remainder);
      for (let i = 0; i < toFill; i++) {
        html += `<div class="g-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg></div>`;
      }
    }
    grid.innerHTML = html;
    this._visibleItems = items;
  },

  onItemClick(id, index) {
    if (State.selectMode) this.toggleSelect(id);
    else this.openLightbox(index);
  },

  // ---------- Selection + download (feature: mass select, auto-zip) ----------
  toggleSelectMode() {
    State.selectMode = !State.selectMode;
    State.selection.clear();
    document.getElementById("btn-select-mode").classList.toggle("active", State.selectMode);
    document.getElementById("btn-select-all").style.display = State.selectMode ? "inline-flex" : "none";
    document.getElementById("btn-download-selected").style.display = "none";
    document.getElementById("gallery-grid").classList.toggle("select-mode", State.selectMode);
    this.render();
  },
  toggleSelect(id) {
    State.selection.has(id) ? State.selection.delete(id) : State.selection.add(id);
    document.querySelector(`.g-item[data-id="${id}"]`)?.classList.toggle("selected");
    document.getElementById("btn-download-selected").style.display = State.selection.size ? "inline-flex" : "none";
    document.getElementById("btn-download-selected").textContent = `⬇ Download (${State.selection.size})`;
  },
  selectAll() {
    (this._visibleItems || []).forEach(i => State.selection.add(i.id));
    this.render();
    document.getElementById("btn-download-selected").style.display = "inline-flex";
    document.getElementById("btn-download-selected").textContent = `⬇ Download (${State.selection.size})`;
  },
  async downloadSelected() {
    const items = State.images.filter(i => State.selection.has(i.id))
      .map(i => ({ url: i.url, filename: `${i.id}.jpg` }));
    if (!items.length) return;
    toast(items.length > 1 ? `Zipping ${items.length} photos…` : "Downloading…");
    await downloadMany(items);
    toast("Download ready", "success");
  },

  // ---------- Lightbox ----------
  openLightbox(index) {
    lightboxIndex = index;
    const img = this._visibleItems[index];
    document.getElementById("lightbox-img").src = img.url;
    document.getElementById("lightbox-caption").textContent = img.caption || "";
    document.getElementById("lightbox-meta").textContent = `${img.uploaderName || "Guest"} · ${img.createdAt?.toDate ? img.createdAt.toDate().toLocaleDateString() : ""}`;
    document.getElementById("lightbox").classList.add("open");
    document.body.classList.add("no-scroll");
  },
  closeLightbox() {
    document.getElementById("lightbox").classList.remove("open");
    document.body.classList.remove("no-scroll");
  },
  async downloadOne() {
    const img = this._visibleItems[lightboxIndex];
    toast("Downloading…");
    await downloadMany([{ url: img.url, filename: `${img.id}.jpg` }]);
  },
  async deleteOne() {
      const img = this._visibleItems[lightboxIndex];
      if (!confirm("Delete this photo for everyone in the Room?")) return;
      
      // Delete the database reference so it disappears from the gallery
      await deleteDoc(doc(db, "rooms", State.currentRoomId, "images", img.id));
            
      toast("Photo deleted");
      this.closeLightbox();
    },

  // ---------- Upload flow: fancy confirmation -> Storage + Firestore write ----------
  // Called by EditorUI after the user finishes editing their photo(s).
  openUploadConfirmation(dataUrls) {
    this._toUpload = dataUrls; // array of { dataUrl, caption }
    document.getElementById("confirm-upload-title").textContent =
      dataUrls.length > 1 ? `Add ${dataUrls.length} photos to "${State.currentRoom.name}"?` : `Add this photo to "${State.currentRoom.name}"?`;
    document.getElementById("confirm-upload-sub").textContent =
      State.currentRoom.isPrivate ? "Only members with the access code can see it." : "Everyone can see it — this Room is public.";
    document.getElementById("confirm-upload-thumbs").innerHTML = dataUrls.map(d => `<img src="${d.dataUrl}">`).join("");
    this.populateFolderDropdown();
    document.getElementById("confirm-upload-folder").value = State.currentFolderId && State.currentFolderId !== "all" ? State.currentFolderId : "all";
    document.getElementById("upload-progress-track").style.display = "none";
    if (State.settings.confirmUpload) {
      Modals.open("modal-confirm-upload");
    } else {
      this.confirmUpload();
    }
  },
  async confirmUpload() {
    const items = this._toUpload || [];
    if (!items.length) return;

    // Check if the key exists before trying to upload
    const apiKey = State.settings.imgbbKey;
    if (!apiKey) {
      toast("Please set your ImgBB API Key in Settings first", "error");
      Modals.close("modal-confirm-upload");
      return;
    }

    const folderId = document.getElementById("confirm-upload-folder").value || "all";
    const track = document.getElementById("upload-progress-track");
    const fill = document.getElementById("upload-progress-fill");
    track.style.display = "block";
    document.getElementById("confirm-upload-btn").textContent = "Uploading…";

    for (let i = 0; i < items.length; i++) {
      const imageId = uid("img");
      
      // Strip the prefix from the canvas export
      const base64Data = items[i].dataUrl.split(',')[1];
      
      const formData = new FormData();
      formData.append("image", base64Data);

      try {
        // Use the saved API key here
        const res = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
          method: "POST",
          body: formData
        });
        
        const data = await res.json();
        if (!data.success) throw new Error(data.error?.message || "Upload failed");
        
        const url = data.data.url;
        const storagePath = "imgbb";

        // Save the Firestore record
        await setDoc(doc(db, "rooms", State.currentRoomId, "images", imageId), {
          url, storagePath, folderId,
          uploadedBy: State.user.uid,
          uploaderName: State.settings.showName ? State.user.name : "Guest",
          caption: items[i].caption || "",
          createdAt: serverTimestamp()
        });
      } catch (err) {
        console.error(err);
        toast("Upload failed for photo " + (i + 1), "error");
      }
      
      fill.style.width = `${Math.round(((i + 1) / items.length) * 100)}%`;
    }

    document.getElementById("confirm-upload-btn").textContent = "Upload";
    Modals.close("modal-confirm-upload");
    toast(items.length > 1 ? `${items.length} photos added` : "Photo added", "success");
    State.pendingCaptures = [];
    window.Router.openRoom(State.currentRoomId);
  }
};
window.GalleryUI = GalleryUI;
