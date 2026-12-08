import { Html5Qrcode } from "html5-qrcode";
import { useEffect, useRef, useState } from "react";

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  paused?: boolean;
}

export function BarcodeScanner({ onScan, paused = false }: BarcodeScannerProps) {
  const [manual, setManual] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScan = useRef("");

  useEffect(() => {
    if (paused || !cameraOn) return;

    const id = "crib-qr-reader";
    const scanner = new Html5Qrcode(id);
    scannerRef.current = scanner;
    let mounted = true;

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 120 } },
        (decoded) => {
          if (!mounted || decoded === lastScan.current) return;
          lastScan.current = decoded;
          onScan(decoded.trim().toUpperCase());
        },
        () => {},
      )
      .catch((err: unknown) => {
        if (mounted) {
          setScanError(
            err instanceof Error ? err.message : "Camera unavailable",
          );
          setCameraOn(false);
        }
      });

    return () => {
      mounted = false;
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {});
      scannerRef.current = null;
    };
  }, [cameraOn, paused, onScan]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manual.trim().toUpperCase();
    if (code) onScan(code);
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

      <div
        id="crib-qr-reader"
        className={`overflow-hidden rounded-xl bg-black ${cameraOn ? "min-h-[200px]" : "hidden"}`}
      />

      {scanError && (
        <p className="mt-2 text-sm text-red-400">{scanError}</p>
      )}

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
    </div>
  );
}
