export const getPagination = (query = {}, defaults = { limit: 20, max: 100 }) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(defaults.max, Math.max(1, parseInt(query.limit, 10) || defaults.limit));
  return { page, limit, skip: (page - 1) * limit };
};

export const paged = (items, total, { page, limit }) => ({
  items,
  pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
});
