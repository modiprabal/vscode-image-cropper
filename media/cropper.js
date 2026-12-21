(() => {
  const vscode = acquireVsCodeApi();

  const els = {
    presetList: document.getElementById("presetList"),
    btnAutoMatch: document.getElementById("btnAutoMatch"),
    btnSwapRatio: document.getElementById("btnSwapRatio"),
    btnFillCrop: document.getElementById("btnFillCrop"),
    btnReset: document.getElementById("btnReset"),
    btnRotateLeft: document.getElementById("btnRotateLeft"),
    btnRotateRight: document.getElementById("btnRotateRight"),
    btnFlipH: document.getElementById("btnFlipH"),
    btnGrid: document.getElementById("btnGrid"),
    btnZoomOut: document.getElementById("btnZoomOut"),
    btnZoomFit: document.getElementById("btnZoomFit"),
    btnZoomIn: document.getElementById("btnZoomIn"),
    zoomLabel: document.getElementById("zoomLabel"),
    stage: document.getElementById("stage"),
    canvas: document.getElementById("canvas"),
    emptyState: document.getElementById("emptyState"),
    metaFile: document.getElementById("metaFile"),
    metaSource: document.getElementById("metaSource"),
    metaCrop: document.getElementById("metaCrop"),
    metaOutput: document.getElementById("metaOutput"),
    statusMessage: document.getElementById("statusMessage"),
    modeExact: document.getElementById("modeExact"),
    modeNative: document.getElementById("modeNative"),
    formatSelect: document.getElementById("formatSelect"),
    qualityWrap: document.getElementById("qualityWrap"),
    qualityRange: document.getElementById("qualityRange"),
    qualityVal: document.getElementById("qualityVal"),
    outputName: document.getElementById("outputName"),
    btnCopy: document.getElementById("btnCopy"),
    btnSaveNew: document.getElementById("btnSaveNew"),
    btnOverwrite: document.getElementById("btnOverwrite"),
    contextMenu: document.getElementById("contextMenu"),
  };

  const ctx = els.canvas.getContext("2d");

  const FREE_PRESET = {
    id: "free",
    label: "Free",
    width: 0,
    height: 0,
    suffix: "cropped",
  };

  const EXT_BY_MIME = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
  };

  const WRITABLE_MIMES = new Set(Object.keys(EXT_BY_MIME));

  const state = {
    sourceImage: null,
    workCanvas: null,
    fileName: "",
    stem: "",
    origExt: ".png",
    origMime: "image/png",
    presets: [],
    activePresetId: "free",
    swapped: false,
    exportMode: "exact",
    format: "original",
    quality: 0.95,
    rotation: 0,
    flipH: false,
    showGrid: true,
    userEditedFilename: false,
    saving: false,

    // Crop rect in transformed image pixel coordinates
    crop: { x: 0, y: 0, w: 0, h: 0 },

    // Viewport transform
    zoom: 1,
    fitZoom: 1,
    panX: 0,
    panY: 0,

    // Interaction
    spaceDown: false,
    drag: null,
  };

  const HANDLE_RADIUS = 7;
  const MIN_CROP_PX = 16;

  function setStatus(text, isError = false) {
    els.statusMessage.textContent = text || "";
    els.statusMessage.classList.toggle("is-error", Boolean(isError));
  }

  function getActivePreset() {
    if (state.activePresetId === "free") {
      return FREE_PRESET;
    }
    const found = state.presets.find((p) => p.id === state.activePresetId);
    if (!found) {
      return FREE_PRESET;
    }
    if (state.swapped && found.width > 0 && found.height > 0) {
      return {
        ...found,
        width: found.height,
        height: found.width,
        suffix: `${found.height}x${found.width}`,
      };
    }
    return found;
  }

  function getLockedRatio() {
    const preset = getActivePreset();
    if (!preset || preset.width <= 0 || preset.height <= 0) {
      return null;
    }
    return preset.width / preset.height;
  }

  function canOverwriteOriginal() {
    return WRITABLE_MIMES.has(state.origMime);
  }

  function getEffectiveMime() {
    if (state.format !== "original") {
      return state.format;
    }
    if (WRITABLE_MIMES.has(state.origMime)) {
      return state.origMime;
    }
    return "image/png";
  }

  function getSnappedCropRect() {
    const { w: imgW, h: imgH } = getWorkDims();
    if (!imgW || !imgH) {
      return { x: 0, y: 0, w: 1, h: 1 };
    }
    const x = Math.max(0, Math.min(imgW - 1, Math.round(state.crop.x)));
    const y = Math.max(0, Math.min(imgH - 1, Math.round(state.crop.y)));
    const w = Math.max(1, Math.min(imgW - x, Math.round(state.crop.w)));
    const h = Math.max(1, Math.min(imgH - y, Math.round(state.crop.h)));
    return { x, y, w, h };
  }

  function getOutputDimensions() {
    const preset = getActivePreset();
    const snapped = getSnappedCropRect();
    if (state.exportMode === "exact" && preset.width > 0 && preset.height > 0) {
      return { width: preset.width, height: preset.height };
    }
    return { width: snapped.w, height: snapped.h };
  }

  function rebuildWorkCanvas() {
    if (!state.sourceImage) {
      state.workCanvas = null;
      return;
    }
    const img = state.sourceImage;
    const rot = ((state.rotation % 360) + 360) % 360;
    const swapDims = rot === 90 || rot === 270;
    const w = swapDims ? img.naturalHeight : img.naturalWidth;
    const h = swapDims ? img.naturalWidth : img.naturalHeight;

    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cctx = c.getContext("2d");
    cctx.translate(w / 2, h / 2);
    if (state.flipH) {
      cctx.scale(-1, 1);
    }
    cctx.rotate((rot * Math.PI) / 180);
    cctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    state.workCanvas = c;
  }

  function getWorkDims() {
    if (!state.workCanvas) {
      return { w: 0, h: 0 };
    }
    return { w: state.workCanvas.width, h: state.workCanvas.height };
  }

  function fitCropForRatio(ratio, keepCenter = false) {
    const { w: imgW, h: imgH } = getWorkDims();
    if (!imgW || !imgH) {
      return;
    }

    const prevCenterX = keepCenter ? state.crop.x + state.crop.w / 2 : imgW / 2;
    const prevCenterY = keepCenter ? state.crop.y + state.crop.h / 2 : imgH / 2;

    let cw = imgW;
    let ch = imgH;

    if (ratio) {
      if (keepCenter && state.crop.w > 0 && state.crop.h > 0) {
        // Keep roughly the same area when switching presets around a framed subject
        const targetArea = state.crop.w * state.crop.h;
        cw = Math.sqrt(targetArea * ratio);
        ch = cw / ratio;
        if (cw > imgW) {
          cw = imgW;
          ch = cw / ratio;
        }
        if (ch > imgH) {
          ch = imgH;
          cw = ch * ratio;
        }
      } else {
        if (imgW / imgH > ratio) {
          ch = imgH;
          cw = ch * ratio;
        } else {
          cw = imgW;
          ch = cw / ratio;
        }
      }
    }

    let cx = prevCenterX - cw / 2;
    let cy = prevCenterY - ch / 2;
    cx = Math.max(0, Math.min(imgW - cw, cx));
    cy = Math.max(0, Math.min(imgH - ch, cy));

    state.crop = { x: cx, y: cy, w: cw, h: ch };
  }

  function updateSuggestedFilename(force = false) {
    if (state.userEditedFilename && !force) {
      return;
    }
    if (!state.stem) {
      return;
    }
    const preset = getActivePreset();
    const mime = getEffectiveMime();
    const ext = EXT_BY_MIME[mime] || state.origExt || ".png";
    const suffix = preset.suffix || (preset.width > 0 ? `${preset.width}x${preset.height}` : "cropped");
    els.outputName.value = `${state.stem}_${suffix}${ext}`;
  }

  function renderPresetButtons() {
    els.presetList.replaceChildren();
    const all = [...state.presets, FREE_PRESET];
    for (const preset of all) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn" + (preset.id === state.activePresetId ? " is-active" : "");
      btn.dataset.presetId = preset.id;

      const labelSpan = document.createElement("span");
      labelSpan.textContent = preset.label;
      btn.appendChild(labelSpan);

      if (preset.width > 0 && preset.height > 0) {
        const w = preset.id === state.activePresetId && state.swapped ? preset.height : preset.width;
        const h = preset.id === state.activePresetId && state.swapped ? preset.width : preset.height;
        const dims = document.createElement("span");
        dims.className = "preset-dims";
        dims.textContent = `${w}×${h}`;
        btn.appendChild(dims);
      }

      btn.addEventListener("click", () => {
        state.activePresetId = preset.id;
        state.swapped = false;
        const ratio = getLockedRatio();
        fitCropForRatio(ratio, true);
        updateControls();
        updateSuggestedFilename();
        draw();
      });

      els.presetList.appendChild(btn);
    }
  }

  function autoMatchPreset() {
    const { w, h } = getWorkDims();
    if (!w || !h || !state.presets.length) {
      return;
    }
    const imgRatio = w / h;
    let best = state.presets[0];
    let bestDiff = Infinity;
    for (const p of state.presets) {
      if (!p.width || !p.height) {
        continue;
      }
      const pRatio = p.width / p.height;
      const diff = Math.abs(Math.log(imgRatio / pRatio));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = p;
      }
    }
    state.activePresetId = best.id;
    state.swapped = false;
    fitCropForRatio(getLockedRatio(), false);
    updateControls();
    updateSuggestedFilename();
    draw();
  }

  function updateControls() {
    renderPresetButtons();
    const preset = getActivePreset();
    const isFree = preset.id === "free";

    els.btnSwapRatio.disabled = isFree || preset.width === preset.height;
    els.modeExact.disabled = isFree;
    if (isFree && state.exportMode === "exact") {
      state.exportMode = "native";
    }

    els.modeExact.classList.toggle("is-active", state.exportMode === "exact" && !isFree);
    els.modeNative.classList.toggle("is-active", state.exportMode === "native" || isFree);
    els.btnGrid.classList.toggle("is-active", state.showGrid);
    els.btnFlipH.classList.toggle("is-active", state.flipH);

    const mime = getEffectiveMime();
    const showQuality = mime === "image/jpeg" || mime === "image/webp";
    els.qualityWrap.classList.toggle("is-hidden", !showQuality);

    const canOverwrite = canOverwriteOriginal();
    els.btnCopy.disabled = state.saving || !state.workCanvas;
    els.btnSaveNew.disabled = state.saving || !state.workCanvas;
    els.btnOverwrite.disabled = state.saving || !state.workCanvas || !canOverwrite;
    if (!canOverwrite) {
      els.btnOverwrite.title = `Overwrite is not supported for ${state.origExt.toUpperCase()} files. Use Save as New instead.`;
    } else if (state.format !== "original" && state.format !== state.origMime) {
      els.btnOverwrite.title = `Overwrite the existing file in its original format (${state.origExt.replace(/^\./, "").toUpperCase()})`;
    } else {
      els.btnOverwrite.title = "Overwrite the existing image file in place";
    }

    updateMetrics();
  }

  function updateMetrics() {
    const { w, h } = getWorkDims();
    els.metaFile.textContent = state.fileName || "-";
    els.metaSource.textContent = w && h ? `${w} × ${h}` : "-";
    if (w && h) {
      const snapped = getSnappedCropRect();
      const out = getOutputDimensions();
      els.metaCrop.textContent = `${snapped.w} × ${snapped.h}`;

      const isUpscaling = out.width > snapped.w || out.height > snapped.h;
      const isPixelPerfect = out.width === snapped.w && out.height === snapped.h;
      els.metaOutput.classList.toggle("is-upscaling", isUpscaling);

      if (isUpscaling) {
        const scale = Math.max(out.width / snapped.w, out.height / snapped.h);
        els.metaOutput.textContent = `${out.width} × ${out.height} (↑ ${scale.toFixed(1)}×)`;
        els.metaOutput.title = "Crop area is smaller than target preset size and will be upscaled. Switch to Native Crop for 1:1 quality.";
      } else if (isPixelPerfect) {
        els.metaOutput.textContent = `${out.width} × ${out.height} (1:1)`;
        els.metaOutput.title = "Pixel-perfect 1:1 crop with zero resampling";
      } else {
        els.metaOutput.textContent = `${out.width} × ${out.height}`;
        els.metaOutput.title = "Downscaled using multi-step high-quality resampling";
      }
    } else {
      els.metaCrop.textContent = "-";
      els.metaOutput.textContent = "-";
      els.metaOutput.classList.remove("is-upscaling");
      els.metaOutput.title = "";
    }
    els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function resizeCanvasToStage() {
    const rect = els.stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    els.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    els.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fitView() {
    const rect = els.stage.getBoundingClientRect();
    const { w, h } = getWorkDims();
    if (!w || !h || !rect.width || !rect.height) {
      return;
    }
    const pad = 36;
    const availW = Math.max(40, rect.width - pad * 2);
    const availH = Math.max(40, rect.height - pad * 2);
    const scale = Math.min(availW / w, availH / h, 1);
    state.fitZoom = scale;
    state.zoom = scale;
    state.panX = (rect.width - w * scale) / 2;
    state.panY = (rect.height - h * scale) / 2;
    updateMetrics();
    draw();
  }

  function zoomAt(factor, clientX, clientY) {
    const rect = els.stage.getBoundingClientRect();
    const sx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const sy = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    const oldZoom = state.zoom;
    const minZoom = Math.min(state.fitZoom * 0.4, 0.1);
    const maxZoom = 12;
    const newZoom = Math.max(minZoom, Math.min(maxZoom, oldZoom * factor));

    const imgX = (sx - state.panX) / oldZoom;
    const imgY = (sy - state.panY) / oldZoom;
    state.zoom = newZoom;
    state.panX = sx - imgX * newZoom;
    state.panY = sy - imgY * newZoom;
    updateMetrics();
    draw();
  }

  function imgToScreen(ix, iy) {
    return {
      x: state.panX + ix * state.zoom,
      y: state.panY + iy * state.zoom,
    };
  }

  function screenToImg(sx, sy) {
    return {
      x: (sx - state.panX) / state.zoom,
      y: (sy - state.panY) / state.zoom,
    };
  }

  function getHandlePositions() {
    const { x, y, w, h } = state.crop;
    const tl = imgToScreen(x, y);
    const br = imgToScreen(x + w, y + h);
    const mx = (tl.x + br.x) / 2;
    const my = (tl.y + br.y) / 2;
    return {
      nw: { x: tl.x, y: tl.y, cursor: "nwse-resize" },
      n: { x: mx, y: tl.y, cursor: "ns-resize" },
      ne: { x: br.x, y: tl.y, cursor: "nesw-resize" },
      e: { x: br.x, y: my, cursor: "ew-resize" },
      se: { x: br.x, y: br.y, cursor: "nwse-resize" },
      s: { x: mx, y: br.y, cursor: "ns-resize" },
      sw: { x: tl.x, y: br.y, cursor: "nesw-resize" },
      w: { x: tl.x, y: my, cursor: "ew-resize" },
    };
  }

  function hitTest(sx, sy) {
    if (!state.workCanvas) {
      return null;
    }
    if (state.spaceDown) {
      return { type: "pan", cursor: "grab" };
    }

    const handles = getHandlePositions();
    for (const [name, pos] of Object.entries(handles)) {
      if (Math.hypot(sx - pos.x, sy - pos.y) <= HANDLE_RADIUS + 4) {
        return { type: "resize", handle: name, cursor: pos.cursor };
      }
    }

    const tl = imgToScreen(state.crop.x, state.crop.y);
    const br = imgToScreen(state.crop.x + state.crop.w, state.crop.y + state.crop.h);
    if (sx >= tl.x && sx <= br.x && sy >= tl.y && sy <= br.y) {
      return { type: "move", cursor: "move" };
    }

    return { type: "pan", cursor: "grab" };
  }

  function drawCheckerboard(x, y, w, h) {
    const size = 10;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = "#262626";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#323232";
    const startX = Math.floor(x / size) * size;
    const startY = Math.floor(y / size) * size;
    for (let py = startY; py < y + h; py += size) {
      for (let px = startX; px < x + w; px += size) {
        if (((px / size + py / size) & 1) === 0) {
          ctx.fillRect(px, py, size, size);
        }
      }
    }
    ctx.restore();
  }

  function draw() {
    const rect = els.stage.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    if (!state.workCanvas) {
      return;
    }

    const { w: imgW, h: imgH } = getWorkDims();
    const imgScreenW = imgW * state.zoom;
    const imgScreenH = imgH * state.zoom;

    drawCheckerboard(state.panX, state.panY, imgScreenW, imgScreenH);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(state.workCanvas, state.panX, state.panY, imgScreenW, imgScreenH);

    // Dim outside crop box
    const tl = imgToScreen(state.crop.x, state.crop.y);
    const cw = state.crop.w * state.zoom;
    const ch = state.crop.h * state.zoom;

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.beginPath();
    ctx.rect(state.panX, state.panY, imgScreenW, imgScreenH);
    ctx.rect(tl.x, tl.y, cw, ch);
    ctx.fill("evenodd");
    ctx.restore();

    // Rule of thirds grid
    if (state.showGrid && cw > 24 && ch > 24) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tl.x + cw / 3, tl.y);
      ctx.lineTo(tl.x + cw / 3, tl.y + ch);
      ctx.moveTo(tl.x + (cw * 2) / 3, tl.y);
      ctx.lineTo(tl.x + (cw * 2) / 3, tl.y + ch);
      ctx.moveTo(tl.x, tl.y + ch / 3);
      ctx.lineTo(tl.x + cw, tl.y + ch / 3);
      ctx.moveTo(tl.x, tl.y + (ch * 2) / 3);
      ctx.lineTo(tl.x + cw, tl.y + (ch * 2) / 3);
      ctx.stroke();
      ctx.restore();
    }

    // Crop border
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tl.x + 0.5, tl.y + 0.5, cw - 1, ch - 1);

    // Corner handles
    const handles = getHandlePositions();
    for (const [name, pos] of Object.entries(handles)) {
      const isCorner = name.length === 2;
      const r = isCorner ? 5.5 : 4;
      ctx.fillStyle = isCorner ? "#ffffff" : "rgba(255, 255, 255, 0.85)";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Floating crop dimension pill
    const badgeText = `${Math.round(state.crop.w)} × ${Math.round(state.crop.h)}`;
    ctx.font = "600 11px -apple-system, BlinkMacSystemFont, sans-serif";
    const textW = ctx.measureText(badgeText).width;
    const pillW = textW + 14;
    const pillH = 20;
    const pillX = Math.max(8, Math.min(rect.width - pillW - 8, tl.x));
    const pillY = tl.y - pillH - 6 >= 6 ? tl.y - pillH - 6 : tl.y + 6;
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(badgeText, pillX + 7, pillY + 14);
    ctx.restore();
  }

  function applyResize(handle, dxImg, dyImg, startCrop) {
    const { w: imgW, h: imgH } = getWorkDims();
    const ratio = getLockedRatio();

    let x1 = startCrop.x;
    let y1 = startCrop.y;
    let x2 = startCrop.x + startCrop.w;
    let y2 = startCrop.y + startCrop.h;

    if (!ratio) {
      if (handle.includes("w")) x1 = Math.max(0, Math.min(x2 - MIN_CROP_PX, startCrop.x + dxImg));
      if (handle.includes("e")) x2 = Math.min(imgW, Math.max(x1 + MIN_CROP_PX, startCrop.x + startCrop.w + dxImg));
      if (handle.includes("n")) y1 = Math.max(0, Math.min(y2 - MIN_CROP_PX, startCrop.y + dyImg));
      if (handle.includes("s")) y2 = Math.min(imgH, Math.max(y1 + MIN_CROP_PX, startCrop.y + startCrop.h + dyImg));
      state.crop = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      return;
    }

    // Locked aspect ratio resizing
    const isHorizontalEdge = handle === "e" || handle === "w";
    const isVerticalEdge = handle === "n" || handle === "s";

    if (isHorizontalEdge) {
      const anchorX = handle === "e" ? x1 : x2;
      const centerY = (y1 + y2) / 2;
      const rawW = handle === "e" ? startCrop.w + dxImg : startCrop.w - dxImg;
      const maxWByX = handle === "e" ? imgW - anchorX : anchorX;
      const maxHByY = Math.min(centerY, imgH - centerY) * 2;
      const maxW = Math.min(maxWByX, maxHByY * ratio);
      const minW = Math.max(MIN_CROP_PX, MIN_CROP_PX * ratio);
      const newW = Math.max(minW, Math.min(maxW, rawW));
      const newH = newW / ratio;
      const newX = handle === "e" ? anchorX : anchorX - newW;
      const newY = Math.max(0, Math.min(imgH - newH, centerY - newH / 2));
      state.crop = { x: newX, y: newY, w: newW, h: newH };
      return;
    }

    if (isVerticalEdge) {
      const anchorY = handle === "s" ? y1 : y2;
      const centerX = (x1 + x2) / 2;
      const rawH = handle === "s" ? startCrop.h + dyImg : startCrop.h - dyImg;
      const maxHByY = handle === "s" ? imgH - anchorY : anchorY;
      const maxWByX = Math.min(centerX, imgW - centerX) * 2;
      const maxH = Math.min(maxHByY, maxWByX / ratio);
      const minH = Math.max(MIN_CROP_PX, MIN_CROP_PX / ratio);
      const newH = Math.max(minH, Math.min(maxH, rawH));
      const newW = newH * ratio;
      const newY = handle === "s" ? anchorY : anchorY - newH;
      const newX = Math.max(0, Math.min(imgW - newW, centerX - newW / 2));
      state.crop = { x: newX, y: newY, w: newW, h: newH };
      return;
    }

    // Corner handles: anchor opposite corner
    const anchorX = handle.includes("e") ? x1 : x2;
    const anchorY = handle.includes("s") ? y1 : y2;
    const candW = handle.includes("e") ? startCrop.w + dxImg : startCrop.w - dxImg;
    const candH = handle.includes("s") ? startCrop.h + dyImg : startCrop.h - dyImg;

    let newW = Math.abs(dxImg) >= Math.abs(dyImg) * ratio ? candW : candH * ratio;
    const maxWByX = handle.includes("e") ? imgW - anchorX : anchorX;
    const maxHByY = handle.includes("s") ? imgH - anchorY : anchorY;
    const maxW = Math.min(maxWByX, maxHByY * ratio);
    const minW = Math.max(MIN_CROP_PX, MIN_CROP_PX * ratio);
    newW = Math.max(minW, Math.min(maxW, newW));
    const newH = newW / ratio;

    const newX = handle.includes("e") ? anchorX : anchorX - newW;
    const newY = handle.includes("s") ? anchorY : anchorY - newH;
    state.crop = { x: newX, y: newY, w: newW, h: newH };
  }

  function renderCroppedCanvas(targetMime = "image/png") {
    const snapped = getSnappedCropRect();
    const out = getOutputDimensions();
    const needsWhiteMatte = targetMime === "image/jpeg";

    // Step 1: Extract exact integer-aligned source crop (pixel-perfect 1:1)
    let curCanvas = document.createElement("canvas");
    curCanvas.width = snapped.w;
    curCanvas.height = snapped.h;
    const cctx = curCanvas.getContext("2d");
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(
      state.workCanvas,
      snapped.x,
      snapped.y,
      snapped.w,
      snapped.h,
      0,
      0,
      snapped.w,
      snapped.h
    );

    // If 1:1 pixel match, return directly (with white matte if JPEG)
    if (out.width === snapped.w && out.height === snapped.h) {
      if (!needsWhiteMatte) {
        return { outCanvas: curCanvas, out };
      }
      const matted = document.createElement("canvas");
      matted.width = out.width;
      matted.height = out.height;
      const mctx = matted.getContext("2d");
      mctx.fillStyle = "#ffffff";
      mctx.fillRect(0, 0, out.width, out.height);
      mctx.imageSmoothingEnabled = false;
      mctx.drawImage(curCanvas, 0, 0);
      return { outCanvas: matted, out };
    }

    // Step 2: Progressive 2x halving for sharp, alias-free downscaling
    let curW = snapped.w;
    let curH = snapped.h;
    while (curW * 0.5 >= out.width && curH * 0.5 >= out.height) {
      const nextW = Math.max(out.width, Math.round(curW * 0.5));
      const nextH = Math.max(out.height, Math.round(curH * 0.5));
      const stepCanvas = document.createElement("canvas");
      stepCanvas.width = nextW;
      stepCanvas.height = nextH;
      const sctx = stepCanvas.getContext("2d");
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
      curCanvas = stepCanvas;
      curW = nextW;
      curH = nextH;
    }

    // Step 3: Final high-quality resample to exact target dimensions
    const outCanvas = document.createElement("canvas");
    outCanvas.width = out.width;
    outCanvas.height = out.height;
    const octx = outCanvas.getContext("2d");
    if (needsWhiteMatte) {
      octx.fillStyle = "#ffffff";
      octx.fillRect(0, 0, out.width, out.height);
    }
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, out.width, out.height);

    return { outCanvas, out };
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to encode cropped image as PNG."));
        }
      }, "image/png");
    });
  }

  async function copyCroppedToClipboard() {
    if (!state.workCanvas || state.saving) {
      return;
    }
    hideContextMenu();
    setStatus("Copying...");

    const { outCanvas, out } = renderCroppedCanvas();

    try {
      if (navigator.clipboard && typeof navigator.clipboard.write === "function" && typeof ClipboardItem === "function") {
        const blob = await canvasToPngBlob(outCanvas);
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setStatus(`Copied ${out.width} × ${out.height} PNG to clipboard`, false);
        return;
      }
    } catch {
      // Fall back to extension host OS clipboard helper
    }

    const dataUrl = outCanvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1] || "";
    vscode.postMessage({
      type: "copyImage",
      base64,
      width: out.width,
      height: out.height,
    });
  }

  function showContextMenu(clientX, clientY) {
    if (!state.workCanvas) {
      return;
    }
    const menu = els.contextMenu;
    menu.classList.remove("is-hidden");
    const menuRect = menu.getBoundingClientRect();
    const maxX = Math.max(4, window.innerWidth - menuRect.width - 6);
    const maxY = Math.max(4, window.innerHeight - menuRect.height - 6);
    menu.style.left = `${Math.min(clientX, maxX)}px`;
    menu.style.top = `${Math.min(clientY, maxY)}px`;
  }

  function hideContextMenu() {
    els.contextMenu.classList.add("is-hidden");
  }

  function exportCropped(mode) {
    if (!state.workCanvas || state.saving) {
      return;
    }
    hideContextMenu();
    if (mode === "overwrite" && !canOverwriteOriginal()) {
      setStatus(`Overwrite is not supported for ${state.origExt.toUpperCase()} files. Use Save as New instead.`, true);
      return;
    }
    state.saving = true;
    updateControls();
    setStatus(mode === "overwrite" ? "Overwriting..." : "Saving...");

    const mimeType = mode === "overwrite" ? state.origMime : getEffectiveMime();
    const { outCanvas } = renderCroppedCanvas(mimeType);

    const dataUrl =
      mimeType === "image/png"
        ? outCanvas.toDataURL("image/png")
        : outCanvas.toDataURL(mimeType, state.quality);

    const base64 = dataUrl.split(",")[1] || "";

    vscode.postMessage({
      type: "save",
      mode,
      base64,
      mimeType,
      fileName: els.outputName.value.trim(),
    });
  }

  // Pointer interactions on canvas
  els.canvas.addEventListener("contextmenu", (e) => {
    if (!state.workCanvas) {
      return;
    }
    e.preventDefault();
    endDrag();
    showContextMenu(e.clientX, e.clientY);
  });

  els.contextMenu.addEventListener("click", (e) => {
    const item = e.target.closest("[data-action]");
    if (!item) {
      return;
    }
    const action = item.dataset.action;
    hideContextMenu();
    if (action === "copy") {
      copyCroppedToClipboard();
    } else if (action === "saveNew") {
      exportCropped("new");
    } else if (action === "fillCrop") {
      els.btnFillCrop.click();
    } else if (action === "reset") {
      els.btnReset.click();
    }
  });

  window.addEventListener("pointerdown", (e) => {
    if (!els.contextMenu.contains(e.target)) {
      hideContextMenu();
    }
  });

  els.canvas.addEventListener("pointerdown", (e) => {
    if (!state.workCanvas || (e.button !== 0 && e.button !== 1) || (e.button === 0 && e.ctrlKey)) {
      endDrag();
      return;
    }
    const rect = els.stage.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    let hit = hitTest(sx, sy);
    if (e.button === 1) {
      hit = { type: "pan", cursor: "grabbing" };
    }
    if (!hit) {
      return;
    }

    els.canvas.setPointerCapture(e.pointerId);
    state.drag = {
      pointerId: e.pointerId,
      type: hit.type,
      handle: hit.handle,
      startSX: sx,
      startSY: sy,
      startPanX: state.panX,
      startPanY: state.panY,
      startCrop: { ...state.crop },
    };
    if (hit.type === "pan") {
      els.canvas.style.cursor = "grabbing";
    }
  });

  els.canvas.addEventListener("pointermove", (e) => {
    if (!state.workCanvas) {
      return;
    }
    const rect = els.stage.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (!state.drag) {
      const hit = hitTest(sx, sy);
      els.canvas.style.cursor = hit ? hit.cursor : "default";
      return;
    }

    if (e.buttons === 0) {
      endDrag(e);
      return;
    }

    const dxScreen = sx - state.drag.startSX;
    const dyScreen = sy - state.drag.startSY;
    const dxImg = dxScreen / state.zoom;
    const dyImg = dyScreen / state.zoom;

    if (state.drag.type === "pan") {
      state.panX = state.drag.startPanX + dxScreen;
      state.panY = state.drag.startPanY + dyScreen;
      draw();
      return;
    }

    if (state.drag.type === "move") {
      const { w: imgW, h: imgH } = getWorkDims();
      const nx = Math.max(0, Math.min(imgW - state.drag.startCrop.w, state.drag.startCrop.x + dxImg));
      const ny = Math.max(0, Math.min(imgH - state.drag.startCrop.h, state.drag.startCrop.y + dyImg));
      state.crop.x = nx;
      state.crop.y = ny;
      updateMetrics();
      draw();
      return;
    }

    if (state.drag.type === "resize") {
      applyResize(state.drag.handle, dxImg, dyImg, state.drag.startCrop);
      updateMetrics();
      draw();
    }
  });

  function endDrag(e) {
    if (state.drag) {
      const pid =
        e && typeof e.pointerId === "number"
          ? e.pointerId
          : typeof state.drag.pointerId === "number"
            ? state.drag.pointerId
            : null;
      if (pid !== null && els.canvas.hasPointerCapture(pid)) {
        els.canvas.releasePointerCapture(pid);
      }
      state.drag = null;
      els.canvas.style.cursor = "default";
    }
  }

  els.canvas.addEventListener("pointerup", endDrag);
  els.canvas.addEventListener("pointercancel", endDrag);
  els.canvas.addEventListener("lostpointercapture", endDrag);
  window.addEventListener("blur", () => endDrag());

  els.canvas.addEventListener(
    "wheel",
    (e) => {
      if (!state.workCanvas) {
        return;
      }
      e.preventDefault();
      hideContextMenu();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      zoomAt(factor, e.clientX, e.clientY);
    },
    { passive: false }
  );

  // Toolbar button events
  els.btnAutoMatch.addEventListener("click", autoMatchPreset);

  els.btnSwapRatio.addEventListener("click", () => {
    const preset = getActivePreset();
    if (preset.id === "free" || preset.width === preset.height) {
      return;
    }
    state.swapped = !state.swapped;
    fitCropForRatio(getLockedRatio(), true);
    updateControls();
    updateSuggestedFilename();
    draw();
  });

  els.btnFillCrop.addEventListener("click", () => {
    fitCropForRatio(getLockedRatio(), false);
    updateMetrics();
    draw();
  });

  els.btnReset.addEventListener("click", () => {
    state.rotation = 0;
    state.flipH = false;
    state.swapped = false;
    rebuildWorkCanvas();
    fitCropForRatio(getLockedRatio(), false);
    updateControls();
    updateSuggestedFilename();
    fitView();
  });

  els.btnRotateLeft.addEventListener("click", () => {
    state.rotation = (state.rotation + 270) % 360;
    rebuildWorkCanvas();
    fitCropForRatio(getLockedRatio(), false);
    fitView();
  });

  els.btnRotateRight.addEventListener("click", () => {
    state.rotation = (state.rotation + 90) % 360;
    rebuildWorkCanvas();
    fitCropForRatio(getLockedRatio(), false);
    fitView();
  });

  els.btnFlipH.addEventListener("click", () => {
    state.flipH = !state.flipH;
    rebuildWorkCanvas();
    updateControls();
    draw();
  });

  els.btnGrid.addEventListener("click", () => {
    state.showGrid = !state.showGrid;
    updateControls();
    draw();
  });

  els.btnZoomIn.addEventListener("click", () => zoomAt(1.25));
  els.btnZoomOut.addEventListener("click", () => zoomAt(1 / 1.25));
  els.btnZoomFit.addEventListener("click", fitView);

  els.modeExact.addEventListener("click", () => {
    state.exportMode = "exact";
    updateControls();
  });

  els.modeNative.addEventListener("click", () => {
    state.exportMode = "native";
    updateControls();
  });

  els.formatSelect.addEventListener("change", () => {
    state.format = els.formatSelect.value;
    updateControls();
    updateSuggestedFilename();
  });

  els.qualityRange.addEventListener("input", () => {
    const val = Number(els.qualityRange.value);
    state.quality = val / 100;
    els.qualityVal.textContent = `${val}%`;
  });

  els.outputName.addEventListener("input", () => {
    state.userEditedFilename = true;
  });

  els.btnCopy.addEventListener("click", copyCroppedToClipboard);
  els.btnSaveNew.addEventListener("click", () => exportCropped("new"));
  els.btnOverwrite.addEventListener("click", () => exportCropped("overwrite"));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const inInput = document.activeElement === els.outputName || document.activeElement === els.formatSelect;
    if (e.code === "Space" && !inInput) {
      state.spaceDown = true;
      if (!state.drag) {
        els.canvas.style.cursor = "grab";
      }
      e.preventDefault();
      return;
    }

    if (e.key === "Escape") {
      hideContextMenu();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && !inInput) {
      e.preventDefault();
      copyCroppedToClipboard();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      exportCropped("new");
      return;
    }

    if (inInput) {
      return;
    }

    const k = e.key.toLowerCase();
    if (k === "g") {
      els.btnGrid.click();
    } else if (k === "f") {
      els.btnSwapRatio.click();
    } else if (k === "r") {
      els.btnReset.click();
    } else if (k === "0") {
      fitView();
    } else if (e.key === "+" || e.key === "=") {
      zoomAt(1.2);
    } else if (e.key === "-") {
      zoomAt(1 / 1.2);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      state.spaceDown = false;
      if (!state.drag) {
        els.canvas.style.cursor = "default";
      }
    }
  });

  window.addEventListener("blur", () => {
    hideContextMenu();
    if (state.spaceDown) {
      state.spaceDown = false;
      if (!state.drag) {
        els.canvas.style.cursor = "default";
      }
    }
  });

  window.addEventListener("resize", () => {
    resizeCanvasToStage();
    draw();
  });

  // Extension host messages
  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") {
      return;
    }

    if (msg.type === "init") {
      state.fileName = msg.fileName || "";
      state.stem = msg.stem || "image";
      state.origExt = msg.ext || ".png";
      state.origMime = msg.mimeType || "image/png";
      state.presets = Array.isArray(msg.presets) ? msg.presets : [];
      state.exportMode = msg.defaultExportMode || "exact";
      state.rotation = 0;
      state.flipH = false;
      state.swapped = false;
      state.userEditedFilename = false;
      state.saving = false;

      const img = new Image();
      img.onload = () => {
        state.sourceImage = img;
        els.emptyState.classList.add("is-hidden");
        rebuildWorkCanvas();
        resizeCanvasToStage();
        if (state.presets.length > 0) {
          autoMatchPreset();
        } else {
          state.activePresetId = "free";
          fitCropForRatio(null, false);
          updateControls();
          updateSuggestedFilename(true);
        }
        fitView();
        setStatus("");
      };
      img.onerror = () => {
        els.emptyState.textContent = "Failed to decode image.";
        setStatus("Could not decode image.", true);
      };
      img.src = msg.dataUrl;
      return;
    }

    if (msg.type === "configUpdated") {
      state.presets = Array.isArray(msg.presets) ? msg.presets : state.presets;
      updateControls();
      return;
    }

    if (msg.type === "copyResult") {
      if (msg.ok) {
        setStatus(msg.message || "Copied to clipboard.", false);
      } else {
        setStatus(msg.message || "Copy failed.", true);
      }
      return;
    }

    if (msg.type === "saveResult") {
      state.saving = false;
      updateControls();
      if (msg.ok) {
        setStatus(msg.message || "Saved.", false);
      } else if (msg.cancelled) {
        setStatus(msg.message || "Cancelled.", false);
      } else {
        setStatus(msg.message || "Save failed.", true);
      }
    }
  });

  resizeCanvasToStage();
  vscode.postMessage({ type: "ready" });
})();
