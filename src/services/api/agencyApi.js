import apiClient from './client';

export const agencyApi = {
  // Agencies CRUD
  getAll: (params = {}) => apiClient.get('agency', params),
  getById: (id) => apiClient.get(`agency/${id}`),
  create: (agencyData) => apiClient.post('agency', agencyData),
  update: (id, agencyData) => apiClient.put(`agency/${id}`, agencyData),
  delete: (id) => apiClient.del(`agency/${id}`),

  // Registration Review (Stage 1 Approval)
  reviewRegistration: (agencyId, reviewData) =>
    apiClient.post(`agency/${agencyId}/review-registration`, reviewData),

  // Personnel management
  addPersonnel: (agencyId, personnelData) =>
    apiClient.post(`agency/${agencyId}/personnel`, personnelData),
  updatePersonnel: (agencyId, personnelId, personnelData) =>
    apiClient.put(`agency/${agencyId}/personnel/${personnelId}`, personnelData),
  deletePersonnel: (agencyId, personnelId) =>
    apiClient.del(`agency/${agencyId}/personnel/${personnelId}`),

  // Property Assignment (Stage 2 Allocation)
  requestAssignment: (agencyId, assignmentData) =>
    apiClient.post(`agency/${agencyId}/property-assignments`, assignmentData),
  reviewAssignment: (agencyId, assignmentId, decisionData) =>
    apiClient.post(`agency/${agencyId}/property-assignments/${assignmentId}/review`, decisionData)
};

export default agencyApi;
