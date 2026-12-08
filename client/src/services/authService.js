import api from './api';

export const authService = {
  async login(credentials) {
    const { data } = await api.post('/api/auth/login', credentials);
    return data;
  },
  async logout() {
    const { data } = await api.post('/api/auth/logout');
    return data;
  },
  async getMe() {
    const { data } = await api.get('/api/auth/me');
    return data;
  },
  async changePassword(payload) {
    const { data } = await api.post('/api/auth/change-password', payload);
    return data;
  },
};
