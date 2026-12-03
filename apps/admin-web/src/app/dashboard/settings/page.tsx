"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, IndianRupee, UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { hospitalAddressLine, formatRupees } from "@hrlps/ui";
import { getUser, hasPermission, updateStoredUser } from "@/lib/auth";
import { fetchHospital, saveHospital, saveFeeSettings, saveMyName, HospitalDetails, HospitalPayload } from "@/lib/hospital";

type FieldKey = Exclude<keyof HospitalDetails, "id" | "opFee" | "followUpDays">;

interface FieldDef {
  key: FieldKey;
  label: string;
  hint?: string;
  placeholder?: string;
  maxLength: number;
  required?: boolean;
  wide?: boolean;
}

const FIELDS: FieldDef[] = [
  { key: "name", label: "Hospital name", maxLength: 120, required: true, wide: true, placeholder: "e.g. Dr. B. Sandeep Hospital" },
  { key: "address", label: "Address (door number, street, area)", maxLength: 200, wide: true },
  { key: "city", label: "City / town", maxLength: 60 },
  { key: "state", label: "State", maxLength: 60 },
  { key: "pincode", label: "PIN code", maxLength: 6, hint: "Six digits" },
  { key: "phone", label: "Phone", maxLength: 60, hint: "Separate two numbers with a comma" },
  { key: "email", label: "Email", maxLength: 120 },
  { key: "registrationNumber", label: "Hospital registration number", maxLength: 60, hint: "Printed as \"Regn. No\"" },
  { key: "gstin", label: "GSTIN", maxLength: 15, hint: "Leave empty if the hospital has none" },
  { key: "drugLicenceNumber", label: "Drug licence number", maxLength: 120, hint: "Printed on pharmacy bills only" },
  { key: "receiptNote", label: "Note at the foot of receipts and bills", maxLength: 200, wide: true, placeholder: "e.g. Get well soon." },
];

const emptyForm = (): Record<FieldKey, string> =>
  Object.fromEntries(FIELDS.map((f) => [f.key, ""])) as Record<FieldKey, string>;

const toForm = (hospital: HospitalDetails): Record<FieldKey, string> =>
  Object.fromEntries(FIELDS.map((f) => [f.key, hospital[f.key] ?? ""])) as Record<FieldKey, string>;

const inputClass =
  "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all disabled:opacity-60";
const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

/**
 * Owner settings. The hospital details entered here are what is printed at
 * the top of every OP receipt, prescription, pharmacy bill and lab bill.
 * Every change is recorded in the audit log.
 */
