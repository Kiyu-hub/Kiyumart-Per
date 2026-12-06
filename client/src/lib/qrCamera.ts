/**
 * One way to open the camera and read a QR code, used by every scanner
 * (pickup verify, delivery confirm).
 *
 * Why the camera "didn't work" before: the scanner box was hidden
 * (display:none) while the camera started, so the library measured a 0px box,
 * the scan area did not fit and start() failed. Callers now show the box
 * first, wait for layout, then call startQrCamera().
 */
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

export function createQrScanner(elementId: string): Html5Qrcode {
  return new Html5Qrcode(elementId, {
    verbose: false,
    formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
    experimentalFeatures: { useBarCodeDetectorIfSupported: true },
  } as any);
}

/** Wait until the browser has laid out the (now visible) scanner box. */
export function afterLayout(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

const config = {
  fps: 10,
  // Square scan area that always fits inside the box, even on small phones.
  qrbox: (w: number, h: number) => {
    const m = Math.min(w, h);
    const s = Math.max(50, Math.min(m - 8, Math.floor(m * 0.72)));
    return { width: s, height: s };
  },
};

export async function startQrCamera(scanner: Html5Qrcode, onText: (text: string) => void): Promise<void> {
  if (typeof window !== "undefined" && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)) {
    throw Object.assign(new Error("insecure"), { name: "InsecureContext" });
  }
  const onScan = (text: string) => onText(String(text || "").trim());
  const ignore = () => { /* no QR in this frame — keep scanning */ };
  try {
    await scanner.start({ facingMode: "environment" }, config, onScan, ignore);
  } catch (err: any) {
    const name = String(err?.name || err || "");
    if (/NotAllowed|Permission|Security/i.test(name)) throw err;
    // Some phones/laptops reject the "back camera" hint: pick a camera by id.
    const cams = await Html5Qrcode.getCameras().catch(() => [] as { id: string; label: string }[]);
    if (!cams.length) throw err;
    const back = cams.find((c) => /back|rear|environment/i.test(c.label)) || cams[cams.length - 1];
    await scanner.start(back.id, config, onScan, ignore);
  }
}

export function cameraErrorMessage(err: any): string {
  const s = `${err?.name || ""} ${err?.message || err || ""}`;
  if (/InsecureContext/i.test(s)) return "The camera only works on the secure (https) site. Type the buyer's code instead.";
  if (/NotAllowed|Permission/i.test(s)) return "Camera is blocked. Allow the camera for this site in your browser settings, then try again — or type the code.";
  if (/NotFound|no camera|Requested device not found/i.test(s)) return "No camera found on this device. Type the buyer's code instead.";
  if (/NotReadable|in use|Could not start video/i.test(s)) return "The camera is busy in another app. Close it and try again — or type the code.";
  return "We couldn't open the camera. Try again, or type the buyer's code.";
}

export async function stopQrCamera(scanner: Html5Qrcode | null): Promise<void> {
  if (!scanner) return;
  try { if (scanner.isScanning) await scanner.stop(); } catch { /* already stopped */ }
  try { scanner.clear(); } catch { /* nothing to clear */ }
}
