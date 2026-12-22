import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyCustomerToken, verifyStaffToken } from '../middleware/auth.js';

let io = null;

export const rooms = {
  admins: 'admins',
  branchStaff: (branchId) => `branch:${branchId}:staff`,
  branchKitchen: (branchId) => `branch:${branchId}:kitchen`,
  session: (sessionId) => `session:${sessionId}`,
};

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: { origin: env.corsOrigins, credentials: true },
  });

  // Every connection must present a staff access token or a customer table-session token.
  io.use(async (socket, next) => {
    try {
      const { token, sessionToken } = socket.handshake.auth || {};
      if (token) {
        socket.data.user = await verifyStaffToken(token);
      } else if (sessionToken) {
        socket.data.customer = await verifyCustomerToken(sessionToken);
      } else {
        return next(new Error('Authentication required'));
      }
      next();
    } catch (err) {
      next(new Error(err.message || 'Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const { user, customer } = socket.data;
    if (user) {
      if (user.role === 'ADMIN') {
        socket.join(rooms.admins);
        // Admins may watch a specific branch (e.g. when opening the manager / kitchen view).
        socket.on('watch_branch', (branchId) => {
          const id = Number(branchId);
          if (!id) return;
          for (const r of socket.rooms) if (r.startsWith('branch:')) socket.leave(r);
          socket.join(rooms.branchStaff(id));
          socket.join(rooms.branchKitchen(id));
        });
      } else if (user.branchId) {
        if (user.role === 'MANAGER') socket.join(rooms.branchStaff(user.branchId));
        socket.join(rooms.branchKitchen(user.branchId));
      }
    } else if (customer) {
      socket.join(rooms.session(customer.sessionId));
    }
  });

  return io;
};

export const getIO = () => io;

const emit = (room, event, payload) => {
  if (io) io.to(room).emit(event, payload);
};

/** Managers of the branch + all admins. */
export const emitToBranchStaff = (branchId, event, payload) => {
  if (!io) return;
  io.to(rooms.branchStaff(branchId)).to(rooms.admins).emit(event, payload);
};

/** Kitchen screens of the branch (managers also join this room). */
export const emitToKitchen = (branchId, event, payload) => emit(rooms.branchKitchen(branchId), event, payload);

/** Only the customer's own table session. */
export const emitToSession = (sessionId, event, payload) => emit(rooms.session(sessionId), event, payload);
