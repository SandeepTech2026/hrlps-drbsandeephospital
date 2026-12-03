"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PatientRecord, PatientFormPayload, updatePatientRecord } from "@/lib/patients";
import { Branch } from "@/lib/staff";

const GENDERS = ["Male", "Female", "Other"];

// Patient registration itself stays owned by the OP module (front-desk flow);
// this dialog is edit-only for the Super Admin directory/profile screens.
export function PatientFormDialog({
  open,
  onClose,
  patient,
  branches,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  patient: PatientRecord | null;
  branches: Branch[];
  onSaved: (updated: PatientRecord) => void | Promise<void>;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("Male");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [branchId, setBranchId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !patient) return;
    setFirstName(patient.firstName);
    setLastName(patient.lastName);
    setGender(patient.gender);
    setDateOfBirth(patient.dateOfBirth.slice(0, 10));
    setMobile(patient.mobile);
    setAddress(patient.address);
    setEmergencyContact(patient.emergencyContact ?? "");
    setBranchId(patient.branchId ?? "");
    setFormError(null);
  }, [open, patient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    setFormError(null);
    setSaving(true);
    try {
      const payload: PatientFormPayload = {
        firstName,
        lastName,
        gender,
        dateOfBirth,
        mobile,
        address,
        emergencyContact,
        branchId,
      };
      const updated = await updatePatientRecord(patient.id, payload);
      await onSaved(updated);
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save patient.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit patient"
      description={patient ? `Update demographic details for ${patient.patientCode}` : undefined}
      maxWidth="max-w-xl"
    >
      {patient && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>First name</label>
              <input className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass}>Last name</label>
              <input className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass}>Gender</label>
              <select className={inputClass} value={gender} onChange={(e) => setGender(e.target.value)}>
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Date of birth</label>
              <input
                type="date"
                className={inputClass}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Mobile</label>
              <input className={inputClass} value={mobile} onChange={(e) => setMobile(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass}>Emergency contact</label>
              <input className={inputClass} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <input className={inputClass} value={address} onChange={(e) => setAddress(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass}>Branch</label>
              <select className={inputClass} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Unassigned</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <span className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Saving...
                </span>
              ) : (
                "Save changes"
              )}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
