"use client";

import { formatDateTime } from "@hrlps/ui";
import { Fragment, useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Search, AlertTriangle, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Download, ScrollText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AuditLogRecord, AuditFacets, fetchAuditLogs, fetchAuditFacets, downloadAuditLogsCsv } from "@/lib/audit";

const PAGE_SIZE = 20;

export default function AuditLogPage() {
  const [rows, setRows] = useState<AuditLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [facets, setFacets] = useState<AuditFacets>({ modules: [], actions: [] });
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    fetchAuditFacets().then(setFacets).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditLogs({ module, action, search, from, to, page, pageSize: PAGE_SIZE });
      setRows(res.data);
      setTotal(res.total);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [module, action, search, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadAuditLogsCsv({ module, action, search, from, to });
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to export audit logs.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Audit Logs</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Every mutation recorded across the system — read-only</p>
        </div>
        <Button onClick={handleExport} disabled={exporting} variant="outline" className="self-start">
          <Download className="h-4 w-4 mr-2" /> {exporting ? "Exporting..." : "Export CSV"}
        </Button>
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by actor, action, module or IP..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
              />
            </div>
            <select
              value={module}
              onChange={(e) => {
                setModule(e.target.value);
                setPage(1);
              }}
              className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
            >
              <option value="">All modules</option>
              {facets.modules.map((m) => (
                <option key={m} value={m}>
                  {m.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <select
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
            >
              <option value="">All actions</option>
              {facets.actions.map((a) => (
                <option key={a} value={a}>
                  {a.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 flex items-center gap-2">
              <label className="text-xs text-muted-foreground shrink-0">From</label>
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm flex-1"
              />
            </div>
            <div className="flex-1 flex items-center gap-2">
              <label className="text-xs text-muted-foreground shrink-0">To</label>
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm flex-1"
              />
            </div>
          </div>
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
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-secondary" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            <ScrollText className="h-8 w-8 mx-auto mb-2 opacity-40" />
            No audit entries match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((log, i) => {
                  const isExpanded = expanded === log.id;
                  const hasDetail = !!(log.oldValue || log.newValue);
                  return (
                    <Fragment key={log.id}>
                      <motion.tr
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.015 }}
                        className={`border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors ${hasDetail ? "cursor-pointer" : ""}`}
                        onClick={() => hasDetail && setExpanded(isExpanded ? null : log.id)}
                      >
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(log.timestamp)}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{log.user?.username ?? "System"}</div>
                          {log.user?.role && <div className="text-xs text-muted-foreground">{log.user.role.replace(/_/g, " ")}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-accent">
                            {log.action.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{log.module.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{log.ipAddress ?? "—"}</td>
                        <td className="px-4 py-3">
                          {hasDetail && (isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />)}
                        </td>
                      </motion.tr>
                      {isExpanded && (
                        <tr className="bg-accent/20">
                          <td colSpan={6} className="px-4 py-4">
                            <AuditDiff oldValue={log.oldValue} newValue={log.newValue} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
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
    </div>
  );
}

function safeParse(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

function AuditDiff({ oldValue, newValue }: { oldValue: string | null; newValue: string | null }) {
  const oldObj = safeParse(oldValue);
  const newObj = safeParse(newValue);

  if (!oldObj && !newObj) {
    return <p className="text-sm text-muted-foreground">No additional details recorded for this action.</p>;
  }

  const keys = [...new Set([...Object.keys(oldObj ?? {}), ...Object.keys(newObj ?? {})])];

  return (
    <div className="rounded-lg border border-border overflow-hidden max-w-2xl">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-accent/40 text-left text-muted-foreground">
            <th className="px-3 py-2 font-medium">Field</th>
            <th className="px-3 py-2 font-medium">Before</th>
            <th className="px-3 py-2 font-medium">After</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => {
            const before = oldObj?.[key];
            const after = newObj?.[key];
            const changed = JSON.stringify(before) !== JSON.stringify(after);
            return (
              <tr key={key} className="border-t border-border/60">
                <td className="px-3 py-1.5 font-mono text-muted-foreground">{key}</td>
                <td className={`px-3 py-1.5 font-mono ${changed && before !== undefined ? "text-rose-500" : "text-muted-foreground"}`}>
                  {before === undefined ? "—" : String(before)}
                </td>
                <td className={`px-3 py-1.5 font-mono ${changed && after !== undefined ? "text-emerald-500 font-semibold" : "text-muted-foreground"}`}>
                  {after === undefined ? "—" : String(after)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
