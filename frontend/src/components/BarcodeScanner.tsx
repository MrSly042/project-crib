import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { useEffect, useRef, useState } from "react";

interface CameraOption {
  id: string;
  label: string;
}

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  paused?: boolean;
}

const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
];

function friendlyCameraError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/NotAllowedError|Permission|denied/i.test(msg)) {
    return "Camera permission was blocked. Allow camera access for this site and try again.";
  }
  if (/NotFoundError|no camera|Requested device not found/i.test(msg)) {
    return "No camera was found. Plug one in, or type the barcode below.";
  }
  if (/NotReadableError|TrackStartError|in use/i.test(msg)) {
    return "The camera is already in use by another app or browser tab.";
  }
  if (/OverconstrainedError|facingMode/i.test(msg)) {
    return "This device has no rear camera. Choose another camera from the list.";
  }
  return "Could not start the camera. You can still type a barcode below.";
}

function pickDefaultCamera(cameras: CameraOption[]): string {
  const rear = cameras.find((c) =>
    /back|rear|environment|world/i.test(c.label),
  );
  return (rear ?? cameras[0])?.id ?? "";
}

export function BarcodeScanner({ onScan, paused = false }: BarcodeScannerProps) {
  const [manual, setManual] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [lastRead, setLastRead] = useState<string | null>(null);
  const [hint, setHint] = useState(
    "Fill the yellow box with the barcode. 1D labels and QR codes both work.",
  );

  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const lastScanAt = useRef(0);
  const lastValue = useRef("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (paused || !cameraOn) return;

    let cancelled = false;
    let scanner: Html5Qrcode | null = null;

    const handleDecoded = (decoded: string) => {
      const code = decoded.trim().toUpperCase();
      if (!code || cancelled) return;
      const now = Date.now();
      if (code === lastValue.current && now - lastScanAt.current < 2500) {
        return;
      }
      lastValue.current = code;
      lastScanAt.current = now;
      setLastRead(code);
      setHint(`Scanned ${code}`);
      onScanRef.current(code);
    };

    const config = {
      fps: 15,
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
        width: Math.floor(viewfinderWidth * 0.88),
        height: Math.max(
          90,
          Math.min(Math.floor(viewfinderHeight * 0.32), 150),
        ),
      }),
      aspectRatio: 1.777778,
      disableFlip: false,
    };

    const start = async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      if (cancelled) return;

      scanner = new Html5Qrcode("crib-qr-reader", {
        formatsToSupport: BARCODE_FORMATS,
        verbose: false,
      });

      try {
        const devices = await Html5Qrcode.getCameras();
        if (cancelled) return;
        const options = devices.map((d, i) => ({
          id: d.id,
          label: d.label || `Camera ${i + 1}`,
        }));
        setCameras(options);
        const selected = cameraId || pickDefaultCamera(options);

        const cameraConfig = selected
          ? selected
          : { facingMode: "environment" };
        await scanner.start(cameraConfig, config, handleDecoded, () => {});
      } catch (firstErr) {
        if (cancelled) return;
        try {
          await scanner.start(
            { facingMode: "environment" },
            config,
            handleDecoded,
            () => {},
          );
        } catch {
          if (!cancelled) {
            setScanError(friendlyCameraError(firstErr));
            setCameraOn(false);
          }
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      const instance = scanner;
      if (!instance) return;
      instance
        .stop()
        .then(() => instance.clear())
        .catch(() => {});
    };
  }, [cameraOn, cameraId, paused]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manual.trim().toUpperCase();
    if (!code) return;
    setLastRead(code);
    onScan(code);
  };

  const scanFromFile = async (file: File) => {
    setScanError(null);
    const scanner = new Html5Qrcode("crib-file-reader", {
      formatsToSupport: BARCODE_FORMATS,
      verbose: false,
    });
    try {
      const decoded = await scanner.scanFile(file, false);
      const code = decoded.trim().toUpperCase();
      setLastRead(code);
      setHint(`Scanned ${code} from photo`);
      onScan(code);
    } catch {
      setScanError(
        "No barcode found in that image. Try a sharper, closer photo.",
      );
    } finally {
      try {
        scanner.clear();
      } catch {
        /* ignore */
      }
    }
  };

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-400">
          Scan barcode
        </h2>
        <button
          type="button"
          onClick={() => {
            setScanError(null);
            setCameraOn((v) => !v);
          }}
          className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-600"
        >
          {cameraOn ? "Stop camera" : "Start camera"}
        </button>
      </div>

      {cameras.length > 1 && cameraOn && (
        <label className="mb-3 block text-xs text-slate-400">
          Camera
          <select
            value={cameraId}
            onChange={(e) => {
              setCameraId(e.target.value);
              setScanError(null);
            }}
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm text-slate-100"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div
        id="crib-qr-reader"
        className={`overflow-hidden rounded-xl bg-black ${cameraOn ? "min-h-[220px]" : "hidden"}`}
      />
      <div id="crib-file-reader" className="hidden" />

      {cameraOn && <p className="mt-2 text-xs text-slate-400">{hint}</p>}

      {lastRead && (
        <p className="mt-2 font-mono text-sm text-amber-300">
          Last scan: {lastRead}
        </p>
      )}

      {scanError && <p className="mt-2 text-sm text-red-400">{scanError}</p>}

      <form onSubmit={submitManual} className="mt-4 flex gap-2">
        <input
          type="text"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="Or type barcode (e.g. CRIB-001)"
          className="flex-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
        >
          Go
        </button>
      </form>

      <div className="mt-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void scanFromFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
        >
          Scan from photo
        </button>
      </div>
    </div>
  );
}
