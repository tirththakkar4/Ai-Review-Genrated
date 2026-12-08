import api from './api';

export const analyticsService = {
  async getDashboard() {
    const { data } = await api.get('/api/analytics/dashboard');
    return data;
  },
  async getBusinessAnalytics(id) {
    const { data } = await api.get(`/api/analytics/business/${id}`);
    return data;
  },
};
