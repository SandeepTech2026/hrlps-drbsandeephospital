"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, Badge, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Skeleton, formatTime, doctorName } from "@hrlps/ui";
import { ListOrdered, Wifi, WifiOff } from "lucide-react";
import { api } from "@/lib/api";
import { useQueueSocket } from "@/hooks/useQueueSocket";

interface QueueEntry {
  id: string;
  tokenNumber: string;
  status: string;
  queuedAt: string;
  patient: { id: string; patientCode: string; firstName: string; lastName: string; mobile: string };
  doctor: { id: string; username: string; fullName: string | null; specialization: string | null } | null;
  opVisit: { id: string; opNumber: string; status: string };
}

const STATUS_LABEL: Record<string, string> = {
  WAITING: "Waiting",
  WITH_DOCTOR: "With Doctor",
  CONSULTATION_COMPLETED: "Consultation Completed",
  LAB_PENDING: "Lab Pending",
  PHARMACY_PENDING: "Pharmacy Pending",
  BILLING_PENDING: "Billing Pending",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const statusVariant = (status: string): "default" | "success" | "warning" | "secondary" => {
  if (status === "WAITING") return "warning";
  if (status === "COMPLETED") return "success";
  if (status === "CANCELLED") return "secondary";
  return "default";
};

export default function QueuePage() {
  const { connected } = useQueueSocket();

  const { data: entries, isLoading } = useQuery<QueueEntry[]>({
    queryKey: ["queue"],
    queryFn: async () => (await api.get("/queue")).data,
    // Sockets are the primary refresh trigger; poll only as a fallback when
    // the socket connection is down, so the queue never silently goes stale.
    refetchInterval: connected ? false : 15000,
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Today's Queue</h2>
          <p className="text-muted-foreground text-sm mt-1">Live view — updates automatically as patients move through the hospital</p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {connected ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5" />}
          {connected ? "Live" : "Reconnecting..."}
        </div>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ListOrdered className="h-5 w-5 text-primary" />
            Queue
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Token</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>OP Number</TableHead>
                  <TableHead>Queued At</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entries ?? []).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono font-semibold text-primary">{e.tokenNumber}</TableCell>
                    <TableCell>
                      <div className="font-medium">{e.patient.firstName} {e.patient.lastName}</div>
                      <div className="text-xs text-muted-foreground">{e.patient.patientCode}</div>
                    </TableCell>
                    <TableCell>
                      {e.doctor ? doctorName(e.doctor) : <span className="text-muted-foreground">Unassigned</span>}
                    </TableCell>
                    <TableCell className="text-xs font-mono">{e.opVisit.opNumber}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatTime(e.queuedAt)}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={statusVariant(e.status)}>{STATUS_LABEL[e.status] ?? e.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {(entries ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      Queue is empty — no active patients right now.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
