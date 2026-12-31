import api from './api';

export const settingsService = {
  // Admin theme + site image settings.
  async get() {
    const { data } = await api.get('/api/settings');
    return data;
  },
  async update(payload) {
    const { data } = await api.put('/api/settings', payload);
    return data;
  },
  async reset() {
    const { data } = await api.post('/api/settings/reset');
    return data;
  },
  // Public (unauthenticated) theme colors used by the customer-facing page.
  async getPublic() {
    const { data } = await api.get('/api/public/settings');
    return data;
  },
};
