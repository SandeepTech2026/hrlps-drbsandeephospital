import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { corsOriginOption } from '../config/env';

let io: SocketIOServer | null = null;

/**
 * Single-branch deployment today, so Phase 1 broadcasts queue/dashboard
 * events to every connected client rather than scoping to branch/doctor
 * rooms. The join-room API below is still wired so a future multi-branch
 * rollout can flip to targeted emits without a client-side rewrite.
 */
export function initSocket(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: { origin: corsOriginOption },
  });

  io.on('connection', (socket) => {
    socket.on('join:branch', (branchId: string) => socket.join(`branch:${branchId}`));
    socket.on('join:doctor', (doctorId: string) => socket.join(`doctor:${doctorId}`));
  });

  return io;
}

export function emitToAll(event: string, payload: unknown) {
  io?.emit(event, payload);
}

export function emitToBranch(branchId: string, event: string, payload: unknown) {
  io?.to(`branch:${branchId}`).emit(event, payload);
}

export function emitToDoctor(doctorId: string, event: string, payload: unknown) {
  io?.to(`doctor:${doctorId}`).emit(event, payload);
}
