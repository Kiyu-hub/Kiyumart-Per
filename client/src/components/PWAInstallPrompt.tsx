import { createPortal } from "react-dom";
import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PWAInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const { favicon } = usePlatformSettings();

  useEffect(() => {
    // Detect if already installed
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
      return;
    }

    // iOS detection
    const isIOSDevice =
      /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;
    setIsIOS(isIOSDevice);

    // Dismiss if already dismissed this session
    if (sessionStorage.getItem("pwa-install-dismissed")) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      // Show after a short delay so user settles
      setTimeout(() => setIsVisible(true), 3000);
    };

    window.addEventListener("beforeinstallprompt", handler);

    // For iOS, show the prompt after 5s if not installed
    if (isIOSDevice && !sessionStorage.getItem("pwa-install-dismissed")) {
      setTimeout(() => setIsVisible(true), 5000);
    }

    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const { outcome } = await installEvent.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
      }
      setIsVisible(false);
      setInstallEvent(null);
    }
  };

  const handleDismiss = () => {
    setIsVisible(false);
    sessionStorage.setItem("pwa-install-dismissed", "1");
  };

  if (isInstalled || !isVisible) return null;

  const appIcon = favicon || "/icons/pwa-192x192.png";

  return createPortal(
    <div
      className="fixed inset-x-0 z-[10400] flex justify-center px-3 animate-in slide-in-from-bottom-4 duration-300 md:px-4"
      style={{ left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom, 0px) + 84px)" }}
      role="dialog"
        data-fullscreen=""
      aria-label="Install KiyuMart app"
      data-testid="install-app-popup"
    >
      <div className="w-full max-w-[420px] rounded-2xl border border-border bg-background p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <img
            src={appIcon}
            alt="KiyuMart"
            className="h-12 w-12 shrink-0 rounded-xl border border-border bg-white object-contain p-1"
            onError={(e) => { (e.currentTarget as HTMLImageElement).src = "/icons/pwa-192x192.png"; }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-foreground">Install KiyuMart</p>
            <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
              {isIOS ? (
                <>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</>
              ) : (
                "Add KiyuMart to your home screen for quicker shopping."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground"
            aria-label="Close"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {!isIOS && installEvent && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={handleDismiss} className="h-11 flex-1 rounded-full border border-border text-sm font-semibold text-foreground">
              Not now
            </button>
            <button type="button" onClick={handleInstall} className="h-11 flex-[1.4] rounded-full bg-[#00796B] text-sm font-semibold text-white">
              Install
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
