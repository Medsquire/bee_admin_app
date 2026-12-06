import apiClient from './client';

export const dashboardApi = {
  getMetrics: () => apiClient.get('dashboard/metrics'),
  getCharts: (propertyId = null, period = 'month') =>
    apiClient.get('dashboard/charts', { propertyId, period }),
  getPendingApprovals: () => apiClient.get('dashboard/pending-approvals')
};

export default dashboardApi;
