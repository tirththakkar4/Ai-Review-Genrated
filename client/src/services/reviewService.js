import api from './api';

export const reviewService = {
  // Admin: paginated, filterable list of generated reviews.
  async list(params = {}) {
    const { data } = await api.get('/api/reviews', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/api/reviews/${id}`);
    return data;
  },
  // Non-destructive: flips the archived flag (hide/restore), never deletes.
  async toggleArchive(id, archived) {
    const { data } = await api.patch(`/api/reviews/${id}/archive`, { archived });
    return data;
  },
};
