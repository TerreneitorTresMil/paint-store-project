export const parsePagination = (query = {}) => {
  const page = Number.isInteger(query.page) && query.page > 0 ? query.page : 1;
  const limit =
    Number.isInteger(query.limit) && query.limit > 0 ? Math.min(query.limit, 100) : 20;
  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

export const buildPaginatedResponse = (items, total, { page, limit }) => ({
  items,
  pagination: {
    total,
    page,
    limit,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  },
});
