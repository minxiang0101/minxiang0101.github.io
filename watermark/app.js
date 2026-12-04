(() => {
  'use strict';

  const STORAGE_KEY = 'local_watermark_tool_settings_v1';
  const PREVIEW_MAX_DIM = 1600;

  const DEFAULT_SETTINGS = {
    wmType: 'text', // 'text' | 'image'
    text: '仅用于办理业务，他用无效',
    fontFamily: "'Microsoft YaHei', 'PingFang SC', 'Helvetica Neue', sans-serif",
    bold: true,
    color: '#ffffff',
    shadow: true,
    stroke: false,
    layout: 'tile', // 'tile' | 'single'
    gapX: 160,
    gapY: 240,
    stagger: true,
    posPreset: 'mc', // 'tl'|'tc'|'tr'|'ml'|'mc'|'mr'|'bl'|'bc'|'br'|'custom'
    customX: 0.5,
    customY: 0.5,
    margin: 5,
    angle: -30,
    size: 4,
    opacity: 35,
    format: 'image/jpeg', // 'image/jpeg' | 'image/png' | 'image/webp'
    quality: 92,
  };

  // Application State
  const state = {
    settings: loadSettings(),
    images: [], // { id, name, img, width, height, url }
    activeIndex: -1,
    logo: null, // { name, img, url }
    isComparing: false,
    isDraggingWm: false,
    dragStart: null, // { pointerX, pointerY, startX, startY }
    snapGuide: { x: false, y: false },
    renderRaf: 0,
    toastTimer: 0,
    dragCounter: 0,
  };

  // DOM References
  const el = {
    fileInput: document.getElementById('fileInput'),
    btnAddImages: document.getElementById('btnAddImages'),
    btnResetParams: document.getElementById('btnResetParams'),
    btnClearImages: document.getElementById('btnClearImages'),
    btnPickEmpty: document.getElementById('btnPickEmpty'),
    btnLoadSample: document.getElementById('btnLoadSample'),

    dropZone: document.getElementById('dropZone'),
    emptyState: document.getElementById('emptyState'),
    canvasWrap: document.getElementById('canvasWrap'),
    previewCanvas: document.getElementById('previewCanvas'),
    dragHint: document.getElementById('dragHint'),
    dropOverlay: document.getElementById('dropOverlay'),

    stageFooter: document.getElementById('stageFooter'),
    metaFilename: document.getElementById('metaFilename'),
    metaDims: document.getElementById('metaDims'),
    metaCount: document.getElementById('metaCount'),
    btnStageRotateLeft: document.getElementById('btnStageRotateLeft'),
    btnStageRotateRight: document.getElementById('btnStageRotateRight'),
    btnCompare: document.getElementById('btnCompare'),
    filmstrip: document.getElementById('filmstrip'),

    btnApplyRotateAll: document.getElementById('btnApplyRotateAll'),
    imgAngle: document.getElementById('imgAngle'),
    imgAngleNum: document.getElementById('imgAngleNum'),
    btnImgRotateLeft: document.getElementById('btnImgRotateLeft'),
    btnImgRotateRight: document.getElementById('btnImgRotateRight'),
    btnImgRotate180: document.getElementById('btnImgRotate180'),
    btnImgRotateReset: document.getElementById('btnImgRotateReset'),

    wmTypeBtns: document.querySelectorAll('[data-wm-type]'),
    textControls: document.getElementById('textControls'),
    imageControls: document.getElementById('imageControls'),

    wmText: document.getElementById('wmText'),
    textPresetBtns: document.querySelectorAll('[data-text-preset]'),
    wmFont: document.getElementById('wmFont'),
    btnBold: document.getElementById('btnBold'),
    swatchBtns: document.querySelectorAll('.swatch'),
    wmColor: document.getElementById('wmColor'),
    wmColorHex: document.getElementById('wmColorHex'),
    wmShadow: document.getElementById('wmShadow'),
    wmStroke: document.getElementById('wmStroke'),

    logoInput: document.getElementById('logoInput'),
    btnPickLogo: document.getElementById('btnPickLogo'),
    btnChangeLogo: document.getElementById('btnChangeLogo'),
    btnRemoveLogo: document.getElementById('btnRemoveLogo'),
    logoEmpty: document.getElementById('logoEmpty'),
    logoLoaded: document.getElementById('logoLoaded'),
    logoThumb: document.getElementById('logoThumb'),
    logoName: document.getElementById('logoName'),

    layoutBtns: document.querySelectorAll('[data-layout]'),
    tileControls: document.getElementById('tileControls'),
    singleControls: document.getElementById('singleControls'),

    tileGapX: document.getElementById('tileGapX'),
    valGapX: document.getElementById('valGapX'),
    tileGapY: document.getElementById('tileGapY'),
    valGapY: document.getElementById('valGapY'),
    tileStagger: document.getElementById('tileStagger'),

    posBtns: document.querySelectorAll('.pos-cell'),
    singleMargin: document.getElementById('singleMargin'),
    valMargin: document.getElementById('valMargin'),

    wmAngle: document.getElementById('wmAngle'),
    wmAngleNum: document.getElementById('wmAngleNum'),
    angleBtns: document.querySelectorAll('[data-angle]'),

    wmSize: document.getElementById('wmSize'),
    valSize: document.getElementById('valSize'),
    wmOpacity: document.getElementById('wmOpacity'),
    valOpacity: document.getElementById('valOpacity'),

    formatBtns: document.querySelectorAll('[data-format]'),
    qualityWrap: document.getElementById('qualityWrap'),
    exportQuality: document.getElementById('exportQuality'),
    valQuality: document.getElementById('valQuality'),

    btnDownloadCurrent: document.getElementById('btnDownloadCurrent'),
    btnDownloadAll: document.getElementById('btnDownloadAll'),
    toast: document.getElementById('toast'),
  };

  /* --------------------------- Utilities --------------------------- */

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function normalizeAngle(deg) {
    const rounded = Math.round(deg);
    let a = (((rounded + 180) % 360) + 360) % 360 - 180;
    if (a === -180 && rounded > 0) a = 180;
    return a;
  }

  function getRotatedDims(w, h, deg) {
    const norm = ((deg % 360) + 360) % 360;
    if (norm === 0 || norm === 180) return { width: w, height: h };
    if (norm === 90 || norm === 270) return { width: h, height: w };
    const rad = (deg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    return {
      width: Math.max(1, Math.round(w * cos + h * sin)),
      height: Math.max(1, Math.round(w * sin + h * cos)),
    };
  }

  function showToast(msg, duration = 2200) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, duration);
  }

  function hexToLuminance(hex) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 0.5;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function getFormatExt(mime) {
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    return 'jpg';
  }

  function stripExtension(filename) {
    const idx = filename.lastIndexOf('.');
    return idx > 0 ? filename.slice(0, idx) : filename;
  }

  function createUniqueId() {
    return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function decodeImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片解码失败'));
      img.src = url;
    });
  }

  /* --------------------- Sample Image Generator --------------------- */

  async function loadSampleImage() {
    const w = 1200;
    const h = 760;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Clean ID-card style mock document for previewing watermarks
    ctx.fillStyle = '#e7edf5';
    ctx.fillRect(0, 0, w, h);

    // Card surface
    const pad = 70;
    const cw = w - pad * 2;
    const ch = h - pad * 2;
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#f8fafc';
    roundRect(ctx, pad, pad, cw, ch, 26);
    ctx.fill();
    ctx.restore();

    // Subtle card header band
    ctx.save();
    roundRect(ctx, pad, pad, cw, ch, 26);
    ctx.clip();

    const grad = ctx.createLinearGradient(pad, pad, pad + cw, pad + ch);
    grad.addColorStop(0, '#eef5ff');
    grad.addColorStop(0.55, '#f8fafc');
    grad.addColorStop(1, '#e8f1fb');
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, cw, ch);

    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(pad, pad, cw, 12);

    // Decorative guilloche circles
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.08)';
    ctx.lineWidth = 2;
    for (let r = 90; r <= 270; r += 36) {
      ctx.beginPath();
      ctx.arc(pad + cw - 150, pad + ch - 110, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Header label
    ctx.fillStyle = '#1e3a8a';
    ctx.font = "700 32px 'Microsoft YaHei', 'PingFang SC', sans-serif";
    ctx.fillText('示例证件 / 照片预览卡片', pad + 56, pad + 88);

    ctx.fillStyle = '#64748b';
    ctx.font = "400 18px 'Microsoft YaHei', 'PingFang SC', sans-serif";
    ctx.fillText('SAMPLE DOCUMENT FOR WATERMARK PREVIEW', pad + 56, pad + 122);

    // Mock fields
    const fields = [
      ['姓  名', '示例用户'],
      ['编  号', '2026 0000 1234 5678'],
      ['用  途', '测试文字 / Logo 水印及旋转角度效果'],
      ['说  明', '本工具 100% 在本地浏览器运行，不上传原图'],
    ];
    let fy = pad + 206;
    for (const [k, v] of fields) {
      ctx.fillStyle = '#64748b';
      ctx.font = "500 21px 'Microsoft YaHei', 'PingFang SC', sans-serif";
      ctx.fillText(k, pad + 56, fy);
      ctx.fillStyle = '#0f172a';
      ctx.font = "600 23px 'Microsoft YaHei', 'PingFang SC', sans-serif";
      ctx.fillText(v, pad + 168, fy);
      fy += 68;
    }

    // Portrait placeholder box
    const px = pad + cw - 290;
    const py = pad + 165;
    ctx.fillStyle = '#dbeafe';
    roundRect(ctx, px, py, 210, 270, 14);
    ctx.fill();
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Silhouette
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(px + 105, py + 95, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px + 105, py + 230, 74, Math.PI, 0, false);
    ctx.fill();

    // Bottom info bar
    ctx.fillStyle = '#94a3b8';
    ctx.font = "500 17px ui-monospace, Consolas, monospace";
    ctx.fillText('LOCAL CANVAS RENDER · 1200 × 760 PX', pad + 56, pad + ch - 46);
    ctx.restore();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const url = URL.createObjectURL(blob);
    const img = await decodeImageFromUrl(url);

    state.images.push({
      id: createUniqueId(),
      name: '示例预览图.png',
      img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      rotation: 0,
      url,
    });
    state.activeIndex = state.images.length - 1;
    syncImagesUI();
    scheduleRender();
    showToast('已加载示例预览图，可尝试调节角度与参数');
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ----------------------- Watermark Engine ----------------------- */

  /**
   * Builds an offscreen canvas containing a single unrotated watermark stamp
   * (either multi-line text or uploaded logo image) at full opacity.
   * Returns { canvas, contentW, contentH } or null if watermark is empty.
   */
  function buildStamp(targetW, targetH, settings, logoObj) {
    const baseUnit = Math.sqrt(targetW * targetH);

    if (settings.wmType === 'image') {
      if (!logoObj || !logoObj.img) return null;
      const logoImg = logoObj.img;
      const maxSide = Math.max(16, baseUnit * (settings.size / 100) * 3.5);
      const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
      let drawW, drawH;
      if (ratio >= 1) {
        drawW = maxSide;
        drawH = maxSide / ratio;
      } else {
        drawH = maxSide;
        drawW = maxSide * ratio;
      }
      const pad = 4;
      const sc = document.createElement('canvas');
      sc.width = Math.max(1, Math.ceil(drawW + pad * 2));
      sc.height = Math.max(1, Math.ceil(drawH + pad * 2));
      const sctx = sc.getContext('2d');
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(logoImg, pad, pad, drawW, drawH);
      return {
        canvas: sc,
        contentW: drawW,
        contentH: drawH,
      };
    }

    // Text watermark
    const rawText = (settings.text || '').replace(/\r\n/g, '\n');
    const lines = rawText.split('\n');
    if (lines.every((l) => l.trim() === '')) return null;

    const fontSize = Math.max(10, baseUnit * (settings.size / 100));
    const lineHeight = fontSize * 1.28;
    const fontWeight = settings.bold ? '700' : '400';
    const fontStr = `${fontWeight} ${fontSize}px ${settings.fontFamily}`;

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    mctx.font = fontStr;

    let maxLineW = 0;
    for (const line of lines) {
      const w = mctx.measureText(line).width;
      if (w > maxLineW) maxLineW = w;
    }
    const contentW = Math.max(fontSize * 0.6, maxLineW);
    const contentH = lines.length * lineHeight;

    const strokeW = settings.stroke ? Math.max(1.5, fontSize * 0.065) : 0;
    const shadowBlur = settings.shadow ? Math.max(3, fontSize * 0.14) : 0;
    const shadowOffset = settings.shadow ? Math.max(1, fontSize * 0.05) : 0;
    const pad = Math.ceil(strokeW + shadowBlur + shadowOffset + fontSize * 0.25);

    const sc = document.createElement('canvas');
    sc.width = Math.max(1, Math.ceil(contentW + pad * 2));
    sc.height = Math.max(1, Math.ceil(contentH + pad * 2));
    const sctx = sc.getContext('2d');

    sctx.font = fontStr;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';

    const lum = hexToLuminance(settings.color);
    const isLightText = lum > 0.5;
    const contrastStroke = isLightText ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.85)';
    const contrastShadow = isLightText ? 'rgba(15, 23, 42, 0.58)' : 'rgba(255, 255, 255, 0.55)';

    const centerX = sc.width / 2;
    const startY = sc.height / 2 - contentH / 2 + lineHeight / 2;

    if (settings.shadow) {
      sctx.shadowColor = contrastShadow;
      sctx.shadowBlur = shadowBlur;
      sctx.shadowOffsetX = shadowOffset;
      sctx.shadowOffsetY = shadowOffset;
    }

    if (settings.stroke) {
      sctx.lineWidth = strokeW;
      sctx.lineJoin = 'round';
      sctx.miterLimit = 2;
      sctx.strokeStyle = contrastStroke;
      lines.forEach((line, idx) => {
        sctx.strokeText(line, centerX, startY + idx * lineHeight);
      });
    }

    sctx.fillStyle = settings.color;
    lines.forEach((line, idx) => {
      sctx.fillText(line, centerX, startY + idx * lineHeight);
    });

    return {
      canvas: sc,
      contentW,
      contentH,
    };
  }

  /**
   * Computes center (cx, cy) for Single Watermark mode, accounting for
   * rotation bounding box so edge presets stay neatly inside margins.
   */
  function getSingleCenter(width, height, contentW, contentH, settings) {
    if (settings.posPreset === 'custom') {
      return {
        cx: clamp(settings.customX, 0, 1) * width,
        cy: clamp(settings.customY, 0, 1) * height,
      };
    }

    const rad = (settings.angle * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const rotHalfW = (contentW * cos + contentH * sin) / 2;
    const rotHalfH = (contentW * sin + contentH * cos) / 2;

    const baseUnit = Math.sqrt(width * height);
    const marginPx = baseUnit * (settings.margin / 100);

    const vKey = settings.posPreset[0]; // 't' | 'm' | 'b'
    const hKey = settings.posPreset[1]; // 'l' | 'c' | 'r'

    let cx = width / 2;
    if (hKey === 'l') cx = marginPx + rotHalfW;
    else if (hKey === 'r') cx = width - marginPx - rotHalfW;

    let cy = height / 2;
    if (vKey === 't') cy = marginPx + rotHalfH;
    else if (vKey === 'b') cy = height - marginPx - rotHalfH;

    return {
      cx: clamp(cx, Math.min(rotHalfW, width / 2), Math.max(width - rotHalfW, width / 2)),
      cy: clamp(cy, Math.min(rotHalfH, height / 2), Math.max(height - rotHalfH, height / 2)),
    };
  }

  /**
   * Renders sourceImg + watermark onto targetCanvas.
   */
  function renderToCanvas(targetCanvas, sourceImg, targetW, targetH, settings, options = {}) {
    const {
      showWatermark = true,
      fillOpaqueBg = false,
      drawSnapGuides = false,
      imageRotation = 0,
    } = options;

    if (targetCanvas.width !== targetW || targetCanvas.height !== targetH) {
      targetCanvas.width = targetW;
      targetCanvas.height = targetH;
    }

    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, targetW, targetH);

    if (fillOpaqueBg) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (imageRotation) {
      const rotDims = getRotatedDims(sourceImg.naturalWidth, sourceImg.naturalHeight, imageRotation);
      const imgScale = Math.min(targetW / rotDims.width, targetH / rotDims.height);
      const drawW = sourceImg.naturalWidth * imgScale;
      const drawH = sourceImg.naturalHeight * imgScale;
      ctx.translate(targetW / 2, targetH / 2);
      ctx.rotate((imageRotation * Math.PI) / 180);
      ctx.drawImage(sourceImg, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.drawImage(sourceImg, 0, 0, targetW, targetH);
    }
    ctx.restore();

    if (!showWatermark) return;

    const stamp = buildStamp(targetW, targetH, settings, state.logo);
    if (!stamp) return;

    const rad = (settings.angle * Math.PI) / 180;
    const alpha = clamp(settings.opacity / 100, 0.01, 1);

    ctx.save();
    ctx.globalAlpha = alpha;

    if (settings.layout === 'tile') {
      const minStepX = Math.max(24, targetW * 0.04);
      const minStepY = Math.max(24, targetH * 0.04);
      const stepX = Math.max(minStepX, stamp.contentW * (settings.gapX / 100));
      const stepY = Math.max(minStepY, stamp.contentH * (settings.gapY / 100));

      ctx.translate(targetW / 2, targetH / 2);
      ctx.rotate(rad);

      const diag = Math.hypot(targetW, targetH);
      const halfSpan = diag / 2 + Math.max(stamp.canvas.width, stamp.canvas.height);
      const cols = Math.min(60, Math.ceil(halfSpan / stepX));
      const rows = Math.min(60, Math.ceil(halfSpan / stepY));

      const halfSW = stamp.canvas.width / 2;
      const halfSH = stamp.canvas.height / 2;

      for (let row = -rows; row <= rows; row++) {
        const offsetX = settings.stagger && Math.abs(row) % 2 === 1 ? stepX / 2 : 0;
        const y = row * stepY;
        for (let col = -cols; col <= cols; col++) {
          const x = col * stepX + offsetX;
          ctx.drawImage(stamp.canvas, x - halfSW, y - halfSH);
        }
      }
    } else {
      const { cx, cy } = getSingleCenter(
        targetW,
        targetH,
        stamp.contentW,
        stamp.contentH,
        settings
      );
      ctx.translate(cx, cy);
      ctx.rotate(rad);
      ctx.drawImage(stamp.canvas, -stamp.canvas.width / 2, -stamp.canvas.height / 2);
    }

    ctx.restore();

    // Subtle alignment guides during active drag snap
    if (drawSnapGuides && (state.snapGuide.x || state.snapGuide.y)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.75)';
      ctx.lineWidth = Math.max(1, targetW / 700);
      ctx.setLineDash([6, 4]);
      if (state.snapGuide.x) {
        ctx.beginPath();
        ctx.moveTo(targetW / 2, 0);
        ctx.lineTo(targetW / 2, targetH);
        ctx.stroke();
      }
      if (state.snapGuide.y) {
        ctx.beginPath();
        ctx.moveTo(0, targetH / 2);
        ctx.lineTo(targetW, targetH / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function scheduleRender() {
    if (state.renderRaf) return;
    state.renderRaf = requestAnimationFrame(() => {
      state.renderRaf = 0;
      renderPreview();
    });
  }

  function renderPreview() {
    const active = state.images[state.activeIndex];
    if (!active) return;

    const rot = active.rotation || 0;
    const rotDims = getRotatedDims(active.width, active.height, rot);
    const scale = Math.min(1, PREVIEW_MAX_DIM / Math.max(rotDims.width, rotDims.height));
    const pw = Math.max(1, Math.round(rotDims.width * scale));
    const ph = Math.max(1, Math.round(rotDims.height * scale));

    renderToCanvas(el.previewCanvas, active.img, pw, ph, state.settings, {
      showWatermark: !state.isComparing,
      fillOpaqueBg: false,
      drawSnapGuides: state.isDraggingWm,
      imageRotation: rot,
    });
  }

  /* ----------------------- UI Sync Helpers ----------------------- */

  function syncControlsFromState() {
    const s = state.settings;

    // Watermark type tabs
    el.wmTypeBtns.forEach((btn) => {
      const active = btn.dataset.wmType === s.wmType;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.textControls.classList.toggle('hidden', s.wmType !== 'text');
    el.imageControls.classList.toggle('hidden', s.wmType !== 'image');

    // Text fields
    if (el.wmText.value !== s.text) el.wmText.value = s.text;
    el.wmFont.value = s.fontFamily;
    el.btnBold.classList.toggle('active', s.bold);
    el.btnBold.setAttribute('aria-pressed', String(s.bold));

    el.wmColor.value = s.color;
    el.wmColorHex.textContent = s.color.toUpperCase();
    el.swatchBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color.toLowerCase() === s.color.toLowerCase());
    });

    el.wmShadow.checked = s.shadow;
    el.wmStroke.checked = s.stroke;

    // Layout mode tabs
    el.layoutBtns.forEach((btn) => {
      const active = btn.dataset.layout === s.layout;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.tileControls.classList.toggle('hidden', s.layout !== 'tile');
    el.singleControls.classList.toggle('hidden', s.layout !== 'single');

    // Tile sliders
    el.tileGapX.value = s.gapX;
    el.valGapX.textContent = `${s.gapX}%`;
    el.tileGapY.value = s.gapY;
    el.valGapY.textContent = `${s.gapY}%`;
    el.tileStagger.checked = s.stagger;

    // Single position
    el.posBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pos === s.posPreset);
    });
    el.singleMargin.value = s.margin;
    el.valMargin.textContent = `${s.margin}%`;

    // Drag cue on preview canvas
    const isSingle = s.layout === 'single';
    el.previewCanvas.classList.toggle('draggable', isSingle);
    el.dragHint.classList.toggle('hidden', !isSingle || state.images.length === 0);

    // Angle controls
    el.wmAngle.value = s.angle;
    el.wmAngleNum.value = s.angle;
    el.angleBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.angle) === Number(s.angle));
    });

    // Size & Opacity
    el.wmSize.value = s.size;
    el.valSize.textContent = `${Number(s.size).toFixed(1)}%`;
    el.wmOpacity.value = s.opacity;
    el.valOpacity.textContent = `${s.opacity}%`;

    // Export format & quality
    el.formatBtns.forEach((btn) => {
      const active = btn.dataset.format === s.format;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.qualityWrap.classList.toggle('hidden', s.format === 'image/png');
    el.exportQuality.value = s.quality;
    el.valQuality.textContent = `${s.quality}%`;
  }

  function syncLogoUI() {
    if (state.logo) {
      el.logoEmpty.classList.add('hidden');
      el.logoLoaded.classList.remove('hidden');
      el.logoThumb.src = state.logo.url;
      el.logoName.textContent = state.logo.name;
    } else {
      el.logoEmpty.classList.remove('hidden');
      el.logoLoaded.classList.add('hidden');
      el.logoThumb.removeAttribute('src');
      el.logoName.textContent = '';
    }
  }

  function syncImageRotateUI() {
    const active = state.images[state.activeIndex];
    const hasActive = Boolean(active);
    const rot = hasActive ? active.rotation || 0 : 0;

    el.imgAngle.disabled = !hasActive;
    el.imgAngleNum.disabled = !hasActive;
    el.btnImgRotateLeft.disabled = !hasActive;
    el.btnImgRotateRight.disabled = !hasActive;
    el.btnImgRotate180.disabled = !hasActive;
    el.btnImgRotateReset.disabled = !hasActive || rot === 0;

    el.imgAngle.value = rot;
    el.imgAngleNum.value = rot;
    el.btnApplyRotateAll.classList.toggle('hidden', state.images.length <= 1);
  }

  function syncImagesUI() {
    const count = state.images.length;
    const hasImages = count > 0;

    el.emptyState.classList.toggle('hidden', hasImages);
    el.canvasWrap.classList.toggle('hidden', !hasImages);
    el.stageFooter.classList.toggle('hidden', !hasImages);
    el.filmstrip.classList.toggle('hidden', count <= 1);
    el.dragHint.classList.toggle('hidden', !hasImages || state.settings.layout !== 'single');

    el.btnClearImages.disabled = !hasImages;
    el.btnDownloadCurrent.disabled = !hasImages;

    if (count > 1) {
      el.btnDownloadAll.classList.remove('hidden');
      el.btnDownloadAll.disabled = false;
      el.btnDownloadAll.textContent = `批量打包下载 ZIP (${count} 张)`;
    } else {
      el.btnDownloadAll.classList.add('hidden');
      el.btnDownloadAll.disabled = true;
    }

    if (hasImages) {
      if (state.activeIndex < 0 || state.activeIndex >= count) {
        state.activeIndex = 0;
      }
      const active = state.images[state.activeIndex];
      const rot = active.rotation || 0;
      const rotDims = getRotatedDims(active.width, active.height, rot);
      el.metaFilename.textContent = active.name;
      el.metaFilename.title = active.name;
      el.metaDims.textContent =
        rot !== 0
          ? `${rotDims.width} × ${rotDims.height} · 旋转 ${rot}°`
          : `${rotDims.width} × ${rotDims.height}`;
      el.metaCount.textContent = count > 1 ? `第 ${state.activeIndex + 1} / ${count} 张` : '';
    }

    syncImageRotateUI();

    // Rebuild filmstrip
    el.filmstrip.innerHTML = '';
    if (count > 1) {
      state.images.forEach((item, idx) => {
        const btn = document.createElement('div');
        btn.className = `thumb-item${idx === state.activeIndex ? ' active' : ''}`;
        btn.setAttribute('role', 'button');
        btn.setAttribute('tabindex', '0');
        btn.title = item.name;

        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.name;
        if (item.rotation) {
          img.style.transform = `rotate(${item.rotation}deg)`;
        }

        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'thumb-remove';
        rm.title = '移除此图';
        rm.setAttribute('aria-label', `移除 ${item.name}`);
        rm.textContent = '×';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          removeImageAt(idx);
        });

        btn.addEventListener('click', () => {
          state.activeIndex = idx;
          syncImagesUI();
          scheduleRender();
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            state.activeIndex = idx;
            syncImagesUI();
            scheduleRender();
          }
        });

        btn.appendChild(img);
        if (item.rotation) {
          const badge = document.createElement('span');
          badge.className = 'thumb-angle';
          badge.textContent = `${item.rotation}°`;
          btn.appendChild(badge);
        }
        btn.appendChild(rm);
        el.filmstrip.appendChild(btn);
      });
    }
  }

  /* --------------------- Image & Logo Loading --------------------- */

  async function addImageFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith('image/'));
    if (files.length === 0) {
      showToast('请选择有效的图片文件 (JPG / PNG / WebP / GIF)');
      return;
    }

    let added = 0;
    let failed = 0;

    for (const file of files) {
      const url = URL.createObjectURL(file);
      try {
        const img = await decodeImageFromUrl(url);
        state.images.push({
          id: createUniqueId(),
          name: file.name || `image_${state.images.length + 1}.png`,
          img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          rotation: 0,
          url,
        });
        added++;
      } catch {
        URL.revokeObjectURL(url);
        failed++;
      }
    }

    if (added > 0) {
      if (state.activeIndex < 0) state.activeIndex = 0;
      else state.activeIndex = state.images.length - added;
      syncImagesUI();
      scheduleRender();
      if (failed > 0) {
        showToast(`成功添加 ${added} 张图片，${failed} 张格式不支持`);
      } else if (added > 1) {
        showToast(`已添加 ${added} 张图片`);
      }
    } else if (failed > 0) {
      showToast('图片解析失败，请确认文件格式受浏览器支持');
    }
  }

  function removeImageAt(idx) {
    const [removed] = state.images.splice(idx, 1);
    if (removed && removed.url) {
      URL.revokeObjectURL(removed.url);
    }
    if (state.images.length === 0) {
      state.activeIndex = -1;
    } else if (state.activeIndex >= state.images.length) {
      state.activeIndex = state.images.length - 1;
    }
    syncImagesUI();
    scheduleRender();
  }

  function clearAllImages() {
    for (const item of state.images) {
      if (item.url) URL.revokeObjectURL(item.url);
    }
    state.images = [];
    state.activeIndex = -1;
    syncImagesUI();
    showToast('已清空所有图片');
  }

  async function loadLogoFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('请选择有效的 Logo 图片文件');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await decodeImageFromUrl(url);
      if (state.logo && state.logo.url) URL.revokeObjectURL(state.logo.url);
      state.logo = { name: file.name, img, url };
      syncLogoUI();
      scheduleRender();
      showToast('已载入图片水印');
    } catch {
      URL.revokeObjectURL(url);
      showToast('Logo 图片解析失败');
    }
  }

  function removeLogo() {
    if (state.logo && state.logo.url) URL.revokeObjectURL(state.logo.url);
    state.logo = null;
    el.logoInput.value = '';
    syncLogoUI();
    scheduleRender();
  }

  /* ------------------ Direct Canvas Drag Positioning ------------------ */

  function getCurrentNormalizedCenter() {
    const active = state.images[state.activeIndex];
    if (!active) return { x: 0.5, y: 0.5 };
    if (state.settings.posPreset === 'custom') {
      return { x: state.settings.customX, y: state.settings.customY };
    }
    const rotDims = getRotatedDims(active.width, active.height, active.rotation || 0);
    const stamp = buildStamp(rotDims.width, rotDims.height, state.settings, state.logo);
    const cw = stamp ? stamp.contentW : 0;
    const ch = stamp ? stamp.contentH : 0;
    const { cx, cy } = getSingleCenter(rotDims.width, rotDims.height, cw, ch, state.settings);
    return { x: cx / rotDims.width, y: cy / rotDims.height };
  }

  function onCanvasPointerDown(e) {
    if (state.settings.layout !== 'single' || state.images.length === 0) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const rect = el.previewCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const current = getCurrentNormalizedCenter();
    state.settings.posPreset = 'custom';
    state.settings.customX = current.x;
    state.settings.customY = current.y;

    state.isDraggingWm = true;
    state.dragStart = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: current.x,
      startY: current.y,
    };

    el.previewCanvas.setPointerCapture(e.pointerId);
    el.previewCanvas.classList.add('dragging');
    syncControlsFromState();
  }

  function onCanvasPointerMove(e) {
    if (!state.isDraggingWm || !state.dragStart) return;
    const rect = el.previewCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - state.dragStart.pointerX) / rect.width;
    const dy = (e.clientY - state.dragStart.pointerY) / rect.height;

    let nx = clamp(state.dragStart.startX + dx, 0.02, 0.98);
    let ny = clamp(state.dragStart.startY + dy, 0.02, 0.98);

    // Subtle snap to exact center
    const snapThreshold = 0.012;
    const snapX = Math.abs(nx - 0.5) < snapThreshold;
    const snapY = Math.abs(ny - 0.5) < snapThreshold;
    if (snapX) nx = 0.5;
    if (snapY) ny = 0.5;

    state.snapGuide.x = snapX;
    state.snapGuide.y = snapY;
    state.settings.customX = nx;
    state.settings.customY = ny;

    scheduleRender();
  }

  function onCanvasPointerUp(e) {
    if (!state.isDraggingWm) return;
    state.isDraggingWm = false;
    state.dragStart = null;
    state.snapGuide.x = false;
    state.snapGuide.y = false;
    try {
      el.previewCanvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }
    el.previewCanvas.classList.remove('dragging');
    saveSettings();
    scheduleRender();
  }

  /* ------------------ Export & Offline ZIP Builder ------------------ */

  function renderExportBlob(item) {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      const mime = state.settings.format;
      const quality = state.settings.quality / 100;
      const rot = item.rotation || 0;
      const rotDims = getRotatedDims(item.width, item.height, rot);

      renderToCanvas(canvas, item.img, rotDims.width, rotDims.height, state.settings, {
        showWatermark: true,
        fillOpaqueBg: mime === 'image/jpeg',
        drawSnapGuides: false,
        imageRotation: rot,
      });

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('导出图片失败'));
        },
        mime,
        mime === 'image/png' ? undefined : quality
      );
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function downloadCurrentImage() {
    const active = state.images[state.activeIndex];
    if (!active) return;

    el.btnDownloadCurrent.disabled = true;
    const origLabel = el.btnDownloadCurrent.textContent;
    el.btnDownloadCurrent.textContent = '正在生成...';

    try {
      const blob = await renderExportBlob(active);
      const ext = getFormatExt(state.settings.format);
      const outName = `${stripExtension(active.name)}_watermark.${ext}`;
      triggerDownload(blob, outName);
      showToast(`已保存：${outName}`);
    } catch (err) {
      showToast(err.message || '保存失败');
    } finally {
      el.btnDownloadCurrent.disabled = state.images.length === 0;
      el.btnDownloadCurrent.textContent = origLabel;
    }
  }

  // Pure JS CRC32 + STORE ZIP (Method 0) for 100% offline batch export
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function createStoreZip(entries) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime =
      ((now.getHours() & 0x1f) << 11) |
      ((now.getMinutes() & 0x3f) << 5) |
      ((now.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
      (((now.getMonth() + 1) & 0x0f) << 5) |
      (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const data = entry.data;
      const crc = crc32(data);
      const size = data.length;

      // Local File Header (30 bytes + name)
      const lh = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // STORE method
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(lh, 30).set(nameBytes);

      localParts.push(new Uint8Array(lh), data);

      // Central Directory Header (46 bytes + name)
      const ch = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nameBytes);

      centralParts.push(new Uint8Array(ch));
      offset += lh.byteLength + size;
    }

    const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);

    // End of Central Directory Record (22 bytes)
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: 'application/zip',
    });
  }

  async function downloadAllAsZip() {
    if (state.images.length === 0) return;

    el.btnDownloadAll.disabled = true;
    el.btnDownloadCurrent.disabled = true;
    const ext = getFormatExt(state.settings.format);
    const entries = [];
    const usedNames = new Map();

    try {
      for (let i = 0; i < state.images.length; i++) {
        el.btnDownloadAll.textContent = `正在处理 (${i + 1}/${state.images.length})...`;
        const item = state.images[i];
        const blob = await renderExportBlob(item);
        const buf = await blob.arrayBuffer();

        const base = `${stripExtension(item.name)}_watermark`;
        const seen = usedNames.get(base) || 0;
        usedNames.set(base, seen + 1);
        const finalName = seen === 0 ? `${base}.${ext}` : `${base}_${seen + 1}.${ext}`;

        entries.push({ name: finalName, data: new Uint8Array(buf) });
      }

      const zipBlob = createStoreZip(entries);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(zipBlob, `watermarked_${stamp}.zip`);
      showToast(`已打包导出 ${entries.length} 张图片`);
    } catch (err) {
      showToast(err.message || '批量导出失败');
    } finally {
      syncImagesUI();
    }
  }

  /* ----------------------- Event Bindings ----------------------- */

  function setActiveImageRotation(nextDeg, rebuildList = true) {
    const active = state.images[state.activeIndex];
    if (!active) return;
    active.rotation = clamp(Math.round(nextDeg), -180, 180);
    if (rebuildList) {
      syncImagesUI();
    } else {
      const rot = active.rotation;
      const rotDims = getRotatedDims(active.width, active.height, rot);
      el.metaDims.textContent =
        rot !== 0
          ? `${rotDims.width} × ${rotDims.height} · 旋转 ${rot}°`
          : `${rotDims.width} × ${rotDims.height}`;
      syncImageRotateUI();
    }
    scheduleRender();
  }

  function rotateActiveImageBy(deltaDeg) {
    const active = state.images[state.activeIndex];
    if (!active) return;
    setActiveImageRotation(normalizeAngle((active.rotation || 0) + deltaDeg), true);
  }

  function updateSetting(patch) {
    Object.assign(state.settings, patch);
    saveSettings();
    syncControlsFromState();
    scheduleRender();
  }

  function bindEvents() {
    // Upload buttons
    el.btnAddImages.addEventListener('click', () => el.fileInput.click());
    el.btnPickEmpty.addEventListener('click', () => el.fileInput.click());
    el.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        addImageFiles(e.target.files);
        e.target.value = '';
      }
    });

    el.btnLoadSample.addEventListener('click', loadSampleImage);
    el.btnClearImages.addEventListener('click', clearAllImages);

    el.btnResetParams.addEventListener('click', () => {
      state.settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      syncControlsFromState();
      scheduleRender();
      showToast('已恢复默认水印参数');
    });

    // Drag & Drop files onto stage
    el.dropZone.addEventListener('dragenter', (e) => {
      e.preventDefault();
      state.dragCounter++;
      el.dropOverlay.classList.remove('hidden');
    });
    el.dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    el.dropZone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      state.dragCounter = Math.max(0, state.dragCounter - 1);
      if (state.dragCounter === 0) {
        el.dropOverlay.classList.add('hidden');
      }
    });
    el.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      state.dragCounter = 0;
      el.dropOverlay.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        addImageFiles(e.dataTransfer.files);
      }
    });

    // Clipboard Ctrl+V paste image
    window.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        addImageFiles(files);
      }
    });

    // Imported image rotation controls
    el.btnStageRotateLeft.addEventListener('click', () => rotateActiveImageBy(-90));
    el.btnStageRotateRight.addEventListener('click', () => rotateActiveImageBy(90));
    el.btnImgRotateLeft.addEventListener('click', () => rotateActiveImageBy(-90));
    el.btnImgRotateRight.addEventListener('click', () => rotateActiveImageBy(90));
    el.btnImgRotate180.addEventListener('click', () => rotateActiveImageBy(180));
    el.btnImgRotateReset.addEventListener('click', () => setActiveImageRotation(0, true));

    el.imgAngle.addEventListener('input', () => {
      setActiveImageRotation(Number(el.imgAngle.value), false);
    });
    el.imgAngle.addEventListener('change', () => {
      syncImagesUI();
    });
    el.imgAngleNum.addEventListener('input', () => {
      const val = parseFloat(el.imgAngleNum.value);
      if (Number.isNaN(val)) return;
      const active = state.images[state.activeIndex];
      if (!active) return;
      active.rotation = clamp(Math.round(val), -180, 180);
      el.imgAngle.value = active.rotation;
      el.btnImgRotateReset.disabled = active.rotation === 0;
      const rotDims = getRotatedDims(active.width, active.height, active.rotation);
      el.metaDims.textContent =
        active.rotation !== 0
          ? `${rotDims.width} × ${rotDims.height} · 旋转 ${active.rotation}°`
          : `${rotDims.width} × ${rotDims.height}`;
      scheduleRender();
    });
    el.imgAngleNum.addEventListener('blur', () => {
      const val = parseFloat(el.imgAngleNum.value);
      setActiveImageRotation(Number.isNaN(val) ? 0 : val, true);
    });
    el.btnApplyRotateAll.addEventListener('click', () => {
      const active = state.images[state.activeIndex];
      if (!active) return;
      const rot = active.rotation || 0;
      state.images.forEach((item) => {
        item.rotation = rot;
      });
      syncImagesUI();
      scheduleRender();
      showToast(`已将旋转角度 (${rot}°) 应用到全部 ${state.images.length} 张图片`);
    });

    // Compare original (press & hold)
    const startCompare = () => {
      state.isComparing = true;
      scheduleRender();
    };
    const endCompare = () => {
      if (!state.isComparing) return;
      state.isComparing = false;
      scheduleRender();
    };
    el.btnCompare.addEventListener('pointerdown', startCompare);
    el.btnCompare.addEventListener('pointerup', endCompare);
    el.btnCompare.addEventListener('pointerleave', endCompare);
    el.btnCompare.addEventListener('pointercancel', endCompare);

    // Canvas direct drag for Single mode
    el.previewCanvas.addEventListener('pointerdown', onCanvasPointerDown);
    el.previewCanvas.addEventListener('pointermove', onCanvasPointerMove);
    el.previewCanvas.addEventListener('pointerup', onCanvasPointerUp);
    el.previewCanvas.addEventListener('pointercancel', onCanvasPointerUp);

    // Watermark type switch
    el.wmTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ wmType: btn.dataset.wmType });
      });
    });

    // Text watermark controls
    el.wmText.addEventListener('input', () => {
      state.settings.text = el.wmText.value;
      saveSettings();
      scheduleRender();
    });

    el.textPresetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ text: btn.dataset.textPreset });
      });
    });

    el.wmFont.addEventListener('change', () => {
      updateSetting({ fontFamily: el.wmFont.value });
    });

    el.btnBold.addEventListener('click', () => {
      updateSetting({ bold: !state.settings.bold });
    });

    el.swatchBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ color: btn.dataset.color });
      });
    });

    el.wmColor.addEventListener('input', () => {
      updateSetting({ color: el.wmColor.value });
    });

    el.wmShadow.addEventListener('change', () => {
      updateSetting({ shadow: el.wmShadow.checked });
    });

    el.wmStroke.addEventListener('change', () => {
      updateSetting({ stroke: el.wmStroke.checked });
    });

    // Logo watermark controls
    el.btnPickLogo.addEventListener('click', () => el.logoInput.click());
    el.btnChangeLogo.addEventListener('click', () => el.logoInput.click());
    el.btnRemoveLogo.addEventListener('click', removeLogo);
    el.logoInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        loadLogoFile(e.target.files[0]);
      }
    });

    // Layout switch
    el.layoutBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ layout: btn.dataset.layout });
      });
    });

    // Tile controls
    el.tileGapX.addEventListener('input', () => {
      updateSetting({ gapX: Number(el.tileGapX.value) });
    });
    el.tileGapY.addEventListener('input', () => {
      updateSetting({ gapY: Number(el.tileGapY.value) });
    });
    el.tileStagger.addEventListener('change', () => {
      updateSetting({ stagger: el.tileStagger.checked });
    });

    // Single position controls
    el.posBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ posPreset: btn.dataset.pos });
      });
    });
    el.singleMargin.addEventListener('input', () => {
      updateSetting({ margin: Number(el.singleMargin.value) });
    });

    // Rotation Angle controls (slider + numeric input + presets)
    el.wmAngle.addEventListener('input', () => {
      updateSetting({ angle: Number(el.wmAngle.value) });
    });
    el.wmAngleNum.addEventListener('input', () => {
      const val = parseFloat(el.wmAngleNum.value);
      if (Number.isNaN(val)) return;
      const clamped = clamp(Math.round(val), -180, 180);
      state.settings.angle = clamped;
      el.wmAngle.value = clamped;
      el.angleBtns.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.angle) === clamped);
      });
      saveSettings();
      scheduleRender();
    });
    el.wmAngleNum.addEventListener('blur', () => {
      const val = parseFloat(el.wmAngleNum.value);
      const normalized = Number.isNaN(val) ? 0 : clamp(Math.round(val), -180, 180);
      updateSetting({ angle: normalized });
    });
    el.angleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ angle: Number(btn.dataset.angle) });
      });
    });

    // Size & Opacity
    el.wmSize.addEventListener('input', () => {
      updateSetting({ size: Number(el.wmSize.value) });
    });
    el.wmOpacity.addEventListener('input', () => {
      updateSetting({ opacity: Number(el.wmOpacity.value) });
    });

    // Export format & quality
    el.formatBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSetting({ format: btn.dataset.format });
      });
    });
    el.exportQuality.addEventListener('input', () => {
      updateSetting({ quality: Number(el.exportQuality.value) });
    });

    // Export actions
    el.btnDownloadCurrent.addEventListener('click', downloadCurrentImage);
    el.btnDownloadAll.addEventListener('click', downloadAllAsZip);
  }

  /* --------------------------- Init --------------------------- */

  syncControlsFromState();
  syncLogoUI();
  syncImagesUI();
  bindEvents();
})();
