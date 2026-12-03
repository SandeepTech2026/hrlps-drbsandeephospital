"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, Button, Skeleton } from "@hrlps/ui";
import {
  Users, IndianRupee, Clock, ListOrdered, CheckCircle2, XCircle, Receipt,
  CalendarClock, UserPlus2, RefreshCcw, Stethoscope, UserCog, Search, ListPlus,
} from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { useQueueSocket } from "@/hooks/useQueueSocket";

interface ReceptionSummary {
  todaysPatients: number;
  waitingPatients: number;
  currentQueueSize: number;
  completedVisits: number;
  cancelledVisits: number;
  todaysRevenue: number;
  pendingBills: number;
  appointmentsToday: number;
  walkInPatients: number;
  followUpPatients: number;
  doctorsAvailable: number;
  doctorsBusy: number;
  recentRegistrations: Array<{ id: string; patientCode: string; firstName: string; lastName: string; createdAt: string }>;
}

export default function DashboardOverview() {
  const router = useRouter();
  useQueueSocket();

  const { data, isLoading } = useQuery<ReceptionSummary>({
    queryKey: ["dashboard-summary"],
    queryFn: async () => (await api.get("/dashboard/reception-summary")).data,
  });

  const metrics = [
    { title: "Today's Revenue", value: `₹${data?.todaysRevenue ?? 0}`, icon: IndianRupee, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "Today's Patients", value: data?.todaysPatients ?? 0, icon: Users, color: "text-primary", bg: "bg-primary/10" },
    { title: "Waiting Patients", value: data?.waitingPatients ?? 0, icon: Clock, color: "text-amber-500", bg: "bg-amber-500/10" },
    { title: "Current Queue", value: data?.currentQueueSize ?? 0, icon: ListOrdered, color: "text-sky-500", bg: "bg-sky-500/10" },
    { title: "Completed Visits", value: data?.completedVisits ?? 0, icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "Cancelled Visits", value: data?.cancelledVisits ?? 0, icon: XCircle, color: "text-rose-500", bg: "bg-rose-500/10" },
    { title: "Pending Bills", value: data?.pendingBills ?? 0, icon: Receipt, color: "text-orange-500", bg: "bg-orange-500/10" },
    { title: "Appointments Today", value: data?.appointmentsToday ?? 0, icon: CalendarClock, color: "text-indigo-500", bg: "bg-indigo-500/10" },
    { title: "Walk-in Patients", value: data?.walkInPatients ?? 0, icon: UserPlus2, color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "Follow-Ups (Free)", value: data?.followUpPatients ?? 0, icon: RefreshCcw, color: "text-purple-500", bg: "bg-purple-500/10" },
    { title: "Doctors Available", value: data?.doctorsAvailable ?? 0, icon: Stethoscope, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "Doctors Busy", value: data?.doctorsBusy ?? 0, icon: UserCog, color: "text-rose-500", bg: "bg-rose-500/10" },
  ];

  const quickActions = [
    { label: "Register Patient", icon: UserPlus2, href: "/dashboard/patients/register" },
    { label: "Search Patients", icon: Search, href: "/dashboard/patients" },
    { label: "New OP Visit", icon: ListPlus, href: "/dashboard/op" },
    { label: "View Queue", icon: ListOrdered, href: "/dashboard/queue" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {isLoading
          ? [...Array(8)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)
          : metrics.map((metric, index) => (
              <motion.div
                key={metric.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="hover:shadow-lg transition-shadow border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden relative group">
                  <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardHeader className="flex flex-row items-center justify-between pb-2 relative z-10">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {metric.title}
                    </CardTitle>
                    <div className={`h-10 w-10 rounded-full flex items-center justify-center ${metric.bg}`}>
                      <metric.icon className={`h-5 w-5 ${metric.color}`} />
                    </div>
                  </CardHeader>
                  <CardContent className="relative z-10">
                    <div className="text-3xl font-bold tracking-tight">{metric.value}</div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <Card className="lg:col-span-1 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {quickActions.map((action) => (
              <Button
                key={action.label}
                variant="outline"
                className="w-full justify-start gap-2"
                onClick={() => router.push(action.href)}
              >
                <action.icon className="h-4 w-4" />
                {action.label}
              </Button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg">Recent Registrations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              [...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)
            ) : (data?.recentRegistrations ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No new registrations today.</p>
            ) : (
              data!.recentRegistrations.map((p) => (
                <div
                  key={p.id}
                  className="flex justify-between items-center p-3 rounded-lg border border-border hover:border-primary/50 cursor-pointer transition-colors"
                  onClick={() => router.push(`/dashboard/patient/${p.id}`)}
                >
                  <div className="font-medium">{p.firstName} {p.lastName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{p.patientCode}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
