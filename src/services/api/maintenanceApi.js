import apiClient from './client';

export const maintenanceApi = {
  // Maintenance Tickets CRUD
  getAll: (params = {}) => apiClient.get('maintenance', params),
  getById: (id) => apiClient.get(`maintenance/${id}`),
  create: (ticketData) => apiClient.post('maintenance', ticketData),
  update: (id, ticketData) => apiClient.put(`maintenance/${id}`, ticketData),
  delete: (id) => apiClient.del(`maintenance/${id}`),

  // Agency assignment to ticket
  assignAgency: (id, assignmentData) =>
    apiClient.post(`maintenance/${id}/assign-agency`, assignmentData),

  // Status updates
  updateStatus: (id, statusData) =>
    apiClient.patch(`maintenance/${id}/status`, statusData),

  // Admin Feedback & Action Notes
  addFeedback: (id, feedbackData) =>
    apiClient.post(`maintenance/${id}/feedback`, feedbackData),

  // Compatible agencies lookup
  getCompatibleAgencies: (category, propertyId = null) =>
    apiClient.get('maintenance/compatible-agencies', { category, propertyId })
};

export default maintenanceApi;
