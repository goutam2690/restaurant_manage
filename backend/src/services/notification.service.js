import { prisma } from '../config/prisma.js';
import { emitToBranchStaff } from '../sockets/index.js';

/** Persists a branch notification and pushes it to the branch staff room. */
export const notifyBranch = async (branchId, { type, title, message, data }) => {
  try {
    const n = await prisma.notification.create({ data: { branchId, type, title, message, data } });
    emitToBranchStaff(branchId, 'notification', n);
    return n;
  } catch (err) {
    console.error('[notify] failed', err.message);
    return null;
  }
};
