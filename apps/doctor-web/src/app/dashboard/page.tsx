"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card, CardContent, CardHeader, CardTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Button, Input, Skeleton,
} from "@hrlps/ui";
import { Wifi, WifiOff, Search, SkipForward, Play } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { useDoctorQueueSocket } from "@/hooks/useDoctorQueueSocket";
import { toast } from "sonner";

interface QueueEntry {
  id: string;
  tokenNumber: string;
  status: string;
  queuedAt: string;
  patient: { id: string; patientCode: string; firstName: string; lastName: string; mobile: string };
  opVisit: { id: string; opNumber: string; status: string };
}

type Tab = "WAITING" | "IN_CONSULTATION" | "COMPLETED" | "SKIPPED" | "REFERRED" | "CANCELLED";

const TAB_LABEL: Record<Tab, string> = {
  WAITING: "Waiting",
  IN_CONSULTATION: "In Consultation",
  COMPLETED: "Completed",
  SKIPPED: "Skipped",
  REFERRED: "Referred",
  CANCELLED: "Cancelled",
};

function bucketOf(status: string): Tab | null {
  if (status === "WAITING") return "WAITING";
  if (status === "WITH_DOCTOR") return "IN_CONSULTATION";
  if (["CONSULTATION_COMPLETED", "LAB_PENDING", "PHARMACY_PENDING", "BILLING_PENDING", "COMPLETED"].includes(status)) return "COMPLETED";
  if (status === "SKIPPED") return "SKIPPED";
  if (status === "REFERRED") return "REFERRED";
  if (status === "CANCELLED") return "CANCELLED";
  return null;
}

export default function DoctorDashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { connected } = useDoctorQueueSocket();
  const [tab, setTab] = useState<Tab>("WAITING");
  const [search, setSearch] = useState("");

  // The queue endpoint's default (no status param) view already excludes
  // COMPLETED/CANCELLED — fetch those two terminal states separately so the
  // Completed/Cancelled tabs aren't empty, then merge client-side for the tab counts.
  const params = { doctorId: user?.id };
  const activeQuery = useQuery<QueueEntry[]>({
    queryKey: ["doctor-queue", "active", user?.id],
    queryFn: async () => (await api.get("/queue", { params })).data,
    enabled: !!user?.id,
    refetchInterval: connected ? false : 15000,
  });
  const completedQuery = useQuery<QueueEntry[]>({
    queryKey: ["doctor-queue", "completed", user?.id],
    queryFn: async () => (await api.get("/queue", { params: { ...params, status: "COMPLETED" } })).data,
    enabled: !!user?.id,
    refetchInterval: connected ? false : 15000,
  });
  const cancelledQuery = useQuery<QueueEntry[]>({
    queryKey: ["doctor-queue", "cancelled", user?.id],
    queryFn: async () => (await api.get("/queue", { params: { ...params, status: "CANCELLED" } })).data,
    enabled: !!user?.id,
    refetchInterval: connected ? false : 15000,
  });

  const isLoading = activeQuery.isLoading || completedQuery.isLoading || cancelledQuery.isLoading;
  const allEntries = useMemo(
    () => [...(activeQuery.data ?? []), ...(completedQuery.data ?? []), ...(cancelledQuery.data ?? [])],
    [activeQuery.data, completedQuery.data, cancelledQuery.data]
  );

  const bucketed = useMemo(() => {
    const groups: Record<Tab, QueueEntry[]> = { WAITING: [], IN_CONSULTATION: [], COMPLETED: [], SKIPPED: [], REFERRED: [], CANCELLED: [] };
    for (const e of allEntries) {
      const b = bucketOf(e.status);
      if (b) groups[b].push(e);
    }
    return groups;
  }, [allEntries]);

  const filtered = useMemo(() => {
    const list = bucketed[tab] ?? [];
    if (!search.trim()) return list;
    const qParts = search.trim().toLowerCase().split(' ').filter(Boolean);
    return list.filter((e) => {
      const composite = `${e.tokenNumber} ${e.patient.patientCode} ${e.patient.mobile} ${e.patient.firstName} ${e.patient.lastName}`.toLowerCase();
      return qParts.every(part => composite.includes(part));
    });
  }, [bucketed, tab, search]);

  const startMutation = useMutation({
    mutationFn: async (queueEntryId: string) => (await api.post("/consultations/start", { queueEntryId })).data,
    onSuccess: (consultation) => {
      queryClient.invalidateQueries({ queryKey: ["doctor-queue"] });
      router.push(`/dashboard/consultation/${consultation.queueEntryId}`);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to start consultation"),
  });

  const skipMutation = useMutation({
    mutationFn: async (queueEntryId: string) => (await api.post(`/queue/${queueEntryId}/skip`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["doctor-queue"] });
      toast.success("Patient skipped");
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to skip patient"),
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Today&apos;s Queue</h2>
          <p className="text-muted-foreground text-sm mt-1">Your patients — updates live as Reception assigns and moves them.</p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {connected ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5" />}
          {connected ? "Live" : "Reconnecting..."}
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by token, patient ID, mobile or name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]} <Badge variant="secondary" className="ml-2">{bucketed[t]?.length ?? 0}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={tab}>
          <Card className="bg-card/50 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">{TAB_LABEL[tab]}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                [...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
              ) : filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No patients in this list.</p>
              ) : (
                filtered.map((e) => (
                  <div key={e.id} className="flex items-center justify-between p-4 rounded-lg border border-border hover:border-primary/40 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="font-bold text-lg text-primary font-mono w-16">{e.tokenNumber}</div>
                      <div>
                        <div className="font-semibold">{e.patient.firstName} {e.patient.lastName}</div>
                        <div className="text-xs text-muted-foreground">{e.patient.patientCode} · {e.patient.mobile}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{e.status}</Badge>
                      {tab === "WAITING" && (
                        <>
                          <Button size="sm" onClick={() => startMutation.mutate(e.id)} disabled={startMutation.isPending}>
                            <Play className="h-3.5 w-3.5 mr-1" /> Start
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => skipMutation.mutate(e.id)} disabled={skipMutation.isPending}>
                            <SkipForward className="h-3.5 w-3.5 mr-1" /> Skip
                          </Button>
                        </>
                      )}
                      {tab === "IN_CONSULTATION" && (
                        <Button size="sm" onClick={() => router.push(`/dashboard/consultation/${e.id}`)}>
                          Resume
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
