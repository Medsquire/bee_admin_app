import apiClient from './client';

export const authApi = {
  login: async ({ username, password }) => {
    const data = await apiClient.post('auth/login', { username, password });
    if (data?.token) {
      sessionStorage.setItem('bee_admin_token', data.token);
    }
    return data;
  },

  getCurrentUser: () => apiClient.get('auth/me'),

  updateProfile: (profileData) => apiClient.put('auth/profile', profileData),

  changePassword: ({ currentPassword, newPassword, confirmPassword }) =>
    apiClient.post('auth/change-password', { currentPassword, newPassword, confirmPassword }),

  getActivities: (limit = 20, type = null) =>
    apiClient.get('auth/activities', { limit, type }),

  createActivity: (activityData) => apiClient.post('auth/activities', activityData)
};

export default authApi;
