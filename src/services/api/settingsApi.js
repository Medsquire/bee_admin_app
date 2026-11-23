import apiClient from './client';

export const settingsApi = {
  // Service Categories CRUD
  getCategories: (params = {}) => apiClient.get('settings/categories', params),
  createCategory: (categoryData) => apiClient.post('settings/categories', categoryData),
  updateCategory: (id, categoryData) => apiClient.put(`settings/categories/${id}`, categoryData),
  toggleCategoryStatus: (id) => apiClient.patch(`settings/categories/${id}/toggle-status`),
  deleteCategory: (id) => apiClient.del(`settings/categories/${id}`),

  // Lookups & Preferences
  updateLookups: (lookupGroup, values) => apiClient.put('settings/lookups', { lookupGroup, values }),
  getPreferences: () => apiClient.get('settings/preferences'),
  updatePreferences: (preferencesData) => apiClient.put('settings/preferences', preferencesData),
  resetDemoData: () => apiClient.post('settings/reset-demo-data', { confirmReset: true })
};

export default settingsApi;
