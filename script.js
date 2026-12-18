// Canvas dimensions and strip layout
const $ = (selector) => document.querySelector(selector);
const W = 520;
const H = 390;
const N = 4;
const PAD = 40;
const GAP = 20;
const FOOT = 110;
let CW = 0;
let CH = 0;

// Layout options: cols is the number of photo columns
const LAY = {
  strip: { n: "Strip 1×4", cols: 1 },
  grid: { n: "Grid 2×2", cols: 2 },
};

// Film and digicam inspired looks: b brightness, c contrast, s saturation,
// t RGB tint, f fade, v vignette, g grain, m monochrome
const PRE = {
  original: { n: "Original" },
  g7x: { n: "G7X", b: 1.04, c: 1.12, s: 1.1, t: [-2, 0, 5] },
  ccd: { n: "CCD Digicam", b: 1.1, c: 1.05, s: 1.15, t: [0, 3, 9], f: 0.04, v: 0.2 },
  canon: { n: "Canon Warm", b: 1.05, c: 1.05, s: 1.12, t: [9, 3, -5] },
  classic: { n: "Fuji Classic", c: 1.12, s: 0.78, t: [-2, 2, 6], f: 0.03 },
  velvia: { n: "Fuji Vivid", b: 1.02, c: 1.18, s: 1.4 },
  superia: { n: "Fuji Green", b: 1.02, c: 1.06, s: 1.1, t: [-5, 5, -1], g: 0.12 },
  pro: { n: "Fuji Airy", b: 1.08, c: 0.92, s: 0.9, t: [0, 4, 4], f: 0.06 },
  gold: { n: "Kodak Gold", b: 1.03, c: 1.05, s: 1.15, t: [11, 5, -9], g: 0.15 },
  portra: { n: "Portra", b: 1.04, c: 0.95, s: 0.92, t: [6, 2, 0], f: 0.04 },
  polaroid: { n: "Polaroid", b: 1.02, c: 0.95, s: 0.9, t: [6, 0, -5], f: 0.08, v: 0.28 },
  milk: { n: "Milk", b: 1.12, c: 0.85, s: 0.85, t: [0, 3, 6], f: 0.05 },
  retro: { n: "Retro 70s", s: 0.9, c: 1.02, t: [13, 4, -8], f: 0.1, g: 0.1, v: 0.2 },
  mono: { n: "Film B&W", m: 1, c: 1.2, g: 0.18, v: 0.15 },
  soft: { n: "Soft Mono", m: 1, c: 0.9, b: 1.08, f: 0.05 },
};

const FR = {
  white: { n: "White", bg: "#ffffff", fg: "#6B7078" },
  black: { n: "Black", bg: "#15171A", fg: "#9AA0A8" },
  blue: { n: "Blue", bg: "#2B59FF", fg: "#DCE4FF" },
  pink: { n: "Pink", bg: "#FFD6E4", fg: "#C2547E" },
  butter: { n: "Butter", bg: "#FFF0A8", fg: "#9A7B12" },
  sage: { n: "Sage", bg: "#CFE1C9", fg: "#4E6B49" },
  film: { n: "Film", bg: "#111111", fg: "#E6B84A", film: 1 },
  gingham: { n: "Gingham", bg: "#FFE3EC", fg: "#C2547E", pat: "gingham" },
  hearts: { n: "Hearts", bg: "#FFC9D9", fg: "#B03A67", pat: "♥", pc: "rgba(255,255,255,.6)" },
  stars: { n: "Stars", bg: "#1B2A6B", fg: "#FFE69A", pat: "★", pc: "rgba(255,230,154,.5)" },
  dots: { n: "Dots", bg: "#FFF4E0", fg: "#C8641E", pat: "dots", pc: "rgba(240,140,60,.5)" },
  stripes: { n: "Stripes", bg: "#ffffff", fg: "#2B59FF", pat: "stripes", pc: "rgba(43,89,255,.18)" },
  sunset: { n: "Sunset", grad: ["#FF9A8B", "#FF6A88", "#B26BFF"], fg: "#FFFFFF" },
};

const EMO = ["⭐", "💖", "🌿", "✨", "🎀", "🍒", "🌸", "😎", "🐱", "☁️", "💌", "🦋"];
const S = {
  f: "original",
  amt: 100,
  bri: 0,
  warm: 0,
  grain: 0,
  fade: 0,
  fr: "white",
  cap: "",
  st: [],
  sel: -1,
  lay: "strip",
};

