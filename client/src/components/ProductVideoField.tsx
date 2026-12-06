import { useEffect, useState } from "react";
import { Link2, Upload, X, Loader2 } from "lucide-react";
import MediaUploadInput from "@/components/MediaUploadInput";
import CleanVideoPlayer from "@/components/CleanVideoPlayer";
import { detectVideoProvider, isDirectVideoUrl } from "@/lib/videoPlayback";

/**
 * Product video: paste a link from TikTok, YouTube, Instagram, Facebook or Vimeo
 * (the main way), or upload a video file. The value is one URL, as before.
 */
const SITE_NAMES: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", vimeo: "Vimeo", direct: "Uploaded" };

export default function ProductVideoField({
  value,
  onChange,
  required = false,
  label = "Product video",
  testId = "product-video",
}: {
  value: string;
  onChange: (url: string) => void;
  required?: boolean;
  label?: string;
  testId?: string;
}) {
  const current = String(value || "").trim();
  const currentIsUpload = Boolean(current) && isDirectVideoUrl(current);
  const [mode, setMode] = useState<"link" | "upload">(currentIsUpload ? "upload" : "link");
  const [text, setText] = useState(currentIsUpload ? "" : current);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Keep the box in step when the form loads an existing product.
    if (current && !isDirectVideoUrl(current)) setText(current);
    if (current && isDirectVideoUrl(current)) setMode("upload");
  }, [current]);

  const check = async (raw: string) => {
    const pasted = raw.trim();
    setError(null);
    if (!pasted) { onChange(""); return; }
    if (pasted === current) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/video-link/check?url=${encodeURIComponent(pasted)}`, { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setError(body?.error || "This link didn't work. Copy the link from the video's Share button."); return; }
      setText(body.url);
      onChange(body.url);
    } catch {
      setError("Couldn't check the link. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  };

  const provider = current ? detectVideoProvider(current) : "unknown";
  const site = SITE_NAMES[provider];

  return (
    <div className="space-y-3" data-testid={testId}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">
          {label}
          {!required && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
        </span>
        <div className="flex rounded-full bg-muted p-1 text-sm" role="tablist">
          {(["link", "upload"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${mode === m ? "bg-background shadow-sm" : "text-muted-foreground"}`}
              data-testid={`${testId}-mode-${m}`}
            >
              {m === "link" ? <Link2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              {m === "link" ? "Paste a link" : "Upload"}
            </button>
          ))}
        </div>
      </div>

      {mode === "link" ? (
        <div className="space-y-1.5">
          <div className="relative">
            <input
              type="url"
              inputMode="url"
              value={text}
              placeholder="Paste a TikTok, YouTube or Instagram link"
              onChange={(e) => { setText(e.target.value); setError(null); }}
              onPaste={(e) => { const t = e.clipboardData.getData("text"); if (t) { e.preventDefault(); setText(t); void check(t); } }}
              onBlur={() => void check(text)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void check(text); } }}
              className="h-12 w-full rounded-xl border border-input bg-background pl-3.5 pr-10 text-base outline-none focus:border-primary"
              data-testid={`${testId}-link`}
            />
            {checking ? (
              <Loader2 className="absolute right-3 top-3.5 h-5 w-5 animate-spin text-muted-foreground" />
            ) : text ? (
              <button type="button" aria-label="Clear link" onClick={() => { setText(""); setError(null); onChange(""); }} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          {error ? (
            <p className="text-sm text-destructive" role="alert">{error}</p>
          ) : (
            <p className="text-xs text-muted-foreground">On the video, tap Share, then Copy link, and paste it here. The video plays on your product page.</p>
          )}
        </div>
      ) : (
        <MediaUploadInput
          id={`${testId}-upload`}
          label=""
          value={currentIsUpload ? current : ""}
          onChange={(url: string) => { setError(null); onChange(url); }}
          accept="video"
          placeholder="Upload from your phone or computer"
          description="A short MP4 or WEBM. Longer videos are trimmed and made smaller automatically."
          compact
        />
      )}

      {current && (mode === "link" ? !currentIsUpload : currentIsUpload) && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-primary">{site ? `${site} video added` : "Video added"}</p>
          <div className="max-w-[220px]">
            <CleanVideoPlayer videoUrl={current} title="Video preview" compact />
          </div>
        </div>
      )}
    </div>
  );
}
