"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, formatTime, doctorName } from "@hrlps/ui";
import { Wifi, WifiOff, Clock } from "lucide-react";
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

export default function TvQueuePage() {
  const { connected } = useQueueSocket();

  const { data: entries, isLoading } = useQuery<QueueEntry[]>({
    queryKey: ["queue"],
    queryFn: async () => (await api.get("/queue")).data,
    refetchInterval: connected ? false : 15000,
  });

  const waiting = (entries || []).filter(e => e.status === "WAITING");
  const withDoctor = (entries || []).filter(e => e.status === "WITH_DOCTOR");
  const pendingLabPharm = (entries || []).filter(e => ["LAB_PENDING", "PHARMACY_PENDING", "BILLING_PENDING"].includes(e.status));

  const renderCard = (e: QueueEntry, isHighlighted = false) => (
    <Card key={e.id} className={`overflow-hidden transition-all duration-500 ${isHighlighted ? 'bg-primary text-primary-foreground scale-105 shadow-xl border-primary' : 'bg-card'}`}>
      <CardContent className="p-6">
        <div className="flex justify-between items-start">
          <div>
            <div className={`text-5xl font-black tracking-tighter ${isHighlighted ? 'text-primary-foreground' : 'text-primary'}`}>
              {e.tokenNumber}
            </div>
            <div className={`text-lg font-medium mt-2 opacity-90`}>
              {e.patient.firstName} {e.patient.lastName.substring(0, 1)}.
            </div>
          </div>
          {e.doctor && (
            <div className="text-right">
              <div className="text-xs uppercase tracking-wider opacity-70 font-semibold mb-1">Assigned To</div>
              <div className="font-semibold text-lg leading-tight max-w-[120px]">{doctorName(e.doctor)}</div>
            </div>
          )}
        </div>
        <div className="mt-4 pt-4 border-t border-current/10 flex justify-between items-center text-sm opacity-80">
          <div className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {formatTime(e.queuedAt)}</div>
          <div>{e.opVisit.opNumber}</div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background -m-8 p-8 flex flex-col">
      <div className="flex justify-between items-center mb-8 pb-4 border-b border-border/50">
        <div>
          <h1 className="text-4xl font-black tracking-tight text-foreground">Live Queue</h1>
          <p className="text-muted-foreground text-lg mt-1">Please wait for your token to be called</p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-muted/50 rounded-full text-sm font-medium">
          {connected ? <Wifi className="h-4 w-4 text-emerald-500" /> : <WifiOff className="h-4 w-4 text-destructive" />}
          {connected ? "System Online" : "Reconnecting..."}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[...Array(8)].map((_, i) => <Card key={i} className="h-48 bg-muted animate-pulse border-none" />)}
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* Active Calling (With Doctor) */}
          <div className="xl:col-span-1 space-y-6">
            <h2 className="text-2xl font-bold flex items-center gap-2 px-2">
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
              Now Serving
            </h2>
            <div className="grid gap-4">
              {withDoctor.length === 0 ? (
                <div className="p-8 border-2 border-dashed border-border rounded-xl text-center text-muted-foreground font-medium">No patients currently with doctors</div>
              ) : (
                withDoctor.map(e => renderCard(e, true))
              )}
            </div>
          </div>

          {/* Waiting */}
          <div className="xl:col-span-2 space-y-6">
            <h2 className="text-2xl font-bold px-2 opacity-80">Waiting List</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {waiting.length === 0 ? (
                <div className="col-span-full p-8 border-2 border-dashed border-border rounded-xl text-center text-muted-foreground font-medium">Queue is empty</div>
              ) : (
                waiting.map(e => renderCard(e, false))
              )}
            </div>

            {pendingLabPharm.length > 0 && (
              <div className="mt-8 pt-8 border-t border-border/50">
                 <h2 className="text-xl font-bold px-2 opacity-60 mb-6">Pharmacy & Lab Pending</h2>
                 <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 opacity-70">
                    {pendingLabPharm.map(e => renderCard(e, false))}
                 </div>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}
