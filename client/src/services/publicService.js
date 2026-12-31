import api from './api';

export const publicService = {
  async getBusinessBySlug(slug) {
    const { data } = await api.get(`/api/public/businesses/${encodeURIComponent(slug)}`);
    return data;
  },
  // Site theme (primary/secondary colors + optional image) for the public page.
  async getSettings() {
    const { data } = await api.get('/api/public/settings');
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
