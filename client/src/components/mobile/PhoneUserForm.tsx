/**
 * Add / edit user on phones (approved design, 6 Dec 2026). Works with the same
 * react-hook-form instance and checks as the desktop page; only the fields for
 * the chosen role show.
 */
import { MobileSellerShell, Pills, PrimaryButton, SectionLabel, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { FormRow, PlainInput, SmallButton } from "@/components/mobile/AdminPhone";

export function PhoneUserForm({ title, form, roles, storeTypes, zones, showRiders, saving, saveLabel, onSubmit, onCancel, withPassword }: {
  title: string;
  form: any;
  roles: { value: string; label: string }[];
  storeTypes: { value: string; label: string }[];
  zones: { id: string; name: string; city?: string | null }[];
  showRiders: boolean;
  saving: boolean;
  saveLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  withPassword?: boolean;
}) {
  const p = sellerPalette();
  const w = form.watch;
  const role = w("role");
  const errors = form.formState.errors || {};
  const err = (k: string) => (errors as any)?.[k]?.message as string | undefined;
  const setV = (k: string, v: any) => form.setValue(k, v, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  const text = (k: string, label: string, opts: { type?: string; placeholder?: string; hint?: string } = {}) => (
    <FormRow label={label} error={err(k)} hint={opts.hint}><PlainInput type={opts.type} value={w(k) || ""} onChange={(v) => setV(k, v)} placeholder={opts.placeholder} testId={`m-user-${k}`} /></FormRow>
  );
  const anyErrors = Object.keys(errors).length > 0;
  return (
    <MobileSellerShell title={title} testId="m-admin-user-form" back={onCancel}>
      {text("name", "Full name", { placeholder: "e.g. Ama Serwaa" })}
      {text("email", "Email", { type: "email" })}
      {text("phone", "Phone", { type: "tel", placeholder: "024 000 0000" })}
      {withPassword && text("password", "First password", { type: "password", hint: "They'll be asked to change it." })}
      <SectionLabel>Role</SectionLabel>
      <Pills items={roles.filter((r) => showRiders || r.value !== "rider")} value={role} onChange={(v) => setV("role", v)} />

      {role === "seller" && (<>
        <SectionLabel>Shop details</SectionLabel>
        {storeTypes.length > 0 && (<>
          <div style={{ padding: "0 24px 6px", fontSize: 13, fontWeight: 600, color: p.soft }}>What they sell</div>
          <Pills items={storeTypes.map((s) => ({ value: s.value, label: s.label.split(" (")[0] }))} value={w("storeType") || ""} onChange={(v) => setV("storeType", v)} />
        </>)}
        {text("businessAddress", "Shop address")}
        {text("nationalIdCard", "Ghana Card number", { placeholder: "GHA-000000000-0" })}
      </>)}

      {role === "rider" && showRiders && (<>
        <SectionLabel>Rider details</SectionLabel>
        {text("nationalIdCard", "Ghana Card number")}
        {text("businessAddress", "Home address")}
        {text("riderCity", "City", { placeholder: "Accra" })}
        {text("riderRegion", "Region", { placeholder: "Greater Accra" })}
        <div style={{ padding: "14px 24px 6px", fontSize: 13, fontWeight: 600, color: p.soft }}>Vehicle</div>
        <Pills items={[{ value: "bicycle", label: "Bicycle" }, { value: "motorcycle", label: "Motorbike" }, { value: "car", label: "Car" }]} value={w("vehicleType") || ""} onChange={(v) => setV("vehicleType", v)} />
        {err("vehicleType") && <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: "#B3261E" }}>{err("vehicleType")}</div>}
        {text("vehicleColor", "Vehicle colour")}
        {(w("vehicleType") === "car" || w("vehicleType") === "motorcycle") && (<>{text("vehiclePlateNumber", "Plate number")}{text("vehicleLicense", "Driver's licence")}</>)}
      </>)}

      {role === "pickup_agent" && (<>
        <SectionLabel>Pickup agent details</SectionLabel>
        <div style={{ padding: "0 24px 6px", fontSize: 13, fontWeight: 600, color: p.soft }}>Pickup point</div>
        {zones.length === 0 ? <div style={{ padding: "0 24px", fontSize: 14, color: p.soft }}>No pickup points yet. Add one in Pickup Stations first.</div>
          : <Pills items={zones.map((z) => ({ value: z.id, label: z.name }))} value={w("deliveryZoneId") || ""} onChange={(v) => setV("deliveryZoneId", v)} />}
        {err("deliveryZoneId") && <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: "#B3261E" }}>{err("deliveryZoneId")}</div>}
        {text("businessAddress", "Where they work")}
      </>)}

      <div style={{ padding: "20px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <PrimaryButton testId="m-user-save" disabled={saving} onClick={onSubmit}>{saving ? "Saving…" : saveLabel}</PrimaryButton>
        {anyErrors && <div style={{ textAlign: "center", fontSize: 13, color: "#B3261E" }}>Check the fields marked in red.</div>}
        <SmallButton onClick={onCancel}>Cancel</SmallButton>
      </div>
    </MobileSellerShell>
  );
}
