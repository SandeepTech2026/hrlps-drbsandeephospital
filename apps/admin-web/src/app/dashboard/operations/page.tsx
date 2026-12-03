"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Search, Plus, AlertTriangle, Pencil } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { hasPermission } from "@/lib/auth";
import { fetchStaff, StaffMember } from "@/lib/staff";
import { PatientPicker, PatientOption } from "@/components/patient-picker";
import {
  SurgeryRecord,
  SurgeryStatus,
  SurgeryPayload,
  SURGERY_STATUSES,
  SURGERY_STATUS_LABELS,
  SURGERY_STATUS_TONES,
  NEXT_SURGERY_STATUSES,
  fetchSurgeries,
  scheduleSurgeryRecord,
  updateSurgeryRecord,
  updateSurgeryStatusRecord,
} from "@/lib/operations";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default function OperationsPage() {
  const [rows, setRows] = useState<SurgeryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SurgeryStatus | "">("");
  const [surgeonId, setSurgeonId] = useState("");

  const [surgeons, setSurgeons] = useState<StaffMember[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SurgeryRecord | null>(null);

  const [perms, setPerms] = useState({ canManage: false });
  useEffect(() => {
    setPerms({ canManage: hasPermission("operation:manage") });
  }, []);

  useEffect(() => {
    fetchStaff({ role: "DOCTOR", status: "active", pageSize: 100 }).then((r) => setSurgeons(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchSurgeries({ status, surgeonId, search }));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load surgeries.");
    } finally {
      setLoading(false);
    }
  }, [status, surgeonId, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (s: SurgeryRecord, next: SurgeryStatus) => {
    try {
      await updateSurgeryStatusRecord(s.id, next);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to update surgery status.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Operations</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Operation Theatre scheduling and case tracking</p>
        </div>
        {perms.canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Schedule Surgery
          </Button>
        )}
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by surgery type or number..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select value={surgeonId} onChange={(e) => setSurgeonId(e.target.value)} className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm">
            <option value="">All surgeons</option>
            {surgeons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName ?? s.username}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as SurgeryStatus | "")} className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm">
            <option value="">All statuses</option>
            {SURGERY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {SURGERY_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-secondary" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">No surgeries match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Surgery</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Surgeon</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3">Est. Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => {
                  const t = SURGERY_STATUS_TONES[s.status];
                  const next = NEXT_SURGERY_STATUSES[s.status];
                  return (
                    <motion.tr
                      key={s.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.02 }}
                      className="border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium">{s.surgeryType}</div>
                        <div className="text-xs text-muted-foreground font-mono">{s.surgeryNumber}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {s.patient.firstName} {s.patient.lastName}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{s.surgeon?.fullName ?? s.surgeon?.username ?? "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(s.scheduledDate).toLocaleDateString("en-IN")}{" "}
                        {new Date(s.scheduledDate).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-4 py-3 font-semibold text-primary">{inr.format(s.estimatedCost)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${t.bg} ${t.text}`}>
                          {SURGERY_STATUS_LABELS[s.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {perms.canManage &&
                            next.map((ns) => {
                              const nt = SURGERY_STATUS_TONES[ns];
                              return (
                                <button
                                  key={ns}
                                  onClick={() => handleStatusChange(s, ns)}
                                  className={`px-2 py-1 rounded-md text-xs font-medium ${nt.bg} ${nt.text} hover:opacity-80 transition-opacity`}
                                >
                                  {SURGERY_STATUS_LABELS[ns]}
                                </button>
                              );
                            })}
                          {perms.canManage && (
                            <button
                              onClick={() => {
                                setEditing(s);
                                setFormOpen(true);
                              }}
                              title="Edit"
                              className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <SurgeryFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        surgeons={surgeons}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />
    </div>
  );
}

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SurgeryFormDialog({
  open,
  onClose,
  editing,
  surgeons,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: SurgeryRecord | null;
  surgeons: StaffMember[];
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [patient, setPatient] = useState<PatientOption | null>(null);
  const [surgeonId, setSurgeonId] = useState("");
  const [surgeryType, setSurgeryType] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
      setSurgeonId(editing.surgeonId);
      setSurgeryType(editing.surgeryType);
      setScheduledDate(toLocalInputValue(editing.scheduledDate));
      setEstimatedCost(String(editing.estimatedCost));
    } else {
      setPatient(null);
      setSurgeonId("");
      setSurgeryType("");
      setScheduledDate("");
      setEstimatedCost("");
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isEdit && !patient) {
      setFormError("Select a patient");
      return;
    }
    if (!surgeonId) {
      setFormError("Select a surgeon");
      return;
    }

    setSaving(true);
    try {
      const payload: SurgeryPayload = {
        surgeonId,
        surgeryType,
        scheduledDate: new Date(scheduledDate).toISOString(),
        estimatedCost: Number(estimatedCost),
      };
      if (isEdit && editing) await updateSurgeryRecord(editing.id, payload);
      else await scheduleSurgeryRecord({ ...payload, patientId: patient!.id });
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save surgery.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit surgery" : "Schedule surgery"} maxWidth="max-w-xl">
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
            <label className={labelClass}>Surgeon</label>
            <select className={inputClass} value={surgeonId} onChange={(e) => setSurgeonId(e.target.value)} required>
              <option value="">Select surgeon</option>
              {surgeons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName ?? s.username}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Surgery Type</label>
            <input className={inputClass} value={surgeryType} onChange={(e) => setSurgeryType(e.target.value)} required placeholder="Appendectomy" />
          </div>
          <div>
            <label className={labelClass}>Scheduled Date &amp; Time</label>
            <input type="datetime-local" className={inputClass} value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Estimated Cost (₹)</label>
            <input type="number" min="0" step="1" className={inputClass} value={estimatedCost} onChange={(e) => setEstimatedCost(e.target.value)} required />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Schedule surgery"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