export default function SettingsPage() {
  const [saved, setSaved] = useState<HospitalDetails | null>(null);
  const [form, setForm] = useState<Record<FieldKey, string>>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);

  const [feeText, setFeeText] = useState("");
  const [daysText, setDaysText] = useState("");
  const [feeSaving, setFeeSaving] = useState(false);
  const [feeConfirm, setFeeConfirm] = useState(false);
  const [feeMessage, setFeeMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [myName, setMyName] = useState("");
  const [savedMyName, setSavedMyName] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMessage, setNameMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const hospital = await fetchHospital();
      setSaved(hospital);
      setForm(toForm(hospital));
      setFeeText(String(hospital.opFee ?? ""));
      setDaysText(String(hospital.followUpDays ?? ""));
    } catch (err: any) {
      setLoadError(err?.response?.data?.error || "Unable to load the hospital details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setCanManage(hasPermission("hospital:manage"));
    const user = getUser();
    setIsOwner(user?.role === "SUPER_ADMIN");
    setMyName(user?.fullName ?? "");
    setSavedMyName(user?.fullName ?? "");
    load();
  }, [load]);

  const changed = saved ? FIELDS.some((f) => (saved[f.key] ?? "") !== form[f.key].trim()) : false;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saved || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // Send only what changed, so the audit log records exactly that.
      const payload: HospitalPayload = {};
      for (const f of FIELDS) {
        const value = form[f.key].trim();
        if ((saved[f.key] ?? "") !== value) payload[f.key] = value;
      }
      const hospital = await saveHospital(payload);
      setSaved(hospital);
      setForm(toForm(hospital));
      setNotice("Saved. New receipts, prescriptions and bills will print with these details.");
    } catch (err: any) {
      setError({
        message: err?.response?.data?.error || "The details could not be saved.",
        field: err?.response?.data?.field,
      });
    } finally {
      setSaving(false);
    }
  };

  // The fee and the follow-up period as typed, and whether they are usable.
  const fee = /^\d{1,6}(\.\d{1,2})?$/.test(feeText.trim()) ? Number(feeText.trim()) : null;
  const days = /^\d{1,3}$/.test(daysText.trim()) ? Number(daysText.trim()) : null;
  const feeValid = fee !== null && fee <= 100000 && days !== null && days <= 365;
  const feeChanged = saved ? fee !== saved.opFee || days !== saved.followUpDays : false;

  const handleSaveFee = async () => {
    if (!saved || !feeValid || feeSaving) return;
    setFeeSaving(true);
    setFeeMessage(null);
    try {
      const hospital = await saveFeeSettings({ opFee: fee!, followUpDays: days! });
      setSaved(hospital);
      setFeeText(String(hospital.opFee ?? ""));
      setDaysText(String(hospital.followUpDays ?? ""));
      setFeeMessage({ ok: true, text: "Saved. The next OP visit registered will use these values." });
    } catch (err: any) {
      setFeeMessage({ ok: false, text: err?.response?.data?.error || "The fee settings could not be saved." });
    } finally {
      setFeeSaving(false);
      setFeeConfirm(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameSaving || !myName.trim()) return;
    setNameSaving(true);
    setNameMessage(null);
    try {
      const user = await saveMyName(myName.trim());
      updateStoredUser(user);
      setMyName(user.fullName ?? "");
      setSavedMyName(user.fullName ?? "");
      setNameMessage({ ok: true, text: "Saved." });
    } catch (err: any) {
      setNameMessage({ ok: false, text: err?.response?.data?.error || "The name could not be saved." });
    } finally {
      setNameSaving(false);
    }
  };

  const preview: HospitalDetails = { ...(saved ?? { name: "" }), ...Object.fromEntries(FIELDS.map((f) => [f.key, form[f.key].trim() || null])), name: form.name.trim() };
  const previewAddress = hospitalAddressLine(preview);
  const previewContact = [preview.phone && `Phone: ${preview.phone}`, preview.email && `Email: ${preview.email}`].filter(Boolean).join("   |   ");
  const previewNumbers = [preview.registrationNumber && `Regn. No: ${preview.registrationNumber}`, preview.gstin && `GSTIN: ${preview.gstin}`]
    .filter(Boolean)
    .join("   |   ");

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Hospital details printed on every receipt, prescription and bill. Every change is recorded in the audit log.
        </p>
      </div>

      {loadError && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <div>
            <p>{loadError}</p>
            <button type="button" onClick={load} className="underline mt-1">
              Try again
            </button>
          </div>
        </div>
      )}

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-primary" />
            Hospital details
          </CardTitle>
          <CardDescription>
            Only the hospital name is required. A line that is left empty is simply not printed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-10 rounded-lg bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : saved ? (
            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {FIELDS.map((f) => (
                  <div key={f.key} className={f.wide ? "sm:col-span-2" : undefined}>
                    <label htmlFor={`hospital-${f.key}`} className={labelClass}>
                      {f.label}
                      {f.required ? " *" : ""}
                    </label>
                    <input
                      id={`hospital-${f.key}`}
                      className={`${inputClass} ${error?.field === f.key ? "border-destructive" : ""}`}
                      value={form[f.key]}
                      onChange={(e) => {
                        setForm((current) => ({ ...current, [f.key]: e.target.value }));
                        setNotice(null);
                      }}
                      maxLength={f.maxLength}
                      required={f.required}
                      disabled={!canManage || saving}
                      placeholder={f.placeholder}
                      inputMode={f.key === "pincode" ? "numeric" : undefined}
                    />
                    {f.hint && <p className="text-xs text-muted-foreground mt-1">{f.hint}</p>}
                  </div>
                ))}
              </div>

              <div>
                <p className={labelClass}>How the top of a printed document will look</p>
                <div className="rounded-lg border border-border bg-white text-black px-6 py-5 text-center">
                  <p className="text-xl font-bold">{preview.name || "Hospital name"}</p>
                  {previewAddress && <p className="text-xs text-neutral-600 mt-1">{previewAddress}</p>}
                  {previewContact && <p className="text-xs text-neutral-600">{previewContact}</p>}
                  {previewNumbers && <p className="text-xs text-neutral-600">{previewNumbers}</p>}
                  <div className="border-t border-neutral-400 mt-3" />
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {error.message}
                </div>
              )}
              {notice && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-500">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
                </div>
              )}

              {canManage ? (
                <div className="flex justify-end gap-3">
                  <Button type="button" variant="outline" disabled={!changed || saving} onClick={() => { setForm(toForm(saved)); setError(null); setNotice(null); }}>
                    Discard changes
                  </Button>
                  <Button type="submit" disabled={!changed || saving || !form.name.trim()}>
                    {saving ? "Saving..." : "Save details"}
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Only the hospital owner can change these details.</p>
              )}
            </form>
          ) : null}
        </CardContent>
      </Card>

      {saved && (
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <IndianRupee className="h-5 w-5 text-primary" />
              OP fee and free follow-up
            </CardTitle>
            <CardDescription>
              What a new OP visit costs, and for how many days after a paid visit the patient can come back without paying
              again. The system decides the fee from these values; the front desk cannot change it. A change applies to
              visits registered from now on. Visits already paid keep the free period they were given.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="op-fee" className={labelClass}>
                  OP fee (rupees)
                </label>
                <input
                  id="op-fee"
                  className={inputClass}
                  value={feeText}
                  onChange={(e) => { setFeeText(e.target.value); setFeeMessage(null); setFeeConfirm(false); }}
                  inputMode="decimal"
                  maxLength={9}
                  disabled={!canManage || feeSaving}
                />
              </div>
              <div>
                <label htmlFor="follow-up-days" className={labelClass}>
                  Free follow-up period (days)
                </label>
                <input
                  id="follow-up-days"
                  className={inputClass}
                  value={daysText}
                  onChange={(e) => { setDaysText(e.target.value); setFeeMessage(null); setFeeConfirm(false); }}
                  inputMode="numeric"
                  maxLength={3}
                  disabled={!canManage || feeSaving}
                />
                <p className="text-xs text-muted-foreground mt-1">0 means every visit is charged</p>
              </div>
            </div>

            {!feeValid && (feeText !== "" || daysText !== "") && (
              <p className="text-sm text-destructive">Enter a fee from 0 to 1,00,000 rupees and a period from 0 to 365 days.</p>
            )}
            {feeMessage && <p className={`text-sm ${feeMessage.ok ? "text-emerald-500" : "text-destructive"}`}>{feeMessage.text}</p>}

            {canManage ? (
              feeConfirm && feeValid ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm space-y-3">
                  <p>
                    New OP visits will be charged <b>{formatRupees(fee)}</b> and a paid visit will cover follow-ups for{" "}
                    <b>{days} {days === 1 ? "day" : "days"}</b>. Currently: {formatRupees(saved.opFee)} and {saved.followUpDays} days.
                  </p>
                  <div className="flex justify-end gap-3">
                    <Button type="button" variant="outline" disabled={feeSaving} onClick={() => setFeeConfirm(false)}>
                      Cancel
                    </Button>
                    <Button type="button" disabled={feeSaving} onClick={handleSaveFee}>
                      {feeSaving ? "Saving..." : "Yes, change it"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <Button type="button" disabled={!feeValid || !feeChanged || feeSaving} onClick={() => setFeeConfirm(true)}>
                    Save fee settings
                  </Button>
                </div>
              )
            ) : (
              <p className="text-sm text-muted-foreground">Only the hospital owner can change these values.</p>
            )}
          </CardContent>
        </Card>
      )}

      {isOwner && (
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserRound className="h-5 w-5 text-primary" />
              Your name
            </CardTitle>
            <CardDescription>
              Shown in the header and printed after "Collected by" when you take a payment yourself. Staff names are set on the Staff screen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label htmlFor="owner-name" className={labelClass}>
                  Full name
                </label>
                <input
                  id="owner-name"
                  className={inputClass}
                  value={myName}
                  onChange={(e) => { setMyName(e.target.value); setNameMessage(null); }}
                  maxLength={80}
                  disabled={nameSaving}
                />
              </div>
              <Button type="submit" disabled={nameSaving || !myName.trim() || myName.trim() === savedMyName}>
                {nameSaving ? "Saving..." : "Save name"}
              </Button>
            </form>
            {nameMessage && (
              <p className={`text-sm mt-3 ${nameMessage.ok ? "text-emerald-500" : "text-destructive"}`}>{nameMessage.text}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
