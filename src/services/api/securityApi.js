import apiClient from './client';

export const securityApi = {
  getDeployments: (params = {}) => apiClient.get('security/deployments', params),
  getDeploymentById: (id) => apiClient.get(`security/deployments/${id}`),
  createDeployment: (deploymentData) => apiClient.post('security/deployments', deploymentData),
  updateDeploymentStatus: (id, status) => apiClient.patch(`security/deployments/${id}/status`, { id, status }),
  deleteDeployment: (id) => apiClient.del(`security/deployments/${id}`)
};

export default securityApi;
