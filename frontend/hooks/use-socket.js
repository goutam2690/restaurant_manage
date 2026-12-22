'use client';

import { useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth-store';
import { useTableStore } from '@/store/table-store';

function useSocketEvents(socket, handlers) {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });
  const events = Object.keys(handlers).sort().join(',');

  useEffect(() => {
    if (!socket) return undefined;
    const names = events ? events.split(',') : [];
    const bound = names.map((name) => {
      const fn = (...args) => handlersRef.current[name]?.(...args);
      socket.on(name, fn);
      return [name, fn];
    });
    return () => bound.forEach(([name, fn]) => socket.off(name, fn));
  }, [socket, events]);
}

function useConnectionState(socket) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!socket) return undefined;
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    socket.on('connect', on);
    socket.on('disconnect', off);
    socket.on('connect_error', off);
    if (socket.connected) on();
    return () => {
      socket.off('connect', on);
      socket.off('disconnect', off);
      socket.off('connect_error', off);
    };
  }, [socket]);
  return connected;
}

/** Real-time events for staff. Admins pass `branchId` to watch a specific branch. */
export function useStaffSocket(handlers, { branchId } = {}) {
  const token = useAuthStore((s) => s.accessToken);
  const role = useAuthStore((s) => s.user?.role);
  const socket = token ? getSocket({ token }) : null;

  useEffect(() => {
    if (!socket || role !== 'ADMIN' || !branchId) return undefined;
    const watch = () => socket.emit('watch_branch', branchId);
    watch();
    socket.on('connect', watch);
    return () => socket.off('connect', watch);
  }, [socket, role, branchId]);

  useSocketEvents(socket, handlers);
  return useConnectionState(socket);
}

/** Real-time events for the customer's own table session. */
export function useCustomerSocket(handlers) {
  const sessionToken = useTableStore((s) => s.sessionToken);
  const socket = sessionToken ? getSocket({ sessionToken }) : null;
  useSocketEvents(socket, handlers);
  return useConnectionState(socket);
}
