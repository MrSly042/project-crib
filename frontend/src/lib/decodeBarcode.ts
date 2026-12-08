import { BrowserMultiFormatReader } from "@zxing/browser";
import {
  BarcodeFormat,
  DecodeHintType,
  type Result,
} from "@zxing/library";
import { Html5Qrcode } from "html5-qrcode";
import jsQR from "jsqr";

const ZXING_FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.CODABAR,
  BarcodeFormat.ITF,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.DATA_MATRIX,
];

export function normalizeScannedCode(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  if (/^crib[-_]?\w+/i.test(text) || /^[A-Z0-9][A-Z0-9._-]{2,31}$/i.test(text)) {
    return text.toUpperCase();
  }
  return text;
}

function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.drawImage(source, 0, 0);
  return canvas;
}

export function trimDarkBorders(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  const luminance = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 128) return 255;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  const colMax = (x: number) => {
    let max = 0;
    for (let y = 0; y < height; y += 2) {
      const value = luminance(x, y);
      if (value > max) max = value;
    }
    return max;
  };
  const rowMax = (y: number) => {
    let max = 0;
    for (let x = 0; x < width; x += 2) {
      const value = luminance(x, y);
      if (value > max) max = value;
    }
    return max;
  };
  const isSidebarCol = (x: number) => colMax(x) < 50;
  const isSidebarRow = (y: number) => rowMax(y) < 50;
  let left = 0;
  let right = width - 1;
  let top = 0;
  let bottom = height - 1;
  while (left < right && isSidebarCol(left)) left += 1;
  while (right > left && isSidebarCol(right)) right -= 1;
  while (top < bottom && isSidebarRow(top)) top += 1;
  while (bottom > top && isSidebarRow(bottom)) bottom -= 1;
  const cap = 6;
  left = Math.max(0, left - cap);
  right = Math.min(width - 1, right + cap);
  top = Math.max(0, top - cap);
  bottom = Math.min(height - 1, bottom + cap);
  const w = right - left + 1;
  const h = bottom - top + 1;
  if (w < 40 || h < 20 || w < width * 0.35) return source;
  const quiet = 24;
  const cropped = document.createElement("canvas");
  cropped.width = w + quiet * 2;
  cropped.height = h + quiet * 2;
  const out = cropped.getContext("2d", { willReadFrequently: true });
  if (!out) return source;
  out.fillStyle = "#ffffff";
  out.fillRect(0, 0, cropped.width, cropped.height);
  out.drawImage(source, left, top, w, h, quiet, quiet, w, h);
  const croppedData = out.getImageData(0, 0, cropped.width, cropped.height);
  const cd = croppedData.data;
  const lumAt = (x: number, y: number) => {
    const i = (y * cropped.width + x) * 4;
    return 0.299 * cd[i] + 0.587 * cd[i + 1] + 0.114 * cd[i + 2];
  };
  const whitenCol = (x: number) => {
    let max = 0;
    for (let y = 0; y < cropped.height; y += 2) {
      const value = lumAt(x, y);
      if (value > max) max = value;
    }
    if (max >= 50) return;
    for (let y = 0; y < cropped.height; y += 1) {
      const i = (y * cropped.width + x) * 4;
      cd[i] = cd[i + 1] = cd[i + 2] = 255;
      cd[i + 3] = 255;
    }
  };
  for (let x = 0; x < cropped.width; x += 1) {
    let max = 0;
    for (let y = 0; y < cropped.height; y += 2) {
      const value = lumAt(x, y);
      if (value > max) max = value;
    }
    if (max >= 50) break;
    whitenCol(x);
  }
  for (let x = cropped.width - 1; x >= 0; x -= 1) {
    let max = 0;
    for (let y = 0; y < cropped.height; y += 2) {
      const value = lumAt(x, y);
      if (value > max) max = value;
    }
    if (max >= 50) break;
    whitenCol(x);
  }
  out.putImageData(croppedData, 0, 0);
  return cropped;
}

