"use client";

import { doctorName } from "@hrlps/ui";
import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PatientPicker, PatientOption } from "@/components/patient-picker";
import { fetchStaff, fetchDepartments, StaffMember, Department } from "@/lib/staff";
import {
  AppointmentRecord,
  AppointmentPayload,
  createAppointmentRecord,
  updateAppointmentRecord,
} from "@/lib/appointments";

// Local-datetime-input helpers (datetime-local has no timezone, so we work
// in the browser's local time consistently for both directions).
function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AppointmentFormDialog({
  open,
  onClose,
  editing,
  defaultDate,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: AppointmentRecord | null;
  defaultDate?: Date | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;

  const [patient, setPatient] = useState<PatientOption | null>(null);
  const [doctorId, setDoctorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("15");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [doctors, setDoctors] = useState<StaffMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  useEffect(() => {
    fetchStaff({ role: "DOCTOR", status: "active", pageSize: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
    fetchDepartments().then(setDepartments).catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setPatient({
        id: editing.patient.id,
        firstName: editing.patient.firstName,
        lastName: editing.patient.lastName,
        patientCode: editing.patient.patientCode,
        mobile: editing.patient.mobile,
      });
      setDoctorId(editing.doctorId);
      setDepartmentId(editing.departmentId ?? "");
      setScheduledAt(toLocalInputValue(editing.scheduledAt));
      setDurationMinutes(String(editing.durationMinutes));
      setReason(editing.reason ?? "");
      setNotes(editing.notes ?? "");
    } else {
      setPatient(null);
      setDoctorId("");
      setDepartmentId("");
      setScheduledAt(defaultDate ? toLocalInputValue(defaultDate.toISOString()) : "");
      setDurationMinutes("15");
      setReason("");
      setNotes("");
    }
    setFormError(null);
  }, [open, editing, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isEdit && !patient) {
      setFormError("Select a patient");
      return;
    }
    if (!doctorId) {
      setFormError("Select a doctor");
      return;
    }
    if (!scheduledAt) {
      setFormError("Select a date and time");
      return;
    }

    setSaving(true);
    try {
      const payload: AppointmentPayload = {
        doctorId,
        departmentId,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: Number(durationMinutes) || 15,
        reason,
        notes,
      };
      if (isEdit && editing) {
        await updateAppointmentRecord(editing.id, payload);
      } else {
        await createAppointmentRecord({ ...payload, patientId: patient!.id });
      }
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save appointment.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit appointment" : "Schedule appointment"} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}

        <div>
          <label className={labelClass}>Patient</label>
          {isEdit ? (
            <div className="h-10 px-3 flex items-center rounded-lg bg-muted text-sm text-muted-foreground">
              {patient?.firstName} {patient?.lastName} ({patient?.patientCode})
            </div>
          ) : (
            <PatientPicker value={patient} onChange={setPatient} />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Doctor</label>
            <select className={inputClass} value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">Select doctor</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {doctorName(d)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Department</label>
            <select className={inputClass} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Date &amp; time</label>
            <input
              type="datetime-local"
              className={inputClass}
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Duration (minutes)</label>
            <input
              type="number"
              min="5"
              step="5"
              className={inputClass}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Reason</label>
            <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Follow-up consultation" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Notes</label>
            <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Schedule appointment"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
