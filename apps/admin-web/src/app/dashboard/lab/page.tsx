"use client";

import { formatDateTime } from "@hrlps/ui";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, FlaskConical } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

interface PendingLabOrder {
  id: string;
  createdAt: string;
  status: string;
  patient?: { firstName: string; lastName: string; patientCode: string };
  service?: { name: string } | null;
}

/**
 * Owner view of lab tests that are ordered but not finished. Read-only: billing and results are done by the lab technician on the laboratory screen.
 */
export default function LabStatusPage() {
  const [rows, setRows] = useState<PendingLabOrder[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<PendingLabOrder[]>("/lab/orders/pending");
      setRows(res.data);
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
          <h1 className="text-2xl font-bold tracking-tight">Lab Status</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Lab tests ordered by the doctor that are not finished yet</p>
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
          <FlaskConical className="h-4 w-4 text-primary" />
          Open lab orders{rows ? ` (${rows.length})` : ""}
        </div>
        {loading && !rows ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>
        ) : rows && rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">There are no open lab orders.</div>
        ) : rows ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ordered</th>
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
                    <td className="px-4 py-3">
                      <div>{row.service?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{row.status === "PAID" ? "Paid, test in progress" : "Waiting for payment"}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
