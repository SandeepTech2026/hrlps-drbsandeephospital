"use client";

import { formatDate } from "@hrlps/ui";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  IndianRupee,
  Users,
  Stethoscope,
  Pill,
  FlaskConical,
  Clock,
  FileWarning,
  PackageX,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Activity,
  RefreshCw,
  UserPlus,
  ClipboardList,
  Boxes,
  ShieldCheck,
  ArrowUpRight,
  Building2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import {
  DashboardSummary,
  formatINR,
  formatNumber,
  pctChange,
  timeAgo,
} from "@/lib/dashboard";

export default function DashboardOverview() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const res = await api.get<DashboardSummary>("/dashboard/summary");
      setData(res.data);
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          "Unable to load the dashboard. Check that the API is running."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <DashboardSkeleton />;

  if (error && !data) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="h-7 w-7 text-destructive" />
        </div>
        <h3 className="text-lg font-semibold">Something went wrong</h3>
        <p className="text-muted-foreground text-sm mt-1 max-w-sm">{error}</p>
        <button
          onClick={() => load(true)}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const todayTotal = data.revenue.today.total;
  const yesterdayTotal = data.revenue.yesterday.total;
  const revDelta = pctChange(todayTotal, yesterdayTotal);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hospital Overview</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {formatNumber(data.overview.totalPatients)} patients ·{" "}
            {formatNumber(data.overview.totalDoctors)} doctors ·{" "}
            {formatNumber(data.overview.totalMedicines)} medicines in catalog
          </p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-medium hover:bg-accent transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Revenue row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          index={0}
          title="Today's Revenue"
          value={formatINR(todayTotal)}
          icon={IndianRupee}
          tone="emerald"
          delta={revDelta}
          deltaLabel="vs yesterday"
        />
        <StatCard
          index={1}
          title="Yesterday's Revenue"
          value={formatINR(yesterdayTotal)}
          icon={IndianRupee}
          tone="slate"
        />
        <StatCard
          index={2}
          title="Monthly Revenue"
          value={formatINR(data.revenue.month.total)}
          icon={TrendingUp}
          tone="blue"
        />
        <StatCard
          index={3}
          title="Yearly Revenue"
          value={formatINR(data.revenue.year.total)}
          icon={TrendingUp}
          tone="violet"
        />
      </div>

      {/* Operational row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard index={0} compact title="Today's Patients" value={formatNumber(data.patients.today)} icon={Users} tone="primary" />
        <StatCard index={1} compact title="New OP" value={formatNumber(data.patients.newOp)} icon={UserPlus} tone="sky" />
        <StatCard index={2} compact title="Free Follow-ups" value={formatNumber(data.patients.followUp)} icon={Users} tone="indigo" />
        <StatCard index={3} compact title="Pharmacy (today)" value={formatINR(data.pharmacyRevenueToday)} icon={Pill} tone="violet" />
        <StatCard index={4} compact title="Lab (today)" value={formatINR(data.labRevenueToday)} icon={FlaskConical} tone="orange" />
        <StatCard index={5} compact title="Consultations" value={formatINR(data.revenue.today.op)} icon={Stethoscope} tone="blue" />
      </div>

      {/* Attention row: pending + alerts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <AttentionCard title="Pending Bills" value={data.pending.bills} icon={Clock} tone="rose" href="/dashboard/pharmacy" />
        <AttentionCard title="Pending Reports" value={data.pending.reports} icon={FileWarning} tone="amber" href="/dashboard/lab" />
        <AttentionCard title="Low Stock Alerts" value={data.alerts.lowStockCount} icon={PackageX} tone="orange" href="/dashboard/catalogs" />
        <AttentionCard title="Expired Medicines" value={data.alerts.expiredCount} icon={AlertTriangle} tone="rose" href="/dashboard/catalogs" />
      </div>

      {/* Quick actions */}
      <QuickActions />

      {/* Performance + activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <DoctorPerformance rows={data.doctorPerformance} />
        <DepartmentPerformance rows={data.departmentPerformance} />
        <RecentActivity rows={data.recentActivity} />
      </div>

      {/* Alert detail lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LowStockList rows={data.alerts.lowStock} />
        <ExpiredList rows={data.alerts.expired} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Building blocks                                                            */
/* -------------------------------------------------------------------------- */

const TONES: Record<string, { text: string; bg: string }> = {
  emerald: { text: "text-emerald-500", bg: "bg-emerald-500/10" },
  blue: { text: "text-blue-500", bg: "bg-blue-500/10" },
  violet: { text: "text-violet-500", bg: "bg-violet-500/10" },
  orange: { text: "text-orange-500", bg: "bg-orange-500/10" },
  rose: { text: "text-rose-500", bg: "bg-rose-500/10" },
  amber: { text: "text-amber-500", bg: "bg-amber-500/10" },
  sky: { text: "text-sky-500", bg: "bg-sky-500/10" },
  indigo: { text: "text-indigo-500", bg: "bg-indigo-500/10" },
  primary: { text: "text-primary", bg: "bg-primary/10" },
  slate: { text: "text-slate-500", bg: "bg-slate-500/10" },
};

function StatCard({
  title,
  value,
  icon: Icon,
  tone,
  index,
  compact,
  delta,
  deltaLabel,
}: {
  title: string;
  value: string;
  icon: any;
  tone: keyof typeof TONES | string;
  index: number;
  compact?: boolean;
  delta?: number | null;
  deltaLabel?: string;
}) {
  const t = TONES[tone] ?? TONES.primary;
  const up = (delta ?? 0) >= 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
    >
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm relative overflow-hidden group hover:shadow-md transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        <CardHeader className={`flex flex-row items-center justify-between relative z-10 ${compact ? "p-4 pb-1" : "pb-2"}`}>
          <CardTitle className={`font-medium text-muted-foreground ${compact ? "text-xs" : "text-sm"}`}>
            {title}
          </CardTitle>
          <div className={`rounded-full flex items-center justify-center ${t.bg} ${compact ? "h-8 w-8" : "h-10 w-10"}`}>
            <Icon className={`${t.text} ${compact ? "h-4 w-4" : "h-5 w-5"}`} />
          </div>
        </CardHeader>
        <CardContent className={`relative z-10 ${compact ? "p-4 pt-0" : ""}`}>
          <div className={`font-bold tracking-tight ${compact ? "text-lg" : "text-2xl"}`}>{value}</div>
          {delta !== undefined && delta !== null && (
            <div className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${up ? "text-emerald-500" : "text-rose-500"}`}>
              {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {Math.abs(delta).toFixed(1)}%
              {deltaLabel && <span className="text-muted-foreground font-normal">{deltaLabel}</span>}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function AttentionCard({
  title,
  value,
  icon: Icon,
  tone,
  href,
}: {
  title: string;
  value: number;
  icon: any;
  tone: keyof typeof TONES;
  href: string;
}) {
  const t = TONES[tone];
  return (
    <Link href={href}>
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm hover:border-primary/40 hover:shadow-md transition-all cursor-pointer group">
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{title}</p>
            <p className={`text-2xl font-bold mt-1 ${value > 0 ? t.text : ""}`}>{value}</p>
          </div>
          <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${t.bg}`}>
            <Icon className={`h-5 w-5 ${t.text}`} />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

const QUICK_ACTIONS = [
  { label: "Register OP", href: "/dashboard/op", icon: UserPlus },
  { label: "Patients", href: "/dashboard/patients", icon: Users },
  { label: "Pharmacy Status", href: "/dashboard/pharmacy", icon: Pill },
  { label: "Lab Status", href: "/dashboard/lab", icon: FlaskConical },
  { label: "Reports", href: "/dashboard/reports", icon: ClipboardList },
  { label: "Medicine Catalog", href: "/dashboard/catalogs", icon: Boxes },
  { label: "Staff", href: "/dashboard/staff", icon: ShieldCheck },
];

function QuickActions() {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" /> Quick Actions
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((a) => (
            <Link
              key={a.label}
              href={a.href}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium hover:bg-accent hover:border-primary/40 transition-colors"
            >
              <a.icon className="h-4 w-4 text-primary" />
              {a.label}
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function DoctorPerformance({ rows }: { rows: DashboardSummary["doctorPerformance"] }) {
  const max = Math.max(1, ...rows.map((r) => r.consultations));
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-primary" /> Doctor Performance
          <span className="text-xs font-normal text-muted-foreground">· this month</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState label="No consultations recorded yet this month." />
        ) : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.doctorId} className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                  {r.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium truncate">{r.name}</span>
                    <span className="text-sm font-semibold tabular-nums">{r.consultations}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(r.consultations / max) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const DEPT_TONES = ["bg-primary", "bg-emerald-500", "bg-violet-500", "bg-orange-500", "bg-sky-500", "bg-rose-500"];

function DepartmentPerformance({ rows }: { rows: DashboardSummary["departmentPerformance"] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" /> Department Performance
          <span className="text-xs font-normal text-muted-foreground">· this month</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState label="No department activity recorded yet this month." />
        ) : (
          <div className="space-y-3">
            {rows.map((r, i) => (
              <div key={r.name} className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium truncate">{r.name}</span>
                  <span className="text-sm font-semibold tabular-nums">{r.value}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div
                    className={`h-full rounded-full ${DEPT_TONES[i % DEPT_TONES.length]}`}
                    style={{ width: `${(r.value / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RecentActivity({ rows }: { rows: DashboardSummary["recentActivity"] }) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary" /> Recent Activity
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState label="No recent activity." />
        ) : (
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {rows.map((a) => (
              <div key={a.id} className="flex items-start gap-3">
                <div className="h-2 w-2 rounded-full bg-primary mt-1.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm leading-tight">
                    <span className="font-medium">{a.actor}</span>{" "}
                    <span className="text-muted-foreground">{a.action.replace(/_/g, " ").toLowerCase()}</span>{" "}
                    <span className="text-muted-foreground">in {a.module.replace(/_/g, " ").toLowerCase()}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{timeAgo(a.timestamp)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LowStockList({ rows }: { rows: DashboardSummary["alerts"]["lowStock"] }) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <PackageX className="h-4 w-4 text-orange-500" /> Low Stock
          <Link href="/dashboard/catalogs" className="ml-auto text-xs font-normal text-primary inline-flex items-center gap-0.5">
            Manage <ArrowUpRight className="h-3 w-3" />
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState label="All medicines above reorder level." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2 text-sm">
                <span className="truncate">{m.name}</span>
                <span className="tabular-nums text-orange-500 font-medium">
                  {m.stockQuantity} <span className="text-muted-foreground font-normal">/ {m.reorderLevel}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ExpiredList({ rows }: { rows: DashboardSummary["alerts"]["expired"] }) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-500" /> Expired Medicines
          <Link href="/dashboard/catalogs" className="ml-auto text-xs font-normal text-primary inline-flex items-center gap-0.5">
            Manage <ArrowUpRight className="h-3 w-3" />
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState label="No expired stock on hand." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2 text-sm">
                <div className="min-w-0">
                  <span className="truncate block">{m.name}</span>
                  <span className="text-xs text-muted-foreground">Batch {m.batchNumber}</span>
                </div>
                <span className="tabular-nums text-rose-500 font-medium text-right">
                  {formatDate(m.expiryDate)}
                  <span className="block text-xs text-muted-foreground font-normal">{m.stockQuantity} units</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState({ label }: { label: string }) {
  return <p className="text-sm text-muted-foreground py-6 text-center">{label}</p>;
}

/* -------------------------------------------------------------------------- */
/* Loading skeleton                                                          */
/* -------------------------------------------------------------------------- */

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-56 rounded-lg bg-secondary" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-secondary" />
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 rounded-xl bg-secondary" />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 rounded-xl bg-secondary" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-72 rounded-xl bg-secondary" />
        <div className="h-72 rounded-xl bg-secondary" />
      </div>
    </div>
  );
}