// Shared application state and frequently used elements
let shots = [];
let stream = null;
let busy = false;
let facing = "user";
let raf = 0;
let drag = null;
let pick = 0;

const video = $("#video");
const cv = $("#strip");
const go = $("#go");
const dl = $("#dl");
const msg = $("#msg");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const coarse = matchMedia("(pointer:coarse)").matches;
const setMsg = (text) => {
  msg.textContent = text;
};

if (coarse && navigator.share) {
  dl.textContent = "Save or share";
}

// Layout geometry: canvas size and photo slots depend on the chosen layout
const cols = () => LAY[S.lay].cols;
const rows = () => Math.ceil(N / cols());

function fitLayout() {
  CW = PAD * 2 + cols() * W + (cols() - 1) * GAP;
  CH = PAD + rows() * H + (rows() - 1) * GAP + FOOT;
  cv.width = CW;
  cv.height = CH;
  $(".booth").dataset.layout = S.lay;
}

function slot(i) {
  const col = i % cols();
  const row = Math.floor(i / cols());
  return [PAD + col * (W + GAP), PAD + row * (H + GAP)];
}

fitLayout();

// Photo filters and adjustments
function grade(src) {
  const preset = PRE[S.f];
  const tint = preset.t || [0, 0, 0];
  const hasFilter = S.f !== "original";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;

  const context = canvas.getContext("2d");
  context.drawImage(src, 0, 0);

  if (!hasFilter && !S.bri && !S.warm && !S.grain && !S.fade) {
    return canvas;
  }

  const image = context.getImageData(0, 0, W, H);
  const pixels = image.data;
  const amount = S.amt / 100;
  const brightness = preset.b || 1;
  const contrast = preset.c || 1;
  const saturation = preset.s === undefined ? 1 : preset.s;
  const presetFade = preset.f || 0;
  const vignette = preset.v || 0;
  const presetGrain = preset.g || 0;

  // User adjustments are applied independently of filter intensity.
  const userBrightness = 1 + (S.bri / 100) * 0.5;
  const warmRed = 1 + (S.warm / 100) * 0.3;
  const warmBlue = 1 - (S.warm / 100) * 0.3;
  const userFade = (S.fade / 100) * 0.25;
  const userGrain = (S.grain / 100) * 0.4;
  const halfWidth = W / 2;
  const halfHeight = H / 2;
  const maxDistance = halfWidth * halfWidth + halfHeight * halfHeight;

  for (let i = 0, pixelIndex = 0; i < pixels.length; i += 4, pixelIndex++) {
    const originalRed = pixels[i];
    const originalGreen = pixels[i + 1];
    const originalBlue = pixels[i + 2];
    let red = originalRed;
    let green = originalGreen;
    let blue = originalBlue;

    if (hasFilter) {
      const luminance =
        0.299 * originalRed + 0.587 * originalGreen + 0.114 * originalBlue;

      if (preset.m) {
        red = green = blue = luminance;
      } else {
        red = luminance + (originalRed - luminance) * saturation;
        green = luminance + (originalGreen - luminance) * saturation;
        blue = luminance + (originalBlue - luminance) * saturation;
      }

      red = ((red - 128) * contrast + 128) * brightness + tint[0];
      green = ((green - 128) * contrast + 128) * brightness + tint[1];
      blue = ((blue - 128) * contrast + 128) * brightness + tint[2];

      if (presetFade) {
        red += (210 - red) * presetFade;
        green += (210 - green) * presetFade;
        blue += (210 - blue) * presetFade;
      }

      if (vignette) {
        const x = (pixelIndex % W) - halfWidth;
        const y = ((pixelIndex / W) | 0) - halfHeight;
        const multiplier = 1 - (vignette * (x * x + y * y)) / maxDistance;
        red *= multiplier;
        green *= multiplier;
        blue *= multiplier;
      }

      if (presetGrain) {
        const noise = (Math.random() - 0.5) * 255 * presetGrain * 0.35;
        red += noise;
        green += noise;
        blue += noise;
      }

      red = originalRed + (red - originalRed) * amount;
      green = originalGreen + (green - originalGreen) * amount;
      blue = originalBlue + (blue - originalBlue) * amount;
    }

    red *= userBrightness * warmRed;
    green *= userBrightness;
    blue *= userBrightness * warmBlue;

    if (userFade) {
      red += (210 - red) * userFade;
      green += (210 - green) * userFade;
      blue += (210 - blue) * userFade;
    }

    if (userGrain) {
      const noise = (Math.random() - 0.5) * 255 * userGrain * 0.35;
      red += noise;
      green += noise;
      blue += noise;
    }

    pixels[i] = red;
    pixels[i + 1] = green;
    pixels[i + 2] = blue;
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

const gradeKey = () => [S.f, S.amt, S.bri, S.warm, S.grain, S.fade].join();

function graded(shot) {
  const key = gradeKey();
  if (shot.k !== key) {
    shot.g = grade(shot.c);
    shot.k = key;
  }
  return shot.g;
}

function liveCss() {
  const preset = PRE[S.f];
  const amount = S.f === "original" ? 0 : S.amt / 100;
  const mix = (value, defaultValue) =>
    1 + ((value === undefined ? defaultValue : value) - 1) * amount;
  const brightness = mix(preset.b, 1) * (1 + (S.bri / 100) * 0.5);

  return `${preset.m ? `grayscale(${amount}) ` : ""}brightness(${brightness}) contrast(${mix(preset.c, 1)}) saturate(${preset.m ? 1 : mix(preset.s, 1)})`;
}

// Strip frame patterns, preview rendering, and final composition
function tile(frame) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 40;
  const context = canvas.getContext("2d");
  context.fillStyle = frame.pc || "rgba(0,0,0,.08)";
  context.textAlign = "center";
  context.textBaseline = "middle";

  if (frame.pat === "gingham") {
    context.fillStyle = "rgba(255,120,160,.26)";
    context.fillRect(0, 0, 20, 40);
    context.fillRect(0, 0, 40, 20);
  } else if (frame.pat === "dots") {
    context.beginPath();
    context.arc(20, 20, 5, 0, 7);
    context.fill();
  } else if (frame.pat === "stripes") {
    context.fillRect(0, 0, 10, 40);
  } else {
    context.font = "24px sans-serif";
    context.fillText(frame.pat, 20, 22);
  }

  return canvas;
}

function draw(context, includeSelection) {
  const frame = FR[S.fr];

  if (frame.grad) {
    const gradient = context.createLinearGradient(0, 0, 0, CH);
    frame.grad.forEach((color, index) => {
      gradient.addColorStop(index / (frame.grad.length - 1), color);
    });
    context.fillStyle = gradient;
  } else {
    context.fillStyle = frame.bg;
  }
  context.fillRect(0, 0, CW, CH);

  if (frame.pat) {
    context.fillStyle = context.createPattern(tile(frame), "repeat");
    context.fillRect(0, 0, CW, CH);
  }

  for (let i = 0; i < N; i++) {
    const [x, y] = slot(i);
    if (shots[i]) {
      context.drawImage(graded(shots[i]), x, y);
    } else {
      context.fillStyle = "rgba(128,128,128,.22)";
      context.fillRect(x, y, W, H);
    }
  }

  if (frame.film) {
    context.fillStyle = "rgba(255,255,255,.9)";
    for (let y = 14; y < CH; y += 44) {
      [12, CW - 28].forEach((x) => {
        context.beginPath();
        (context.roundRect || context.rect).call(context, x, y, 16, 22, 4);
        context.fill();
      });
    }
  }

  context.fillStyle = frame.fg;
  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  if (S.cap) {
    context.font = "600 46px Caveat,cursive";
    context.fillText(S.cap, CW / 2, CH - 48, CW - PAD * 2);
  } else {
    context.font = "600 24px Figtree,system-ui,sans-serif";
    context.fillText("Photobooth", CW / 2, CH - 56);
    context.font = "400 18px Figtree,system-ui,sans-serif";
    context.fillText(new Date().toLocaleDateString(), CW / 2, CH - 28);
  }

  context.textBaseline = "middle";
  S.st.forEach((sticker) => {
    context.font = `${sticker.s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    context.fillText(sticker.e, sticker.x, sticker.y);
  });

  const selected = S.st[S.sel];
  if (includeSelection && selected) {
    context.strokeStyle = "#2B59FF";
    context.lineWidth = 3;
    context.setLineDash([8, 6]);
    context.strokeRect(
      selected.x - selected.s * 0.62,
      selected.y - selected.s * 0.62,
      selected.s * 1.24,
      selected.s * 1.24,
    );
    context.setLineDash([]);
  }
}

function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    draw(cv.getContext("2d"), true);
    cv.style.touchAction = S.st.length ? "none" : "pan-y";
    dl.disabled = busy || !shots.length;
    updateRedo();
  });
}

function compose() {
  const canvas = document.createElement("canvas");
  canvas.width = CW;
  canvas.height = CH;
  draw(canvas.getContext("2d"), false);
  return canvas;
}

// Camera capture and uploaded photos
function addShot(source, sourceWidth, sourceHeight, mirror, index) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;

  const context = canvas.getContext("2d");
  const scale = Math.max(W / sourceWidth, H / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;

  if (mirror) {
    context.translate(W, 0);
    context.scale(-1, 1);
  }
  context.drawImage(
    source,
    (W - drawWidth) / 2,
    (H - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  if (index === undefined) {
    shots.push({ c: canvas });
  } else {
    shots[index] = { c: canvas };
  }
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $("#gateMsg").textContent =
      "This browser can’t open the camera here. Upload photos instead.";
    return;
  }

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
      audio: false,
    });

    video.srcObject = stream;
    await video.play();
    video.classList.toggle("rear", facing !== "user");
    $("#gate").hidden = true;
    go.disabled = false;
    setMsg("Ready when you are.");

    const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(
      (device) => device.kind === "videoinput",
    );
    $("#flip").hidden = cameras.length < 2;
  } catch (error) {
    $("#gateMsg").textContent =
      "Camera access is blocked or unavailable. Allow it in your browser settings, or upload photos instead.";
    $("#camBtn").textContent = "Try again";
  }
}

// Countdown, flash and capture for one slot of the strip
async function snap(index) {
  for (let count = 3; count > 0; count--) {
    $("#count").textContent = count;
    await wait(900);
  }
  $("#count").textContent = "";

  const flash = $("#flash");
  flash.classList.add("on");
  addShot(video, video.videoWidth, video.videoHeight, facing === "user", index);
  render();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => flash.classList.remove("on")),
  );
  await wait(700);
}

async function run() {
  if (busy || !stream) {
    return;
  }

  busy = true;
  shots = [];
  render();
  go.disabled = true;

  for (let i = 0; i < N; i++) {
    setMsg(`Photo ${i + 1} of ${N}`);
    await snap(i);
  }

  busy = false;
  go.disabled = false;
  go.textContent = "Retake";
  render();
  setMsg("Done. Edit your strip with Filter, Frame and Craft below.");
}

// Retake a single photo without redoing the other three
function updateRedo() {
  const redo = $("#redo");
  redo.hidden = !shots.length;
  redo.querySelectorAll("button").forEach((button) => {
    button.disabled = busy;
  });
}

async function redoOne(index) {
  if (busy) {
    return;
  }

  // No live camera (photos were uploaded): pick a replacement file instead.
  if (!stream) {
    pick = index;
    $("#one").click();
    return;
  }

  busy = true;
  go.disabled = true;
  render();
  setMsg(`Retaking photo ${index + 1}`);

  try {
    await snap(index);
    setMsg(`Photo ${index + 1} replaced.`);
  } finally {
    busy = false;
    go.disabled = false;
    render();
  }
}

async function loadFiles(files) {
  const selectedFiles = [...files].slice(0, N);
  if (!selectedFiles.length) {
    return;
  }

  shots = [];
  let failedCount = 0;
  for (const file of selectedFiles) {
    try {
      const bitmap = await createImageBitmap(file);
      addShot(bitmap, bitmap.width, bitmap.height, false);
    } catch (error) {
      failedCount++;
    }
  }

  render();
  if (!shots.length) {
    setMsg("Those files could not be read. Try JPG or PNG images.");
    return;
  }

  const loadedMessage = `Loaded ${shots.length} photo${shots.length > 1 ? "s" : ""}.`;
  const failedMessage = failedCount
    ? ` Skipped ${failedCount} unreadable file${failedCount > 1 ? "s" : ""}.`
    : "";
  setMsg(`${loadedMessage}${failedMessage} Edit with Filter, Frame and Craft below.`);
}

// Download and native sharing
function saveLink(blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "photobooth-strip.png";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  setMsg("Saved.");
}

async function download() {
  if (!shots.length) {
    return;
  }

  const blob = await new Promise((resolve) =>
    compose().toBlob(resolve, "image/png"),
  );
  if (!blob) {
    setMsg("Could not export the strip. Please try again.");
    return;
  }

  const file = new File([blob], "photobooth-strip.png", {
    type: "image/png",
  });

  if (coarse && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Photobooth Digital" });
      setMsg("Shared.");
      return;
    } catch (error) {
      if (error && error.name === "AbortError") {
        return;
      }
    }
  }

  saveLink(blob);
}

// Filter and frame selection controls
function chips(box, items, stateKey, onPick) {
  Object.entries(items).forEach(([key, item]) => {
    const button = document.createElement("button");
    button.dataset.k = key;
    button.setAttribute("aria-pressed", key === S[stateKey]);

    if (box.id === "frames") {
      const swatch = document.createElement("i");
      swatch.style.background = item.grad
        ? `linear-gradient(${item.grad.join(",")})`
        : item.bg;
      button.append(swatch);
    }

    button.append(item.n);
    box.append(button);
  });

  box.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) {
      return;
    }

    S[stateKey] = button.dataset.k;
    box.querySelectorAll("button").forEach((item) => {
      item.setAttribute("aria-pressed", item === button);
    });
    if (onPick) {
      onPick();
    }
    render();
  };
}

const FMT = {
  amt: (value) => `${value}%`,
  bri: (value) => `${value > 0 ? "+" : ""}${value}`,
  warm: (value) => `${value > 0 ? "+" : ""}${value}`,
  grain: (value) => `${value}%`,
  fade: (value) => `${value}%`,
};

function sync() {
  Object.keys(FMT).forEach((key) => {
    $("#" + key).value = S[key];
    $("#v-" + key).textContent = FMT[key](S[key]);
  });
  $("#amt").disabled = S.f === "original";
  video.style.filter = liveCss();
}

chips($("#filters"), PRE, "f", sync);
chips($("#frames"), FR, "fr");

// Switching layout resizes the canvas, so stickers are scaled to stay in place.
function changeLayout() {
  const oldW = CW;
  const oldH = CH;
  fitLayout();
  S.st.forEach((sticker) => {
    sticker.x *= CW / oldW;
    sticker.y *= CH / oldH;
  });
}

chips($("#layouts"), LAY, "lay", changeLayout);

Object.keys(FMT).forEach((key) => {
  $("#" + key).oninput = (event) => {
    S[key] = +event.target.value;
    $("#v-" + key).textContent = FMT[key](S[key]);
    video.style.filter = liveCss();
    render();
  };
});

$("#rst").onclick = () => {
  Object.assign(S, { amt: 100, bri: 0, warm: 0 });
  sync();
  render();
};

$("#cap").oninput = (event) => {
  S.cap = event.target.value;
  render();
};

$("#tabs").onclick = (event) => {
  const button = event.target.closest("button");
  if (!button) {
    return;
  }

  document.querySelectorAll("#tabs button").forEach((item) => {
    item.setAttribute("aria-pressed", item === button);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.hidden = panel.id !== "p-" + button.dataset.t;
  });
};

// Stickers: adding, selecting, resizing, and dragging
EMO.forEach((emoji) => {
  const button = document.createElement("button");
  button.textContent = emoji;
  button.setAttribute("aria-label", "Add sticker " + emoji);
  button.onclick = () => {
    S.st.push({
      e: emoji,
      x: CW / 2 + (Math.random() - 0.5) * (cols() > 1 ? 500 : 160),
      y: PAD + 80 + Math.random() * (CH - PAD - FOOT - 160),
      s: 90,
    });
    S.sel = S.st.length - 1;
    $("#stSize").value = 90;
    render();
  };
  $("#emo").append(button);
});

$("#stSize").oninput = (event) => {
  const sticker = S.st[S.sel];
  if (sticker) {
    sticker.s = +event.target.value;
    render();
  }
};

$("#stDel").onclick = () => {
  if (S.sel >= 0) {
    S.st.splice(S.sel, 1);
    S.sel = -1;
    render();
  }
};

$("#stClr").onclick = () => {
  S.st = [];
  S.sel = -1;
  render();
};

function pointerPosition(event) {
  const rect = cv.getBoundingClientRect();
  return [
    ((event.clientX - rect.left) * CW) / rect.width,
    ((event.clientY - rect.top) * CH) / rect.height,
  ];
}

cv.onpointerdown = (event) => {
  const [x, y] = pointerPosition(event);
  let hit = -1;

  for (let i = S.st.length - 1; i >= 0; i--) {
    const sticker = S.st[i];
    if (
      Math.abs(x - sticker.x) < sticker.s * 0.62 &&
      Math.abs(y - sticker.y) < sticker.s * 0.62
    ) {
      hit = i;
      break;
    }
  }

  S.sel = hit;
  if (hit >= 0) {
    drag = {
      dx: S.st[hit].x - x,
      dy: S.st[hit].y - y,
    };
    cv.setPointerCapture(event.pointerId);
    $("#stSize").value = S.st[hit].s;
  }
  render();
};

cv.onpointermove = (event) => {
  if (!drag) {
    return;
  }
  const [x, y] = pointerPosition(event);
  const sticker = S.st[S.sel];
  sticker.x = x + drag.dx;
  sticker.y = y + drag.dy;
  render();
};

cv.onpointerup = cv.onpointercancel = () => {
  drag = null;
};

// App controls and initial render
$("#redo").onclick = (event) => {
  const button = event.target.closest("button[data-i]");
  if (button) {
    redoOne(+button.dataset.i);
  }
};
$("#one").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) {
    return;
  }

  try {
    const bitmap = await createImageBitmap(file);
    addShot(bitmap, bitmap.width, bitmap.height, false, pick);
    render();
    setMsg(`Photo ${pick + 1} replaced.`);
  } catch (error) {
    setMsg("That file could not be read. Try a JPG or PNG image.");
  }
};
$("#camBtn").onclick = startCamera;
$("#file").onchange = (event) => {
  loadFiles(event.target.files);
  $("#gate").hidden = true;
  go.disabled = true;
  go.textContent = "Take 4 photos";
};
go.onclick = run;
dl.onclick = download;
$("#flip").onclick = () => {
  facing = facing === "user" ? "environment" : "user";
  startCamera();
};

sync();
render();

if (document.fonts) {
  document.fonts
    .load("600 46px Caveat")
    .then(render)
    .catch(() => {});
}

// Highlight the current section in the navigation
if ("IntersectionObserver" in window) {
  const navLinks = [...document.querySelectorAll(".nav nav a")];
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }
        const id = entry.target.id === "booth" ? "home" : entry.target.id;
        navLinks.forEach((link) =>
          link.setAttribute(
            "aria-current",
            link.getAttribute("href") === "#" + id ? "true" : "false",
          ),
        );
      });
    },
    { rootMargin: "-40% 0px -55% 0px" },
  );
  ["home", "booth", "how", "features"].forEach((id) => {
    const section = document.getElementById(id);
    if (section) {
      spy.observe(section);
    }
  });
}

// Word-by-word text reveal with GSAP + ScrollTrigger
(function () {
  if (!window.gsap || !window.ScrollTrigger) {
    return;
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  // Split plain text into one inline-block span per word.
  function splitWords(el) {
    const wrap = document.createElement("span");
    const words = el.textContent.trim().split(/\s+/);
    const spans = words.map((word, i) => {
      const span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      wrap.append(span);
      if (i < words.length - 1) {
        wrap.append(" ");
      }
      return span;
    });
    el.textContent = "";
    el.append(wrap);
    return spans;
  }

  // Hero text plays once on load; everything else follows the scroll.
  document.querySelectorAll(".hero h1, .hero .tagline").forEach((el) => {
    gsap.from(splitWords(el), {
      opacity: 0,
      y: "0.5em",
      duration: 0.6,
      ease: "power2.out",
      stagger: 0.08,
      delay: 0.15,
    });
  });

  // Scroll range for one text block, in absolute scroll pixels.
  // The reveal starts when the block enters the viewport and ends when it
  // reaches the 55% line, but never later than the bottom of the page, so
  // text near the page end always finishes revealing.
  function revealRange(el) {
    const max = ScrollTrigger.maxScroll(window);
    const rect = el.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    const bottom = rect.bottom + window.scrollY;
    const vh = window.innerHeight;

    const start = Math.max(0, Math.min(top - vh * 0.88, max - 40));
    const end = Math.max(start + 40, Math.min(bottom - vh * 0.55, max - 2));
    return { start, end };
  }

  document
    .querySelectorAll(
      ".block h2, .block .sub, .step h3, .step p, .kit-item h3, .kit-item p",
    )
    .forEach((el) => {
      gsap.fromTo(
        splitWords(el),
        { opacity: 0.12, y: "0.4em" },
        {
          opacity: 1,
          y: 0,
          ease: "none",
          stagger: 0.2,
          duration: 0.5,
          scrollTrigger: {
            trigger: el,
            start: () => revealRange(el).start,
            end: () => revealRange(el).end,
            scrub: true,
            invalidateOnRefresh: true,
          },
        },
      );
    });

  // Page height changes after load (camera, strip canvas, images), so
  // recalculate the ranges whenever the layout size changes.
  if (window.ResizeObserver) {
    let timer;
    new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => ScrollTrigger.refresh(), 150);
    }).observe(document.body);
  }
  window.addEventListener("load", () => ScrollTrigger.refresh());

  // Web fonts change text size, so recalculate trigger positions afterwards.
  if (document.fonts) {
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
})();

// Smooth scroll (Lenis) and card animations (Motion)
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  if (window.Lenis) {
    const lenis = new Lenis({ lerp: 0.1 });
    window.lenis = lenis;

    // Keep ScrollTrigger in sync with Lenis' virtual scroll position.
    if (window.gsap && window.ScrollTrigger) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const loop = (time) => {
        lenis.raf(time);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    // In-page links scroll through Lenis, offset by the floating nav.
    document.addEventListener("click", (event) => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.defaultPrevented) {
        return;
      }
      const id = link.getAttribute("href").slice(1);
      const target = document.getElementById(id);
      if (!target) {
        return;
      }
      event.preventDefault();
      const pad =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      lenis.scrollTo(target, { offset: id === "home" ? 0 : -pad, duration: 1.2 });
      try {
        history.pushState(null, "", "#" + id);
      } catch (error) {}
    });
  }

  if (!window.Motion) {
    return;
  }
  const { animate, inView, hover, press, stagger } = window.Motion;
  const spring = { type: "spring", stiffness: 300, damping: 22 };
  const ease = [0.22, 1, 0.36, 1];

  // Entrance: hero card on load, step and feature cards when scrolled into view.
  const heroCard = document.querySelector(".hero-card");
  if (heroCard) {
    animate(
      heroCard,
      { opacity: [0, 1], y: [36, 0], scale: [0.96, 1] },
      { duration: 0.8, ease },
    );
  }

  document.querySelectorAll(".steps, .kit").forEach((group) => {
    const cards = [...group.children];
    cards.forEach((card) => {
      card.style.opacity = 0;
    });
    inView(
      group,
      () => {
        animate(
          cards,
          { opacity: [0, 1], y: [40, 0] },
          { duration: 0.7, ease, delay: stagger(0.12) },
        );
      },
      { margin: "0px 0px -12% 0px" },
    );
  });

  // Hover (mouse and trackpad only) and press feedback.
  hover(".hero-card", (el) => {
    animate(el, { y: -4 }, spring);
    return () => animate(el, { y: 0 }, spring);
  });

  hover(".kit-item", (el) => {
    const demo = el.querySelector(".demo");
    animate(demo, { y: -6, scale: 1.03 }, spring);
    return () => animate(demo, { y: 0, scale: 1 }, spring);
  });

  hover(".step", (el) => {
    const num = el.querySelector("b");
    animate(num, { scale: 1.12 }, spring);
    return () => animate(num, { scale: 1 }, spring);
  });

  hover(".cta", (el) => {
    animate(el, { scale: 1.04 }, spring);
    return () => animate(el, { scale: 1 }, spring);
  });

  press(".cta, .under .primary, #dl", (el) => {
    if (el.disabled) {
      return;
    }
    animate(el, { scale: 0.95 }, { duration: 0.15 });
    return () => animate(el, { scale: el.matches(".cta:hover") ? 1.04 : 1 }, spring);
  });
})();