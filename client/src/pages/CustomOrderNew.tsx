import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { Camera, CheckCircle2, Loader2, Ruler, X } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useAuth } from "@/lib/auth";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { SubpageShell, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { goBack } from "@/lib/navigation";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { type CustomOrderInfo, makingTime, niceDate } from "@/lib/customOrders";

/**
 * Place a custom order (approved design, 6 Dec 2026). 3 steps: your piece,
 * your size, review and send. The pieces and measurements are the shop's own.
 */
const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
const FOR_WHOM = ["Women", "Men", "Child"];
const OCCASIONS = ["Wedding", "Engagement", "Church", "Funeral", "Party", "Work", "Everyday"];

function Chip({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} data-testid={testId}
      className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${on ? "border-primary bg-primary/10 text-primary" : "border-border bg-background"}`}>
      {children}
    </button>
  );
}
function Field({ label, optional, hint, children }: { label: string; optional?: boolean; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold">{label}{optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}</div>
      {children}
      {hint && <p className="text-[12.5px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}
const inputCls = "h-12 w-full rounded-xl border border-input bg-background px-3.5 text-base outline-none focus:border-primary";
const areaCls = "min-h-[92px] w-full rounded-xl border border-input bg-background px-3.5 py-3 text-base outline-none focus:border-primary";

export default function CustomOrderNew() {
  const [, params] = useRoute("/custom-order/:storeId");
  const storeId = params?.storeId || "";
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth() as any;
  const { isMobile } = useMobileDevice();
  const isDark = useSubpageDark();

  const { data: info, isLoading } = useQuery<CustomOrderInfo>({ queryKey: [`/api/stores/${storeId}/custom-order-info`], enabled: Boolean(storeId) });

  const [step, setStep] = useState(1);
  const [piece, setPiece] = useState("");
  const [forWhom, setForWhom] = useState("");
  const [occasion, setOccasion] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [description, setDescription] = useState("");
  const [fabric, setFabric] = useState<"shop" | "buyer">("shop");
  const [colour, setColour] = useState("");
  const [usualSize, setUsualSize] = useState("");
  const [unit, setUnit] = useState<"in" | "cm">("in");
  const [measurements, setMeasurements] = useState<Record<string, string>>({});
  const [helpMeasuring, setHelpMeasuring] = useState(false);
  const [neededBy, setNeededBy] = useState("");
  const [fitNotes, setFitNotes] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ id: string; referenceCode: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) { setPhone((p) => p || user.phone || ""); setCity((c) => c || user.city || ""); }
  }, [user]);
  useEffect(() => { if (!authLoading && !isAuthenticated) navigate(`/auth?redirect=${encodeURIComponent(`/custom-order/${storeId}`)}`); }, [authLoading, isAuthenticated, navigate, storeId]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step, sent]);

  const minDate = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), []);
  const measurementNames = info?.measurements || [];

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true); setError(null);
    try {
      for (const file of Array.from(files).slice(0, 5 - photos.length)) {
        if (!file.type.startsWith("image/")) continue;
        const fd = new FormData(); fd.append("file", file);
        const res = await fetch("/api/upload/image", { method: "POST", body: fd, credentials: "include" });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j?.url) throw new Error(j?.error || "Upload failed");
        setPhotos((p) => [...p, j.url].slice(0, 5));
      }
    } catch (e: any) {
      setError(e?.message || "Couldn't add that photo. Try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const check = (n: number) => {
    if (n === 1) {
      if (!piece) return "Choose what you'd like made.";
      if (photos.length === 0) return "Add at least one photo of the style you want.";
      if (description.trim().length < 5) return "Describe the piece you'd like made.";
    }
    if (n === 2) {
      const hasAny = Object.values(measurements).some((v) => String(v).trim());
      if (!helpMeasuring && !usualSize && !hasAny && measurementNames.length > 0) return "Add your size or measurements, or tick that you need help measuring.";
    }
    if (n === 3) {
      if (!address.trim()) return "Add where it should be delivered.";
      if (phone.replace(/\D/g, "").length < 9) return "Add a phone number for delivery.";
    }
    return null;
  };
  const next = () => { const e = check(step); if (e) { setError(e); return; } setError(null); setStep(step + 1); };

  const send = async () => {
    const e = check(3); if (e) { setError(e); return; }
    setSending(true); setError(null);
    try {
      const res = await apiRequest("POST", "/api/custom-orders", {
        storeId, piece, forWhom, occasion, description, fabric, colour, photos, usualSize, unit, measurements,
        helpMeasuring, neededBy: neededBy || undefined, fitNotes, deliveryAddress: address, deliveryCity: city, deliveryPhone: phone,
      });
      const j = await res.json();
      setSent(j);
      void queryClient.invalidateQueries({ queryKey: ["/api/custom-orders/mine"] });
    } catch (err: any) {
      setError(String(err?.message || "Couldn't send. Try again.").replace(/^\d{3}:\s*/, "").replace(/^\{"error":"(.*)"\}$/, "$1"));
    } finally {
      setSending(false);
    }
  };

  const back = () => (step > 1 && !sent ? setStep(step - 1) : goBack(`/sellers/${storeId}`));
  const bars = (
    <div className="px-6 pt-1">
      <div className="flex gap-1.5">{[1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded ${i <= step ? "bg-primary" : "bg-muted"}`} />)}</div>
      <p className="mt-2 text-[13px] text-muted-foreground">Step {step} of 3 · {["Your piece", "Your size", "Review and send"][step - 1]}</p>
    </div>
  );
  const row = (k: string, v?: ReactNode) => v ? <div className="flex justify-between gap-4 border-b border-border py-3 text-[15px] last:border-0"><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div> : null;
  const sizeLine = [usualSize && `Size ${usualSize}`, ...measurementNames.filter((m) => measurements[m]).map((m) => `${m} ${measurements[m]}`)].filter(Boolean).join(" · ");

  let body: ReactNode;
  if (isLoading || authLoading) {
    body = <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  } else if (!info?.enabled) {
    body = <div className="px-6 py-16 text-center text-muted-foreground">This shop isn't taking custom orders right now.</div>;
  } else if (sent) {
    body = (
      <div className="px-6 pb-10 pt-6 text-center" data-testid="custom-order-sent">
        <CheckCircle2 className="mx-auto h-14 w-14 text-primary" strokeWidth={1.5} />
        <h2 className="mt-3 text-[22px] font-bold">Request sent</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{info.storeName} will reply with a price and a ready date. We'll let you know. Requests close if the shop doesn't reply in 3 days.</p>
        <p className="mt-3 text-sm">Reference <b>{sent.referenceCode}</b></p>
        <div className="mx-auto mt-6 max-w-sm space-y-3 text-left">
          {[["Request sent", "Done"], ["Price from the shop", "They reply with a price and ready date"], ["You pay on KiyuMart", "Only if you accept the price"], ["The shop makes it", "You'll see when it's ready"], ["Delivered to you", "Same delivery as any order"]].map(([t, sub], i) => (
            <div key={t} className="flex gap-3"><span className={`mt-0.5 h-5 w-5 shrink-0 rounded-full ${i === 0 ? "bg-primary" : i === 1 ? "border-2 border-primary" : "border-2 border-border"}`} /><span><span className={`block text-[15px] ${i > 1 ? "text-muted-foreground" : "font-semibold"}`}>{t}</span><span className="block text-[13px] text-muted-foreground">{sub}</span></span></div>
          ))}
        </div>
        <button type="button" onClick={() => navigate(`/custom-orders/${sent.id}`)} className="mt-7 h-12 w-full max-w-sm rounded-full bg-primary font-bold text-primary-foreground">See my custom order</button>
        <button type="button" onClick={() => navigate(`/sellers/${storeId}`)} className="mt-3 block w-full text-[15px] font-semibold text-primary">Keep shopping</button>
      </div>
    );
  } else {
    body = (
      <div className="pb-6">
        {bars}
        <div className="mx-6 mt-3.5 flex items-center gap-2.5 text-sm text-muted-foreground">
          {info.storeLogo ? <img src={info.storeLogo} alt="" className="h-7 w-7 rounded-full object-cover" /> : null}{info.storeName}
        </div>
        <div className="space-y-5 px-6 pt-5">
          {step === 1 && <>
            <Field label="What would you like made?" hint={[makingTime(info), "These are the pieces this shop makes."].filter(Boolean).join(". ")}>
              <div className="flex flex-wrap gap-2">{info.pieces!.map((p) => <Chip key={p} on={piece === p} onClick={() => setPiece(p)} testId={`chip-piece-${p}`}>{p}</Chip>)}</div>
            </Field>
            <Field label="Who is it for?" optional><div className="flex flex-wrap gap-2">{FOR_WHOM.map((p) => <Chip key={p} on={forWhom === p} onClick={() => setForWhom(forWhom === p ? "" : p)}>{p}</Chip>)}</div></Field>
            <Field label="Occasion" optional><div className="flex flex-wrap gap-2">{OCCASIONS.map((p) => <Chip key={p} on={occasion === p} onClick={() => setOccasion(occasion === p ? "" : p)}>{p}</Chip>)}</div></Field>
            <Field label="Photos of the style you want" hint="Up to 5 photos. A screenshot from Instagram or a picture of a dress you like is perfect.">
              <div className="flex flex-wrap gap-2.5">
                {photos.map((src) => (
                  <div key={src} className="relative h-24 w-[78px] overflow-hidden rounded-xl bg-muted">
                    <img src={src} alt="Style" className="h-full w-full object-cover" />
                    <button type="button" aria-label="Remove photo" onClick={() => setPhotos(photos.filter((x) => x !== src))} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-white text-black"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
                {photos.length < 5 && (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} data-testid="button-add-style-photo"
                    className="flex h-24 w-[78px] flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-border text-xs text-muted-foreground">
                    {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}Add
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
              </div>
            </Field>
            <Field label="Describe it" hint="Colour, length, sleeves, details. Phone numbers and links are removed.">
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="For example: long and loose, pearl detail on the sleeves, no slit" className={areaCls} data-testid="input-description" />
            </Field>
            <Field label="Fabric">
              {([["shop", "The shop provides the fabric", "They'll include it in the price"], ["buyer", "I'll bring my own fabric", "The shop tells you how many yards"]] as const).map(([v, t, sub]) => (
                <button key={v} type="button" onClick={() => setFabric(v)} aria-pressed={fabric === v}
                  className={`block w-full rounded-2xl border-[1.5px] p-3.5 text-left ${fabric === v ? "border-primary bg-primary/5" : "border-border"}`}>
                  <span className="block text-[15px] font-bold">{t}</span><span className="block text-[13px] text-muted-foreground">{sub}</span>
                </button>
              ))}
            </Field>
            <Field label="Colour" optional><input value={colour} onChange={(e) => setColour(e.target.value)} className={inputCls} placeholder="For example: burgundy" /></Field>
          </>}

          {step === 2 && <>
            <Field label="Your usual size" optional={measurementNames.length > 0}>
              <div className="flex flex-wrap gap-2">{SIZES.map((p) => <Chip key={p} on={usualSize === p} onClick={() => setUsualSize(usualSize === p ? "" : p)}>{p}</Chip>)}</div>
            </Field>
            {measurementNames.length > 0 && <>
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-bold">Measurements</span>
                <div className="flex rounded-full bg-muted p-1 text-sm">{(["in", "cm"] as const).map((u) => <button key={u} type="button" onClick={() => setUnit(u)} className={`rounded-full px-3.5 py-1.5 ${unit === u ? "bg-background font-bold shadow-sm" : "text-muted-foreground"}`}>{u === "in" ? "Inches" : "cm"}</button>)}</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {measurementNames.map((m) => (
                  <label key={m} className="space-y-1.5">
                    <span className="block text-[13px] font-semibold">{m}</span>
                    <span className="flex h-12 items-center rounded-xl border border-input px-3 focus-within:border-primary">
                      <input inputMode="decimal" value={measurements[m] || ""} onChange={(e) => setMeasurements({ ...measurements, [m]: e.target.value.replace(/[^\d.,]/g, "") })} className="w-full bg-transparent text-base font-semibold outline-none" placeholder="0" data-testid={`input-measure-${m}`} />
                      <span className="text-[13px] text-muted-foreground">{unit}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="flex gap-2 text-[13px] leading-snug text-muted-foreground"><Ruler className="h-4 w-4 shrink-0 text-primary" />Use a soft tape measure over light clothing. Measure the fullest part of the bust and hips, and the narrowest part of the waist.</p>
              <label className="flex gap-3 text-[15px] leading-snug">
                <input type="checkbox" checked={helpMeasuring} onChange={(e) => setHelpMeasuring(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[hsl(var(--primary))]" />
                I don't know my measurements. The shop can tell me what's needed, or I'll visit for a fitting.
              </label>
            </>}
            <Field label="When do you need it?" optional hint="The shop will tell you if they can make it in time.">
              <input type="date" min={minDate} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Anything else about the fit?" optional>
              <textarea value={fitNotes} onChange={(e) => setFitNotes(e.target.value)} placeholder="For example: I like it loose around the hips" className={areaCls} />
            </Field>
          </>}

          {step === 3 && <>
            <div>
              <div className="mb-2 text-[13px] font-semibold text-muted-foreground">Your piece</div>
              <div className="flex gap-2.5">{photos.map((src) => <img key={src} src={src} alt="" className="h-24 w-[78px] rounded-xl object-cover" />)}</div>
              <div className="mt-2">
                {row("Piece", [piece, forWhom].filter(Boolean).join(" · "))}
                {row("Occasion", occasion)}
                {row("Fabric", [fabric === "shop" ? "Shop provides" : "I'll bring it", colour].filter(Boolean).join(" · "))}
                {row("Needed by", niceDate(neededBy))}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
            <div>
              <div className="mb-1 text-[13px] font-semibold text-muted-foreground">Your size</div>
              {row(`Size${measurementNames.some((m) => measurements[m]) ? ` (${unit === "in" ? "inches" : "cm"})` : ""}`, sizeLine || (helpMeasuring ? "Shop will help me measure" : "Not given"))}
            </div>
            <Field label="Deliver to"><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} placeholder="House number, street, area" data-testid="input-address" /></Field>
            <Field label="Town or city" optional><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} placeholder="For example: Accra" /></Field>
            <Field label="Phone for delivery" hint="The shop only sees this after you pay, like any order."><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="024 000 0000" data-testid="input-phone" /></Field>
            <div className="rounded-2xl bg-primary/5 p-3.5 text-sm leading-relaxed">Nothing to pay now. The shop sends you a price and a ready date first. You pay on KiyuMart only if you accept.</div>
          </>}

          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>
        <div className="mt-7 flex gap-2.5 border-t border-border px-6 pt-3.5">
          {step > 1 && <button type="button" onClick={() => { setError(null); setStep(step - 1); }} className="h-12 flex-1 rounded-full border-[1.5px] border-border font-semibold">Back</button>}
          <button type="button" onClick={step < 3 ? next : send} disabled={sending || uploading} data-testid="button-custom-next"
            className="h-12 flex-[2] rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">
            {step === 1 ? "Next: your size" : step === 2 ? "Next: review" : sending ? "Sending…" : "Send to the shop"}
          </button>
        </div>
      </div>
    );
  }

  if (isMobile) {
    return <SubpageShell title={sent ? "" : "Place a custom order"} isDark={isDark} onBack={back} testId="page-custom-order">{body}</SubpageShell>;
  }
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container mx-auto max-w-xl flex-1 py-8">
        {!sent && <h1 className="mb-4 px-6 text-2xl font-bold">Place a custom order</h1>}
        <div className="rounded-2xl border border-border py-5">{body}</div>
      </main>
      <Footer />
    </div>
  );
}
