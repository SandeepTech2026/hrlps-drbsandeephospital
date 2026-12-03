"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DailyCollectionReport, fetchDailyCollection, shiftDay, todayInIndia } from "@/lib/collections";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const NOT_RECORDED = "NOT_RECORDED";

export default function DailyCollectionsPage() {
  // The date is set after mount: "today" depends on the clock, so working it
  // out during render would make the server and first client render disagree.
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [report, setReport] = useState<DailyCollectionReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const current = todayInIndia();
    setToday(current);
    setDate(current);
  }, []);

  const load = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    setError(null);
    try {
      setReport(await fetchDailyCollection(date));
    } catch (err: any) {
      setReport(null);
      setError(err?.response?.data?.error || "Unable to load the collection report.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  // Only show a "Not recorded" column when there is something in it.
  const modes = (report?.paymentModes ?? []).filter((mode) => mode.key !== NOT_RECORDED || (report?.totals.byMode[NOT_RECORDED] ?? 0) > 0);
  const notRecorded = report?.totals.byMode[NOT_RECORDED] ?? 0;
  const procedures = report?.billedWithoutPaymentRecord.procedures;
  const isToday = date === today;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Collections</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Money collected in a day, by department, payment mode and staff member</p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Button variant="outline" size="icon" aria-label="Previous day" disabled={!date} onClick={() => setDate(shiftDay(date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <input
            type="date"
            aria-label="Report date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          />
          <Button variant="outline" size="icon" aria-label="Next day" disabled={!date || isToday} onClick={() => setDate(shiftDay(date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={load} disabled={loading || !date}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {loading && !report ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-secondary" />
            ))}
          </div>
          <div className="h-48 rounded-xl bg-secondary" />
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryTile label="Total collected" value={rupees.format(report.totals.amount)} note={`${report.totals.count} bills`} emphasis />
            <SummaryTile label="Cash" value={rupees.format(report.totals.byMode.CASH ?? 0)} note="Should be in the drawers" />
            <SummaryTile
              label="UPI, cards and bank"
              value={rupees.format(report.totals.amount - (report.totals.byMode.CASH ?? 0) - notRecorded)}
              note="Check against bank statements"
            />
            <SummaryTile
              label="OP visits"
              value={String(report.opVisits.paid + report.opVisits.freeFollowUps)}
              note={`${report.opVisits.paid} paid, ${report.opVisits.freeFollowUps} free follow-up`}
            />
          </div>

          {notRecorded > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                {rupees.format(notRecorded)} was billed with no payment mode recorded. These are bills created before payment details were captured.
              </span>
            </div>
          )}

          {report.totals.count === 0 ? (
            <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
              <div className="py-16 text-center text-muted-foreground text-sm">
                <Wallet className="h-8 w-8 mx-auto mb-2 opacity-40" />
                No collections were recorded on this day.
              </div>
            </Card>
          ) : (
            <>
              <BreakdownTable
                title="By department"
                firstColumn="Department"
                modes={modes}
                rows={report.bySource.map((row) => ({ key: row.source, name: row.label, bucket: row }))}
                total={report.totals}
              />
              <BreakdownTable
                title="By staff member"
                firstColumn="Collected by"
                modes={modes}
                rows={report.byStaff.map((row) => ({
                  key: row.userId ?? "not-recorded",
                  name: row.name,
                  detail: row.role ? row.role.replace(/_/g, " ") : undefined,
                  bucket: row,
                }))}
                total={report.totals}
              />
            </>
          )}

          {procedures && procedures.count > 0 && (
            <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
              <CardContent className="p-4 text-sm">
                <p className="font-medium">Procedure charges: {rupees.format(procedures.amount)} ({procedures.count} charges)</p>
                <p className="text-muted-foreground mt-1">
                  These were raised when consultations were completed. Their payment is not recorded by the system yet, so they are not included in the totals above.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}

function SummaryTile({ label, value, note, emphasis }: { label: string; value: string; note?: string; emphasis?: boolean }) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-2xl font-bold mt-1 ${emphasis ? "text-primary" : ""}`}>{value}</p>
        {note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}
      </CardContent>
    </Card>
  );
}

interface BreakdownRow {
  key: string;
  name: string;
  detail?: string;
  bucket: { count: number; amount: number; byMode: Record<string, number> };
}

function BreakdownTable({
  title,
  firstColumn,
  modes,
  rows,
  total,
}: {
  title: string;
  firstColumn: string;
  modes: Array<{ key: string; label: string }>;
  rows: BreakdownRow[];
  total: BreakdownRow["bucket"];
}) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border font-semibold">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
              <th className="px-4 py-3">{firstColumn}</th>
              <th className="px-4 py-3 text-right">Bills</th>
              {modes.map((mode) => (
                <th key={mode.key} className="px-4 py-3 text-right whitespace-nowrap">
                  {mode.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-border/60">
                <td className="px-4 py-3">
                  <div className="font-medium">{row.name}</div>
                  {row.detail && <div className="text-xs text-muted-foreground">{row.detail}</div>}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{row.bucket.count}</td>
                {modes.map((mode) => (
                  <td key={mode.key} className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                    {rupees.format(row.bucket.byMode[mode.key] ?? 0)}
                  </td>
                ))}
                <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{rupees.format(row.bucket.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-accent/40 font-semibold">
              <td className="px-4 py-3">Total</td>
              <td className="px-4 py-3 text-right tabular-nums">{total.count}</td>
              {modes.map((mode) => (
                <td key={mode.key} className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                  {rupees.format(total.byMode[mode.key] ?? 0)}
                </td>
              ))}
              <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{rupees.format(total.amount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}
