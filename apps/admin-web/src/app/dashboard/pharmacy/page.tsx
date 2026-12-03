"use client";

import { formatDateTime, personName, doctorName } from "@hrlps/ui";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Pill } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

interface ClosedPrescription {
  id: string;
  closedAt: string;
  closedReason: string | null;
  closedBy?: { fullName: string | null; username: string } | null;
  patient?: { firstName: string; lastName: string; patientCode: string };
  consultation?: { doctor?: { fullName: string | null; username: string } | null } | null;
  items: Array<{ medicineName: string; quantity: number | null }>;
}

interface PendingPrescription {
  id: string;
  createdAt: string;
  patient?: { firstName: string; lastName: string; patientCode: string };
  items: Array<{ id: string; medicineName: string; quantity: number | null }>;
}

/**
 * Owner view of prescriptions the pharmacy has not billed yet. Read-only: billing is done by the pharmacist on the pharmacy screen.
 */
export default function PharmacyStatusPage() {
  const [rows, setRows] = useState<PendingPrescription[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [closed, setClosed] = useState<ClosedPrescription[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, closedRes] = await Promise.all([
        api.get<PendingPrescription[]>("/pharmacy/prescriptions/pending"),
        api.get<ClosedPrescription[]>("/pharmacy/prescriptions/closed", { params: { days: 30 } }),
      ]);
      setRows(res.data);
      setClosed(closedRes.data);
    } catch (err: any) {
      setRows(null);
      setError(err?.response?.data?.error || "Unable to load this list.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pharmacy Status</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Prescriptions written by the doctor that the pharmacy has not billed yet</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading} className="self-start">
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <span>{error}</span>
        </div>
      )}

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border font-semibold flex items-center gap-2">
          <Pill className="h-4 w-4 text-primary" />
          Unbilled prescriptions{rows ? ` (${rows.length})` : ""}
        </div>
        {loading && !rows ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>
        ) : rows && rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Every prescription has been billed.</div>
        ) : rows ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Medicines</th>
                  <th className="px-4 py-3 whitespace-nowrap">Prescribed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-border/60">
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        {row.patient?.firstName} {row.patient?.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground">{row.patient?.patientCode}</div>
                    </td>
                    <td className="px-4 py-3">{row.items.map((item) => item.medicineName).join(", ") || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <div className="font-semibold">Closed without a bill, last 30 days ({closed.length})</div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Prescriptions the pharmacy closed without selling anything, with the reason given. Listed for your review: a
            closure is not by itself a sign that anything is wrong.
          </p>
        </div>
        {closed.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">None in the last 30 days.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Medicines prescribed</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Closed by</th>
                  <th className="px-4 py-3 whitespace-nowrap">When</th>
                </tr>
              </thead>
              <tbody>
                {closed.map((row) => (
                  <tr key={row.id} className="border-b border-border/60 align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        {row.patient?.firstName} {row.patient?.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {row.patient?.patientCode}
                        {row.consultation?.doctor ? ` · ${doctorName(row.consultation.doctor)}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">{row.items.map((item) => item.medicineName).join(", ") || "—"}</td>
                    <td className="px-4 py-3">{row.closedReason || "—"}</td>
                    <td className="px-4 py-3">{personName(row.closedBy) || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(row.closedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
