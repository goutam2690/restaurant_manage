import { prisma } from '../config/prisma.js';

export const audit = async (req, action, entity, entityId, meta) => {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req?.user?.id ?? null,
        action,
        entity,
        entityId: entityId !== undefined && entityId !== null ? String(entityId) : null,
        meta: meta ?? undefined,
        ip: req?.ip ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] failed to write audit log', err.message);
  }
};
