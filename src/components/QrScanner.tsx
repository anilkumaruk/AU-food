"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraOff } from "lucide-react";

/** Reads QR codes from the device camera. Browsers only allow camera access on HTTPS or localhost. */
export function QrScanner({ onCode }: { onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const callback = useRef(onCode);
  callback.current = onCode;

  useEffect(() => {
    let stream: MediaStream | undefined;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let last = 0;

    const tick = (t: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!v || v.readyState < 2 || !ctx || t - last < 150) return;
      last = t;
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      ctx.drawImage(v, 0, 0);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
      if (code?.data) callback.current(code.data);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("insecure");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return stream.getTracks().forEach((s) => s.stop());
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
        raf = requestAnimationFrame(tick);
      } catch (e) {
        setError((e as Error).message === "insecure"
          ? "The camera needs HTTPS or localhost. Use the token search below, or upload a photo of the code."
          : "Camera unavailable or permission denied. Use the token search below, or upload a photo of the code.");
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((s) => s.stop());
    };
  }, []);

  if (error) {
    return <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-2xl bg-slate-100 p-4 text-center text-sm text-slate-600"><CameraOff className="h-7 w-7 text-slate-400" aria-hidden />{error}</div>;
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-navy-950">
      <video ref={video} muted playsInline className="h-full w-full object-cover" aria-label="QR code scanner camera" />
      <div aria-hidden className="absolute inset-[12%] rounded-2xl border-2 border-dashed border-white/70" />
    </div>
  );
}

/** Fallback for devices without a usable camera: decode a QR code from an image. */
export async function decodeQrFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(frame.data, frame.width, frame.height)?.data ?? null;
}
