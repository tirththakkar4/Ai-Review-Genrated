import api from './api';

export const BUSINESS_CATEGORIES = [
  'Restaurant',
  'Hotel',
  'Cafe',
  'Resort',
  'Gym',
  'Salon',
  'Hospital',
  'Shopping Store',
  'Other',
];

export const REVIEW_LANGUAGES = [
  'auto',
  'English',
  'Hinglish',
  'Gujlish',
  'Hindi',
  'Gujarati',
];

export const LANGUAGE_LABELS = {
  auto: 'Auto (English / Hinglish / Gujlish)',
  English: 'English',
  Hinglish: 'Hinglish',
  Gujlish: 'Gujlish',
  Hindi: 'Hindi',
  Gujarati: 'Gujarati',
};

export const businessService = {
  async list(params = {}) {
    const { data } = await api.get('/api/businesses', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/api/businesses/${id}`);
    return data;
  },
  async create(formData) {
    const { data } = await api.post('/api/businesses', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async update(id, formData) {
    const { data } = await api.put(`/api/businesses/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async toggleStatus(id, isActive) {
    const { data } = await api.patch(`/api/businesses/${id}/status`, { isActive });
    return data;
  },
  // Non-destructive archive: hides the business from the default list without
  // deleting the record, its ID, URL, QR data or counters.
  async toggleArchive(id, archived) {
    const { data } = await api.patch(`/api/businesses/${id}/archive`, { archived });
    return data;
  },
  // DELETE now archives (preserves the record and all data) instead of
  // destroying it. Kept for backwards compatibility with existing UI calls.
  async remove(id) {
    const { data } = await api.delete(`/api/businesses/${id}`);
    return data;
  },
  async getQr(id) {
    const { data } = await api.get(`/api/businesses/${id}/qr`);
    return data;
  },
  async regenerateQr(id) {
    const { data } = await api.post(`/api/businesses/${id}/qr/regenerate`);
    return data;
  },
  getQrDownloadUrl(id) {
    const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    return `${base}/api/businesses/${id}/qr/download`;
  },
};
