import { useEffect, useRef, useState } from "react";
import { decodeBarcodeFromFile, videoToFile } from "../lib/decodeBarcode";

interface CameraOption {
  id: string;
  label: string;
}

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
}

function friendlyCameraError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/NotAllowedError|Permission|denied/i.test(msg)) {
    return "Camera permission was blocked. Allow camera access for this site and try again.";
  }
  if (/NotFoundError|no camera|Requested device not found/i.test(msg)) {
    return "No camera was found. Plug one in, or upload a photo below.";
  }
  if (/NotReadableError|TrackStartError|in use/i.test(msg)) {
    return "The camera is already in use by another app or browser tab.";
  }
  if (/OverconstrainedError|facingMode/i.test(msg)) {
    return "Could not open that camera. Try another camera, or upload a photo.";
  }
  return "Could not start the camera. You can still upload a photo or type a barcode.";
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const [manual, setManual] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [lastRead, setLastRead] = useState<string | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [needsRetake, setNeedsRetake] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const snapshotUrlRef = useRef<string | null>(null);

  const clearSnapshot = () => {
    if (snapshotUrlRef.current) {
      URL.revokeObjectURL(snapshotUrlRef.current);
      snapshotUrlRef.current = null;
    }
    setSnapshotUrl(null);
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (snapshotUrlRef.current) URL.revokeObjectURL(snapshotUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!cameraOn) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setPreviewReady(false);
      return;
    }

    let cancelled = false;
    let localStream: MediaStream | null = null;

    const start = async () => {
      setScanError(null);
      setPreviewReady(false);
      const video = cameraId
        ? { deviceId: { exact: cameraId } }
        : { facingMode: "environment" as const };
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video,
        });
      } catch (err) {
        if (cancelled) return;
        if (cameraId) {
          try {
            localStream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: true,
            });
          } catch (retryErr) {
            setScanError(friendlyCameraError(retryErr));
            setCameraOn(false);
            return;
          }
        } else {
          setScanError(friendlyCameraError(err));
          setCameraOn(false);
          return;
        }
      }

      if (cancelled) {
        localStream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = localStream;
      const node = videoRef.current;
      if (node) {
        node.srcObject = localStream;
        try {
          await node.play();
        } catch {
          /* autoplay can wait for metadata */
        }
      }

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        setCameras(
          devices
            .filter((device) => device.kind === "videoinput")
            .map((device, index) => ({
              id: device.deviceId,
              label: device.label || `Camera ${index + 1}`,
            })),
        );
      } catch {
        /* listing cameras is optional */
      }
    };

    void start();

    return () => {
      cancelled = true;
      localStream?.getTracks().forEach((track) => track.stop());
      if (streamRef.current === localStream) streamRef.current = null;
    };
  }, [cameraOn, cameraId]);

  const applyDecoded = (code: string) => {
    setNeedsRetake(false);
    setScanError(null);
    setLastRead(code);
    onScan(code);
  };

  const scanFile = async (file: File) => {
    setBusy(true);
    setScanError(null);
    setNeedsRetake(false);
    try {
      const code = await decodeBarcodeFromFile(file);
      if (code) {
        applyDecoded(code);
        return;
      }
      setNeedsRetake(true);
      setScanError(
        "Could not read a barcode or QR code in that photo. Move closer, reduce glare, and retake or upload again.",
      );
    } catch {
      setNeedsRetake(true);
      setScanError(
        "Could not read that image. Try another photo or type the barcode.",
      );
    } finally {
      setBusy(false);
    }
  };

  const showPreviewFile = (file: File) => {
    clearSnapshot();
    const url = URL.createObjectURL(file);
    snapshotUrlRef.current = url;
    setSnapshotUrl(url);
  };

  const takePicture = async () => {
    const video = videoRef.current;
    if (!video || !previewReady || !video.videoWidth) {
      setScanError("Wait for the camera preview, then take the picture.");
      return;
    }
    try {
      const file = await videoToFile(video);
      showPreviewFile(file);
      await scanFile(file);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "Could not capture the photo.",
      );
    }
  };

  const retake = () => {
    clearSnapshot();
    setNeedsRetake(false);
    setScanError(null);
    void videoRef.current?.play();
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manual.trim().toUpperCase();
    if (!code) return;
    applyDecoded(code);
  };

  const onPickFile = async (file: File) => {
    showPreviewFile(file);
    await scanFile(file);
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
            setNeedsRetake(false);
            clearSnapshot();
            setCameraOn((on) => !on);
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
              clearSnapshot();
            }}
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm text-slate-100"
          >
            <option value="">Default camera</option>
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {cameraOn && (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            className="block h-auto w-full min-h-[220px] object-cover"
            autoPlay
            muted
            playsInline
            onLoadedData={() => setPreviewReady(true)}
          />
          {snapshotUrl && (
            <img
              src={snapshotUrl}
              alt="Captured barcode"
              className="absolute inset-0 h-full w-full object-contain bg-black"
            />
          )}
        </div>
      )}

      {cameraOn && (
        <div className="mt-3 flex flex-wrap gap-2">
          {!snapshotUrl ? (
            <button
              type="button"
              disabled={busy || !previewReady}
              onClick={() => void takePicture()}
              className="flex-1 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {previewReady ? "Take picture" : "Starting camera…"}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={retake}
              className="flex-1 rounded-xl bg-slate-700 px-4 py-3 text-sm font-semibold hover:bg-slate-600 disabled:opacity-50"
            >
              Retake
            </button>
          )}
        </div>
      )}

      {cameraOn && !snapshotUrl && previewReady && (
        <p className="mt-2 text-xs text-slate-400">
          Line up the barcode or QR code, then take a picture to scan it.
        </p>
      )}

      {busy && (
        <p className="mt-2 text-xs text-slate-400">Reading barcode or QR code…</p>
      )}

      {needsRetake && (
        <p className="mt-2 text-sm text-amber-200">
          Retake or upload a closer photo with less glare.
        </p>
      )}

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
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onPickFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
        >
          Upload a photo
        </button>
      </div>
    </div>
  );
}
