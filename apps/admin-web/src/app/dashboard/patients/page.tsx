"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  Search,
  Pencil,
  UserX,
  UserCheck,
  AlertTriangle,
  Download,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PatientFormDialog } from "@/components/patient-form-dialog";
import { hasPermission } from "@/lib/auth";
import { fetchBranches, Branch } from "@/lib/staff";
import {
  PatientRecord,
  fetchPatients,
  deactivatePatientRecord,
  reactivatePatientRecord,
  downloadPatientsCsv,
} from "@/lib/patients";

const PAGE_SIZE = 10;

export default function PatientsPage() {
  const [rows, setRows] = useState<PatientRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [gender, setGender] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [editing, setEditing] = useState<PatientRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<PatientRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Permission checks read localStorage, which doesn't exist during SSR.
  // Default to false (matching the server render) and resolve after mount.
  const [perms, setPerms] = useState({ canUpdate: false, canDelete: false });
  useEffect(() => {
    setPerms({
      canUpdate: hasPermission("patient:update"),
      canDelete: hasPermission("patient:delete"),
    });
  }, []);
  const { canUpdate, canDelete } = perms;

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetchBranches().then(setBranches).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPatients({ search, gender, status, page, pageSize: PAGE_SIZE });
      setRows(res.data);
      setTotal(res.total);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load patients.");
    } finally {
      setLoading(false);
    }
  }, [search, gender, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivatePatientRecord(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate patient.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (p: PatientRecord) => {
    try {
      await reactivatePatientRecord(p.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate patient.");
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadPatientsCsv({ search, gender, status });
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to export patients.");
    } finally {
      setExporting(false);
    }
  };

  const age = (dob: string) => {
    const d = new Date(dob);
    const diff = Date.now() - d.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Patient Directory</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Search, review and manage patient records</p>
        </div>
        <Button onClick={handleExport} disabled={exporting} variant="outline" className="self-start">
          <Download className="h-4 w-4 mr-2" /> {exporting ? "Exporting..." : "Export CSV"}
        </Button>
      </div>

      {/* Filters */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name, code or mobile..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select
            value={gender}
            onChange={(e) => {
              setGender(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="">All genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status);
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All statuses</option>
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
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">No patients match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Gender / Age</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <motion.tr
                    key={p.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.02 }}
                    className="border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                          {p.firstName.slice(0, 1)}
                          {p.lastName.slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {p.firstName} {p.lastName}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">{p.patientCode}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {p.gender} · {age(p.dateOfBirth)}y
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.mobile}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.branch?.name ?? "—"}</td>
                    <td className="px-4 py-3">
                      {p.isDeleted ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-500">
                          Inactive
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/patient/${p.id}`}
                          title="View profile"
                          className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        {canUpdate && (
                          <button
                            onClick={() => setEditing(p)}
                            title="Edit"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {canDelete && !p.isDeleted && (
                          <button
                            onClick={() => setConfirmTarget(p)}
                            title="Deactivate"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                        {canUpdate && p.isDeleted && (
                          <button
                            onClick={() => handleReactivate(p)}
                            title="Reactivate"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors"
                          >
                            <UserCheck className="h-4 w-4" />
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

      <PatientFormDialog
        open={!!editing}
        onClose={() => setEditing(null)}
        patient={editing}
        branches={branches}
        onSaved={async () => {
          setEditing(null);
          await load();
        }}
      />

      <Dialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        title="Deactivate patient?"
        description="The record is archived, not deleted — it stays visible under the Inactive filter and can be reactivated any time."
        maxWidth="max-w-sm"
      >
        {confirmTarget && (
          <div className="space-y-4">
            <p className="text-sm">
              Deactivate{" "}
              <span className="font-medium">
                {confirmTarget.firstName} {confirmTarget.lastName}
              </span>{" "}
              ({confirmTarget.patientCode})?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmTarget(null)} disabled={confirmBusy}>
                Cancel
              </Button>
              <Button onClick={handleDeactivateConfirmed} disabled={confirmBusy} variant="destructive">
                {confirmBusy ? "Deactivating..." : "Deactivate"}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="p-4 space-y-3 animate-pulse">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-12 rounded-lg bg-secondary" />
      ))}
    </div>
  );
}
