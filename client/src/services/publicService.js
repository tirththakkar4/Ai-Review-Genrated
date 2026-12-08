import api from './api';

export const publicService = {
  async getBusinessBySlug(slug) {
    const { data } = await api.get(`/api/public/businesses/${encodeURIComponent(slug)}`);
    return data;
  },
  async trackEvent(slug, payload) {
    const { data } = await api.post(`/api/public/businesses/${encodeURIComponent(slug)}/events`, payload);
    return data;
  },
  async generateReview(slug, payload) {
    const { data } = await api.post(
      `/api/public/businesses/${encodeURIComponent(slug)}/generate-review`,
      payload
    );
    return data;
  },
};
