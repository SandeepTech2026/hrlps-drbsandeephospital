"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, Printer, RefreshCw, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CollectionsRangeReport,
  fetchCollectionsRange,
  formatDay,
  shiftDay,
  startOfMonth,
  todayInIndia,
} from "@/lib/collections";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const NOT_RECORDED = "NOT_RECORDED";

type Bucket = { count: number; amount: number; byMode: Record<string, number> };

/**
 * Owner report: money actually collected over a period. Every figure comes
 * from the bills in the database (the same rules as Daily Collections).
 */
export default function ReportsPage() {
  // Dates are set after mount: "today" depends on the clock, so working it out
  // during render would make the server and first client render disagree.
  const [today, setToday] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<CollectionsRangeReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const current = todayInIndia();
    setToday(current);
    setFrom(startOfMonth(current));
    setTo(current);
  }, []);

  const load = useCallback(async () => {
    if (!from || !to) return;
    if (to < from) {
      setReport(null);
      setError('The "to" date cannot be before the "from" date.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setReport(await fetchCollectionsRange(from, to));
    } catch (err: any) {
      setReport(null);
      setError(err?.response?.data?.error || "Unable to load the report.");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const setRange = (start: string, end: string) => {
    setFrom(start);
    setTo(end);
  };
  const lastMonthEnd = today ? shiftDay(startOfMonth(today), -1) : "";
  const presets = today
    ? [
        { label: "Today", from: today, to: today },
        { label: "Last 7 days", from: shiftDay(today, -6), to: today },
        { label: "This month", from: startOfMonth(today), to: today },
        { label: "Last month", from: startOfMonth(lastMonthEnd), to: lastMonthEnd },
      ]
    : [];

  // Only show a "Not recorded" column when there is something in it.
  const notRecorded = report?.totals.byMode[NOT_RECORDED] ?? 0;
  const modes = (report?.paymentModes ?? []).filter((mode) => mode.key !== NOT_RECORDED || notRecorded > 0);

  const downloadCsv = () => {
    if (!report) return;
    const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const lines: Array<Array<string | number>> = [
      ["Collections report", `${formatDay(report.fromDay)} to ${formatDay(report.toDay)}`],
      [],
      ["Date", "OP consultation", "Pharmacy", "Laboratory", "Total", "Bills", "Paid OP visits", "Free follow-ups"],
      ...report.byDay.map((row) => [formatDay(row.day), row.op, row.pharmacy, row.lab, row.amount, row.count, row.paidVisits, row.freeFollowUps]),
      ["Total", ...report.bySource.map((s) => s.amount), report.totals.amount, report.totals.count, report.opVisits.paid, report.opVisits.freeFollowUps],
      [],
      ["Payment mode", "Amount"],
      ...modes.map((mode) => [mode.label, report.totals.byMode[mode.key] ?? 0]),
      [],
      ["Collected by", "Role", "Bills", "Amount"],
      ...report.byStaff.map((row) => [row.name, row.role ? row.role.replace(/_/g, " ") : "", row.count, row.amount]),
    ];
    // The leading BOM makes Excel read the rupee amounts and names correctly.
    const blob = new Blob(["﻿" + lines.map((line) => line.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `collections-${report.fromDay}-to-${report.toDay}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Money collected over a period, by department, payment mode, staff member and day</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">
            From
            <input
              type="date"
              value={from}
              max={to || today || undefined}
              onChange={(e) => e.target.value && setFrom(e.target.value)}
              className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <label className="text-xs text-muted-foreground">
            To
            <input
              type="date"
              value={to}
              min={from || undefined}
              max={today || undefined}
              onChange={(e) => e.target.value && setTo(e.target.value)}
              className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="outline" onClick={downloadCsv} disabled={!report || report.totals.count === 0}>
            <Download className="h-4 w-4 mr-2" />
            Download for Excel
          </Button>
          <Button variant="outline" onClick={() => window.print()} disabled={!report}>
            <Printer className="h-4 w-4 mr-2" />
            Print
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 print:hidden">
        {presets.map((preset) => {
          const active = preset.from === from && preset.to === to;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => setRange(preset.from, preset.to)}
              className={`h-8 rounded-full border px-3 text-xs font-medium transition-colors ${active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <span>{error}</span>
        </div>
      )}

      {loading && !report && <div className="py-16 text-center text-sm text-muted-foreground">Loading the report...</div>}

      {report && (
        <>
          <p className="text-sm text-muted-foreground">
            {formatDay(report.fromDay)} to {formatDay(report.toDay)} ({report.dayCount} {report.dayCount === 1 ? "day" : "days"})
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryTile label="Total collected" value={rupees.format(report.totals.amount)} note={`${report.totals.count} bills`} emphasis />
            <SummaryTile label="Cash" value={rupees.format(report.totals.byMode.CASH ?? 0)} />
            <SummaryTile label="UPI, cards and bank" value={rupees.format(report.totals.amount - (report.totals.byMode.CASH ?? 0) - notRecorded)} />
            <SummaryTile
              label="OP visits"
              value={String(report.opVisits.paid + report.opVisits.freeFollowUps)}
              note={`${report.opVisits.paid} paid, ${report.opVisits.freeFollowUps} free follow-up`}
            />
          </div>

          {notRecorded > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{rupees.format(notRecorded)} was billed with no payment mode recorded. These are bills created before payment details were captured.</span>
            </div>
          )}

          {report.totals.count === 0 ? (
            <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
              <div className="py-16 text-center text-muted-foreground text-sm">
                <Wallet className="h-8 w-8 mx-auto mb-2 opacity-40" />
                No collections were recorded in this period.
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
                  key: row.userId ?? "none",
                  name: row.name,
                  detail: row.role ? row.role.replace(/_/g, " ") : undefined,
                  bucket: row,
                }))}
                total={report.totals}
              />

              <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-border font-semibold">Day by day</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">OP consultation</th>
                        <th className="px-4 py-3 text-right">Pharmacy</th>
                        <th className="px-4 py-3 text-right">Laboratory</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Paid OP visits</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Free follow-ups</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byDay.map((row) => (
                        <tr key={row.day} className="border-b border-border/60">
                          <td className="px-4 py-3 font-medium whitespace-nowrap">{formatDay(row.day)}</td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{rupees.format(row.op)}</td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{rupees.format(row.pharmacy)}</td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{rupees.format(row.lab)}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{rupees.format(row.amount)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.paidVisits}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.freeFollowUps}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-accent/40 font-semibold">
                        <td className="px-4 py-3">Total</td>
                        {report.bySource.map((row) => (
                          <td key={row.source} className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                            {rupees.format(row.amount)}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{rupees.format(report.totals.amount)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{report.opVisits.paid}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{report.opVisits.freeFollowUps}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            </>
          )}
        </>
      )}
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
  bucket: Bucket;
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
  total: Bucket;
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
