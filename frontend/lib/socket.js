'use client';

import { io } from 'socket.io-client';
import { API_URL } from '@/lib/config';

const sockets = new Map();

/** One shared Socket.IO connection per credential. */
export function getSocket(auth) {
  const key = auth.token ? `staff:${auth.token}` : `customer:${auth.sessionToken}`;
  let socket = sockets.get(key);
  if (!socket) {
    // Drop connections that belong to an older credential of the same kind.
    for (const [k, s] of sockets) {
      if (k.split(':')[0] === key.split(':')[0]) {
        s.disconnect();
        sockets.delete(k);
      }
    }
    socket = io(API_URL, { auth, transports: ['websocket', 'polling'], reconnectionDelayMax: 5000 });
    sockets.set(key, socket);
  }
  return socket;
}
