"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSocket } from "@/lib/socket";

/**
 * Subscribes to queue/doctor-assignment events and invalidates the doctor
 * queue query on each one — REST stays the source of truth, the socket is
 * just a refetch trigger. Mirrors reception-web's useQueueSocket.
 */
export function useDoctorQueueSocket() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getSocket();

    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ["doctor-queue"] });
    };

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("queue:updated", invalidate);
    socket.on("doctor:assigned", invalidate);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("queue:updated", invalidate);
      socket.off("doctor:assigned", invalidate);
    };
  }, [queryClient]);

  return { connected };
}
