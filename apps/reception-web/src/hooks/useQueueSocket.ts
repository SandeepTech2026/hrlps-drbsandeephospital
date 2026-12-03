"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSocket } from "@/lib/socket";

/**
 * Subscribes to queue/OP/doctor events and invalidates the relevant React
 * Query caches on each one — REST stays the source of truth, the socket is
 * just a refetch trigger. If it never connects, React Query's own
 * refetchOnWindowFocus/refetchOnReconnect keeps data eventually consistent,
 * so this is additive, never a hard dependency.
 */
export function useQueueSocket() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getSocket();

    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ["queue"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    };

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("queue:updated", invalidate);
    socket.on("opvisit:created", invalidate);
    socket.on("doctor:assigned", invalidate);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("queue:updated", invalidate);
      socket.off("opvisit:created", invalidate);
      socket.off("doctor:assigned", invalidate);
    };
  }, [queryClient]);

  return { connected };
}