function scaleCanvas(source: HTMLCanvasElement, minEdge: number): HTMLCanvasElement {
  const edge = Math.min(source.width, source.height);
  if (edge >= minEdge) return source;
  const scale = minEdge / Math.max(edge, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function binarize(source: HTMLCanvasElement, threshold: number): HTMLCanvasElement {
  const canvas = cloneCanvas(source);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const v = y >= threshold ? 255 : 0;
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function dropFineGrid(source: HTMLCanvasElement): HTMLCanvasElement {
  const small = document.createElement("canvas");
  small.width = Math.max(24, Math.round(source.width / 6));
  small.height = Math.max(24, Math.round(source.height / 6));
  const sctx = small.getContext("2d");
  if (!sctx) return source;
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(source, 0, 0, small.width, small.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(source.width, 400);
  canvas.height = Math.max(source.height, 400);
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function decodeWithZxing(canvas: HTMLCanvasElement): string | null {
  try {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, ZXING_FORMATS);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);
    const result: Result = reader.decodeFromCanvas(canvas);
    const value = result?.getText()?.trim();
    return value ? normalizeScannedCode(value) : null;
  } catch {
    return null;
  }
}

function decodeQrWithJsQR(canvas: HTMLCanvasElement): string | null {
  try {
    const sized = scaleCanvas(canvas, 300);
    const ctx = sized.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const image = ctx.getImageData(0, 0, sized.width, sized.height);
    const result = jsQR(image.data, image.width, image.height, {
      inversionAttempts: "attemptBoth",
    });
    const value = result?.data?.trim();
    return value ? normalizeScannedCode(value) : null;
  } catch {
    return null;
  }
}

async function decodeWithBarcodeDetector(
  source: ImageBitmapSource,
): Promise<string | null> {
  const Detector = (
    window as Window & {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => {
        detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
      };
    }
  ).BarcodeDetector;
  if (!Detector) return null;
  try {
    const supported =
      typeof (
        Detector as unknown as { getSupportedFormats?: () => Promise<string[]> }
      ).getSupportedFormats === "function"
        ? await (
            Detector as unknown as { getSupportedFormats: () => Promise<string[]> }
          ).getSupportedFormats()
        : [
            "qr_code",
            "code_128",
            "code_39",
            "code_93",
            "codabar",
            "ean_13",
            "ean_8",
            "upc_a",
            "upc_e",
            "itf",
            "data_matrix",
          ];
    const wanted = [
      "qr_code",
      "code_128",
      "code_39",
      "code_93",
      "codabar",
      "ean_13",
      "ean_8",
      "upc_a",
      "upc_e",
      "itf",
      "data_matrix",
    ].filter((format) => supported.includes(format));
    const detector = wanted.length
      ? new Detector({ formats: wanted })
      : new Detector();
    const codes = await detector.detect(source);
    const value = codes[0]?.rawValue?.trim();
    return value ? normalizeScannedCode(value) : null;
  } catch {
    return null;
  }
}

async function scanFileWithHtml5(file: File): Promise<string | null> {
  const id = `crib-scan-${crypto.randomUUID()}`;
  const host = document.createElement("div");
  host.id = id;
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;width:800px;height:600px;";
  document.body.appendChild(host);
  const scanner = new Html5Qrcode(id);
  try {
    const decoded = await scanner.scanFile(file, false);
    const value = decoded?.trim();
    return value ? normalizeScannedCode(value) : null;
  } catch {
    return null;
  } finally {
    try {
      await scanner.clear();
    } catch {
      /* ignore */
    }
    host.remove();
  }
}

function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Could not encode image"));
        return;
      }
      resolve(new File([blob], name, { type: "image/png" }));
    }, "image/png");
  });
}

export async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true, alpha: true });
  if (!ctx) throw new Error("Canvas is not available");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

export function videoToFile(video: HTMLVideoElement): Promise<File> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    return Promise.reject(new Error("Camera frame is not ready"));
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas is not available"));
  ctx.drawImage(video, 0, 0, width, height);
  return canvasToFile(canvas, "capture.png");
}

function decodeCanvasVariants(source: HTMLCanvasElement): string | null {
  const trimmed = trimDarkBorders(source);
  const scaled = scaleCanvas(trimmed, 240);
  const candidates = [
    source,
    trimmed,
    scaled,
    binarize(scaled, 150),
    binarize(scaled, 190),
    dropFineGrid(trimmed),
    binarize(dropFineGrid(trimmed), 170),
  ];
  for (const canvas of candidates) {
    const zxing = decodeWithZxing(canvas);
    if (zxing) return zxing;
    const qr = decodeQrWithJsQR(canvas);
    if (qr) return qr;
  }
  return null;
}

export async function decodeBarcodeFromFile(file: File): Promise<string | null> {
  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = await fileToCanvas(file);
  } catch {
    canvas = null;
  }

  if (canvas) {
    const fromDetector = await decodeWithBarcodeDetector(canvas);
    if (fromDetector) return fromDetector;
    const fromVariants = decodeCanvasVariants(canvas);
    if (fromVariants) return fromVariants;
  }

  const fromHtml5 = await scanFileWithHtml5(file);
  if (fromHtml5) return fromHtml5;

  if (!canvas) return null;
  try {
    const processed = await canvasToFile(trimDarkBorders(canvas), "processed.png");
    return scanFileWithHtml5(processed);
  } catch {
    return null;
  }
}
