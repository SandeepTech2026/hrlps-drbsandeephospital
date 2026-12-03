"use client";

import { formatDate, doctorName } from "@hrlps/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  List as ListIcon,
  CalendarDays,
  Pencil,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/auth";
import { fetchStaff, fetchDepartments, StaffMember, Department } from "@/lib/staff";
import { AppointmentFormDialog } from "@/components/appointment-form-dialog";
import {
  AppointmentRecord,
  AppointmentStatus,
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
  NEXT_STATUSES,
  fetchAppointments,
  updateAppointmentStatusRecord,
} from "@/lib/appointments";

const PAGE_SIZE = 15;

function startOfWeek(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = (day === 0 ? -6 : 1) - day; // shift to Monday
  date.setDate(date.getDate() + diff);
  return date;
}
function addDays(d: Date, n: number): Date {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}
function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
const dayLabel = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export default function AppointmentsPage() {
  const [view, setView] = useState<"list" | "week">("list");

  const [doctorId, setDoctorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState<AppointmentStatus | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  const [rows, setRows] = useState<AppointmentRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [doctors, setDoctors] = useState<StaffMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AppointmentRecord | null>(null);
  const [defaultDate, setDefaultDate] = useState<Date | null>(null);

  const [perms, setPerms] = useState({ canCreate: false, canUpdate: false });
  useEffect(() => {
    setPerms({ canCreate: hasPermission("appointment:create"), canUpdate: hasPermission("appointment:update") });
  }, []);

  useEffect(() => {
    fetchStaff({ role: "DOCTOR", status: "active", pageSize: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
    fetchDepartments().then(setDepartments).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const dateRange = useMemo(() => {
    if (view === "week") {
      return { from: weekStart.toISOString(), to: addDays(weekStart, 7).toISOString() };
    }
    return {};
  }, [view, weekStart]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAppointments({
        doctorId,
        departmentId,
        status,
        search,
        page: view === "list" ? page : 1,
        pageSize: view === "list" ? PAGE_SIZE : 500,
        ...dateRange,
      });
      setRows(res.data);
      setTotal(res.total);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load appointments.");
    } finally {
      setLoading(false);
    }
  }, [doctorId, departmentId, status, search, page, view, dateRange]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleStatusChange = async (a: AppointmentRecord, next: AppointmentStatus) => {
    try {
      await updateAppointmentStatusRecord(a.id, next);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to update appointment status.");
    }
  };

  const openCreate = (date?: Date) => {
    setEditing(null);
    setDefaultDate(date ?? null);
    setFormOpen(true);
  };
  const openEdit = (a: AppointmentRecord) => {
    setEditing(a);
    setDefaultDate(null);
    setFormOpen(true);
  };

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Appointments</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Schedule and track patient appointments</p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <div className="flex items-center rounded-lg border border-border p-1">
            <button
              onClick={() => setView("list")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
              }`}
            >
              <ListIcon className="h-4 w-4" /> List
            </button>
            <button
              onClick={() => setView("week")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === "week" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
              }`}
            >
              <CalendarDays className="h-4 w-4" /> Week
            </button>
          </div>
          {perms.canCreate && (
            <Button onClick={() => openCreate()}>
              <Plus className="h-4 w-4 mr-2" /> Schedule
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by patient name or code..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select
            value={doctorId}
            onChange={(e) => {
              setDoctorId(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="">All doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {doctorName(d)}
              </option>
            ))}
          </select>
          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as AppointmentStatus | "");
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="">All statuses</option>
            {APPOINTMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPOINTMENT_STATUS_LABELS[s]}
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

      {view === "list" ? (
        <ListView
          rows={rows}
          loading={loading}
          canUpdate={perms.canUpdate}
          onEdit={openEdit}
          onStatusChange={handleStatusChange}
          page={page}
          totalPages={totalPages}
          total={total}
          setPage={setPage}
        />
      ) : (
        <WeekView
          weekDays={weekDays}
          rows={rows}
          loading={loading}
          canCreate={perms.canCreate}
          canUpdate={perms.canUpdate}
          onEdit={openEdit}
          onCreateAt={openCreate}
          onStatusChange={handleStatusChange}
          onPrevWeek={() => setWeekStart((w) => addDays(w, -7))}
          onNextWeek={() => setWeekStart((w) => addDays(w, 7))}
          onThisWeek={() => setWeekStart(startOfWeek(new Date()))}
        />
      )}

      <AppointmentFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        defaultDate={defaultDate}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function StatusBadge({ status }: { status: AppointmentStatus }) {
  const t = APPOINTMENT_STATUS_TONES[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${t.bg} ${t.text}`}>
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}

function StatusActions({
  appointment,
  onStatusChange,
}: {
  appointment: AppointmentRecord;
  onStatusChange: (a: AppointmentRecord, next: AppointmentStatus) => void;
}) {
  const next = NEXT_STATUSES[appointment.status];
  if (next.length === 0) return null;
  return (
    <div className="flex items-center gap-1">
      {next.map((s) => {
        const t = APPOINTMENT_STATUS_TONES[s];
        return (
          <button
            key={s}
            onClick={() => onStatusChange(appointment, s)}
            className={`px-2 py-1 rounded-md text-xs font-medium ${t.bg} ${t.text} hover:opacity-80 transition-opacity`}
          >
            {APPOINTMENT_STATUS_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}

function ListView({
  rows,
  loading,
  canUpdate,
  onEdit,
  onStatusChange,
  page,
  totalPages,
  total,
  setPage,
}: {
  rows: AppointmentRecord[];
  loading: boolean;
  canUpdate: boolean;
  onEdit: (a: AppointmentRecord) => void;
  onStatusChange: (a: AppointmentRecord, next: AppointmentStatus) => void;
  page: number;
  totalPages: number;
  total: number;
  setPage: (updater: (p: number) => number) => void;
}) {
  return (
    <>
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-secondary" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">No appointments match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a, i) => (
                  <motion.tr
                    key={a.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.02 }}
                    className="border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        {a.patient.firstName} {a.patient.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{a.patient.patientCode}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{doctorName(a.doctor)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{a.department?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDate(a.scheduledAt)} · {timeLabel(a.scheduledAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {canUpdate && <StatusActions appointment={a} onStatusChange={onStatusChange} />}
                        {canUpdate && (
                          <button
                            onClick={() => onEdit(a)}
                            title="Edit"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {!loading && total > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-md border border-border disabled:opacity-40 hover:bg-accent transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-md border border-border disabled:opacity-40 hover:bg-accent transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function WeekView({
  weekDays,
  rows,
  loading,
  canCreate,
  canUpdate,
  onEdit,
  onCreateAt,
  onStatusChange,
  onPrevWeek,
  onNextWeek,
  onThisWeek,
}: {
  weekDays: Date[];
  rows: AppointmentRecord[];
  loading: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  onEdit: (a: AppointmentRecord) => void;
  onCreateAt: (date: Date) => void;
  onStatusChange: (a: AppointmentRecord, next: AppointmentStatus) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onThisWeek: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium">
            {weekDays[0].toLocaleDateString("en-IN", { day: "numeric", month: "short" })} –{" "}
            {weekDays[6].toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onPrevWeek} className="p-1.5 rounded-md border border-border hover:bg-accent transition-colors">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={onThisWeek} className="px-3 py-1.5 rounded-md border border-border text-xs font-medium hover:bg-accent transition-colors">
              This week
            </button>
            <button onClick={onNextWeek} className="p-1.5 rounded-md border border-border hover:bg-accent transition-colors">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3 animate-pulse">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-64 rounded-lg bg-secondary" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const dayAppts = rows
                .filter((a) => sameDay(new Date(a.scheduledAt), day))
                .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
              const isToday = sameDay(day, new Date());
              return (
                <div
                  key={day.toISOString()}
                  className={`rounded-lg border p-2 min-h-[220px] flex flex-col ${isToday ? "border-primary/50 bg-primary/5" : "border-border"}`}
                >
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className={`text-xs font-semibold ${isToday ? "text-primary" : "text-muted-foreground"}`}>{dayLabel(day)}</span>
                    {canCreate && (
                      <button
                        onClick={() => onCreateAt(day)}
                        title="Schedule for this day"
                        className="text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 flex-1">
                    {dayAppts.length === 0 ? (
                      <p className="text-xs text-muted-foreground/60 px-1">No appointments</p>
                    ) : (
                      dayAppts.map((a) => {
                        const t = APPOINTMENT_STATUS_TONES[a.status];
                        const isExpanded = expanded === a.id;
                        return (
                          <div key={a.id} className={`rounded-md ${t.bg} p-1.5 cursor-pointer`} onClick={() => setExpanded(isExpanded ? null : a.id)}>
                            <div className="flex items-center gap-1.5">
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${t.dot}`} />
                              <span className="text-xs font-medium truncate">{timeLabel(a.scheduledAt)}</span>
                            </div>
                            <p className="text-xs truncate mt-0.5">
                              {a.patient.firstName} {a.patient.lastName}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">{doctorName(a.doctor)}</p>
                            {isExpanded && (
                              <div className="mt-1.5 pt-1.5 border-t border-border/50 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                                {canUpdate && <StatusActions appointment={a} onStatusChange={onStatusChange} />}
                                {canUpdate && (
                                  <button onClick={() => onEdit(a)} className="text-xs text-primary hover:underline">
                                    Edit
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
