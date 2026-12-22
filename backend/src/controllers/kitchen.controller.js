import { prisma } from '../config/prisma.js';
import { resolveBranchId } from '../middleware/auth.js';
import { ORDER_INCLUDE, updateKitchenTask } from '../services/order.service.js';
import { audit } from '../services/audit.service.js';

/** Orders currently in the kitchen (accepted/preparing) plus recently-ready ones. */
export const kitchenBoard = async (req, res) => {
  const branchId = resolveBranchId(req, req.query.branchId);
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const orders = await prisma.order.findMany({
    where: {
      ...(branchId ? { branchId } : {}),
      OR: [{ status: { in: ['ACCEPTED', 'PREPARING'] } }, { status: 'READY', readyAt: { gte: since } }],
    },
    include: ORDER_INCLUDE,
    orderBy: { acceptedAt: 'asc' },
  });
  res.json({ success: true, data: orders });
};

export const updateTask = async (req, res) => {
  const order = await updateKitchenTask(req.user, req.valid.params.id, req.valid.body.status);
  await audit(req, `KITCHEN_${req.valid.body.status}`, 'KitchenTask', req.valid.params.id);
  res.json({ success: true, data: order });
};
