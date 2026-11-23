export { apiClient } from './client';
export { authApi } from './authApi';
export { propertyApi } from './propertyApi';
export { agencyApi } from './agencyApi';
export { maintenanceApi } from './maintenanceApi';
export { securityApi } from './securityApi';
export { settingsApi } from './settingsApi';
export { dashboardApi } from './dashboardApi';

import { authApi } from './authApi';
import { propertyApi } from './propertyApi';
import { agencyApi } from './agencyApi';
import { maintenanceApi } from './maintenanceApi';
import { securityApi } from './securityApi';
import { settingsApi } from './settingsApi';
import { dashboardApi } from './dashboardApi';

export const api = {
  auth: authApi,
  properties: propertyApi,
  agencies: agencyApi,
  maintenance: maintenanceApi,
  security: securityApi,
  settings: settingsApi,
  dashboard: dashboardApi
};

export default api;
