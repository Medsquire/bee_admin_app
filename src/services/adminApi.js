const RAW_WEB_API_BASE =
  import.meta.env.web_apis || import.meta.env.VITE_WEB_APIS || '';

export const WEB_API_BASE = RAW_WEB_API_BASE.trim().replace(/\/+$/, '');
export const TOKEN_STORAGE_KEY = 'bee_admin_token';

export function getAuthToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken() {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function resolveFileUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/uploads') || trimmed.startsWith('uploads/')) {
    return WEB_API_BASE ? `${WEB_API_BASE}/${trimmed.replace(/^\/+/, '')}` : trimmed;
  }
  return trimmed;
}

export function unresolveFileUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (WEB_API_BASE && trimmed.startsWith(WEB_API_BASE)) {
    const rest = trimmed.slice(WEB_API_BASE.length);
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  return trimmed;
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

const inFlightGetRequests = new Map();

function deriveCreatedMessage(url, payload) {
  const rawMsg =
    payload?.message ||
    payload?.data?.message ||
    payload?.title ||
    '';
  if (rawMsg && typeof rawMsg === 'string' && rawMsg.trim() && rawMsg.trim().toLowerCase() !== 'success') {
    return rawMsg.trim();
  }
  const cleanPath = String(url || '').split('?')[0].toLowerCase();
  if (cleanPath.includes('/agencies')) return 'Agency record created successfully.';
  if (cleanPath.includes('/communities')) return 'Community created successfully.';
  if (cleanPath.includes('/properties')) return 'Property created successfully.';
  if (cleanPath.includes('/blocks')) return 'Block created successfully.';
  if (cleanPath.includes('/floors')) return 'Floor created successfully.';
  if (cleanPath.includes('/flats')) return 'Flat created successfully.';
  if (cleanPath.includes('/maintenance')) return 'Maintenance request created successfully.';
  if (cleanPath.includes('/deployments')) return 'Security deployment created successfully.';
  if (cleanPath.includes('/categories')) return 'Service category created successfully.';
  return 'Created successfully (201).';
}

function notifyCreated201(response, payload, url) {
  if (typeof window === 'undefined') return;
  if (response?.status !== 201 && Number(payload?.statusCode) !== 201) return;
  const message = deriveCreatedMessage(url, payload);
  window.dispatchEvent(
    new CustomEvent('bee:created-201', {
      detail: { message, status: response?.status || 201, url }
    })
  );
}

async function apiRequest(path, options = {}) {
  const { method = 'GET', body, params, headers = {}, skipAuth = false } = options;
  const upperMethod = String(method || 'GET').toUpperCase();
  const query = params ? buildQuery(params) : '';
  const url = `${WEB_API_BASE}${path.startsWith('/') ? path : `/${path}`}${query}`;

  const requestHeaders = { ...headers };
  const token = !skipAuth ? getAuthToken() : '';
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let requestBody;
  if (body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    requestBody = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const dedupeKey = upperMethod === 'GET' ? `${url}::${token || 'anon'}` : '';
  if (dedupeKey && inFlightGetRequests.has(dedupeKey)) {
    return inFlightGetRequests.get(dedupeKey);
  }

  const exec = (async () => {
    const response = await fetch(url, {
      method: upperMethod,
      headers: requestHeaders,
      body: requestBody
    });

    const text = await response.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = { message: text };
      }
    }

    if (!response.ok || (json && json.success === false)) {
      const errMsg =
        json?.message ||
        json?.detail ||
        json?.title ||
        `API request failed with status ${response.status}`;
      const error = new Error(errMsg);
      error.status = response.status;
      error.payload = json;
      throw error;
    }

    notifyCreated201(response, json, url);

    if (json && Object.prototype.hasOwnProperty.call(json, 'data')) {
      return json.data;
    }
    return json;
  })();

  if (dedupeKey) {
    inFlightGetRequests.set(dedupeKey, exec);
    exec.finally(() => inFlightGetRequests.delete(dedupeKey));
  }
  return exec;
}

export const adminApi = {
  // ==========================================
  // AUTH & ACTIVITY
  // ==========================================
  login(credentials) {
    return apiRequest('/api/Auth/login', {
      method: 'POST',
      body: {
        email: credentials.email || null,
        phone: credentials.phone || null,
        identifier: credentials.identifier || credentials.email || credentials.phone || '',
        password: credentials.password
      },
      skipAuth: true
    });
  },
  getMe() {
    return apiRequest('/api/Auth/me');
  },
  updateProfile(payload) {
    return apiRequest('/api/Auth/profile', {
      method: 'PUT',
      body: {
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        title: payload.title
      }
    });
  },
  changePassword(payload) {
    return apiRequest('/api/Auth/change-password', {
      method: 'POST',
      body: {
        currentPassword: payload.currentPassword,
        newPassword: payload.newPassword,
        confirmPassword: payload.confirmPassword
      }
    });
  },
  getActivities(params = {}) {
    return apiRequest('/api/Auth/activities', { params });
  },
  createActivity(payload) {
    return apiRequest('/api/Auth/activities', {
      method: 'POST',
      body: {
        activityType: payload.activityType || payload.type || 'system',
        title: payload.title,
        description: payload.description,
        icon: payload.icon || 'CheckCircle2',
        entityId: payload.entityId || null
      }
    });
  },
  getNotifications(params = {}) {
    return apiRequest('/api/Auth/notifications', { params });
  },
  addNotification(payload) {
    return apiRequest('/api/Auth/notifications', {
      method: 'POST',
      body: {
        propertyId: payload.propertyId || null,
        targetPortal: payload.targetPortal || 'All',
        title: payload.title,
        message: payload.message,
        notificationType: payload.notificationType || 'info',
        relatedType: payload.relatedType || null,
        relatedId: payload.relatedId || null
      }
    });
  },
  markNotificationRead(id) {
    return apiRequest(`/api/Auth/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH'
    });
  },

  // ==========================================
  // DASHBOARD
  // ==========================================
  getDashboardMetrics() {
    return apiRequest('/api/Dashboard/metrics');
  },
  getDashboardCharts(params = {}) {
    return apiRequest('/api/Dashboard/charts', { params });
  },
  getPendingApprovals() {
    return apiRequest('/api/Dashboard/pending-approvals');
  },

  // ==========================================
  // PROPERTY MANAGEMENT
  // ==========================================
  getProperties(params = {}) {
    return apiRequest('/api/Property', { params });
  },
  getPropertySummary(propertyId) {
    return apiRequest('/api/Property/summary', { params: { propertyId } });
  },
  getPropertyById(id) {
    return apiRequest(`/api/Property/${encodeURIComponent(id)}`);
  },
  createProperty(payload) {
    return apiRequest('/api/Property', {
      method: 'POST',
      body: payload
    });
  },
  updateProperty(id, payload) {
    return apiRequest(`/api/Property/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { ...payload, id }
    });
  },
  deleteProperty(id) {
    return apiRequest(`/api/Property/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // ==========================================
  // BLOCKS / FLOORS / FLATS
  // ==========================================
  getBlocks(propertyId) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/blocks`);
  },
  addBlock(propertyId, payload) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/blocks`, {
      method: 'POST',
      body: { ...payload, propertyId }
    });
  },
  updateBlock(propertyId, blockId, payload) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}`,
      {
        method: 'PUT',
        body: { ...payload, propertyId, blockId }
      }
    );
  },
  deleteBlock(propertyId, blockId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}`,
      { method: 'DELETE' }
    );
  },
  getFloors(propertyId, blockId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors`
    );
  },
  addFloor(propertyId, blockId, payload) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors`,
      {
        method: 'POST',
        body: { ...payload, propertyId, blockId }
      }
    );
  },
  deleteFloor(propertyId, blockId, floorId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors/${encodeURIComponent(floorId)}`,
      { method: 'DELETE' }
    );
  },
  getFlats(propertyId, blockId, floorId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors/${encodeURIComponent(floorId)}/flats`
    );
  },
  addFlat(propertyId, blockId, floorId, payload) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors/${encodeURIComponent(floorId)}/flats`,
      {
        method: 'POST',
        body: { ...payload, propertyId, blockId, floorId }
      }
    );
  },
  updateFlatResident(propertyId, blockId, floorId, flatNumber, payload) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors/${encodeURIComponent(floorId)}/flats/${encodeURIComponent(flatNumber)}/resident`,
      {
        method: 'PUT',
        body: { ...payload, propertyId, blockId, floorId, flatNumber }
      }
    );
  },
  deleteFlat(propertyId, blockId, floorId, flatNumber) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/blocks/${encodeURIComponent(blockId)}/floors/${encodeURIComponent(floorId)}/flats/${encodeURIComponent(flatNumber)}`,
      { method: 'DELETE' }
    );
  },

  // ==========================================
  // PROPERTY DOCUMENTS & RWA
  // ==========================================
  getPropertyDocuments(propertyId, category) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/documents`, {
      params: { category }
    });
  },
  addPropertyDocument(propertyId, payload) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/documents`, {
      method: 'POST',
      body: { ...payload, propertyId }
    });
  },
  deletePropertyDocument(propertyId, documentId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' }
    );
  },
  getPropertyRwa(propertyId) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/rwa`);
  },
  savePropertyRwa(propertyId, payload) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/rwa`, {
      method: 'POST',
      body: { ...payload, propertyId }
    });
  },
  updatePropertyRwaStatus(propertyId, status) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/rwa/status`, {
      method: 'PATCH',
      body: { propertyId, status }
    });
  },
  addRwaCommitteeMember(propertyId, payload) {
    return apiRequest(`/api/Property/${encodeURIComponent(propertyId)}/rwa/committee`, {
      method: 'POST',
      body: { ...payload, propertyId }
    });
  },
  deleteRwaCommitteeMember(propertyId, memberId) {
    return apiRequest(
      `/api/Property/${encodeURIComponent(propertyId)}/rwa/committee/${encodeURIComponent(memberId)}`,
      { method: 'DELETE' }
    );
  },

  // ==========================================
  // AGENCIES
  // ==========================================
  getAgencies(params = {}) {
    return apiRequest('/api/Agency', { params });
  },
  getAgencyById(id) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}`);
  },
  createAgency(payload) {
    return apiRequest('/api/Agency', {
      method: 'POST',
      body: payload
    });
  },
  updateAgency(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { ...payload, id }
    });
  },
  deleteAgency(id) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  reviewAgencyRegistration(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: { ...payload, agencyId: id }
    });
  },
  getAgencyPersonnel(id, params = {}) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/personnel`, { params });
  },
  addAgencyPersonnel(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/personnel`, {
      method: 'POST',
      body: { ...payload, agencyId: id }
    });
  },
  updateAgencyPersonnel(id, personnelId, payload) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/personnel/${encodeURIComponent(personnelId)}`,
      {
        method: 'PUT',
        body: { ...payload, agencyId: id, personnelId }
      }
    );
  },
  deleteAgencyPersonnel(id, personnelId) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/personnel/${encodeURIComponent(personnelId)}`,
      { method: 'DELETE' }
    );
  },
  getAgencyPropertyAssignments(id) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/property-assignments`);
  },
  requestPropertyAssignment(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/property-assignments`, {
      method: 'POST',
      body: { ...payload, agencyId: id }
    });
  },
  reviewPropertyAssignment(id, assignmentId, payload) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/property-assignments/${encodeURIComponent(assignmentId)}/review`,
      {
        method: 'POST',
        body: { ...payload, agencyId: id, assignmentId }
      }
    );
  },
  revokePropertyAssignment(id, assignmentId) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/property-assignments/${encodeURIComponent(assignmentId)}`,
      { method: 'DELETE' }
    );
  },
  addAgencyService(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/services`, {
      method: 'POST',
      body: { ...payload, agencyId: id }
    });
  },
  deleteAgencyService(id, serviceId) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/services/${encodeURIComponent(serviceId)}`,
      { method: 'DELETE' }
    );
  },
  addAgencyDocument(id, payload) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/documents`, {
      method: 'POST',
      body: { ...payload, agencyId: id }
    });
  },
  deleteAgencyDocument(id, documentId) {
    return apiRequest(
      `/api/Agency/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' }
    );
  },
  getAgencyApprovalHistory(id) {
    return apiRequest(`/api/Agency/${encodeURIComponent(id)}/approval-history`);
  },

  // ==========================================
  // MAINTENANCE
  // ==========================================
  getMaintenanceTickets(params = {}) {
    return apiRequest('/api/Maintenance', {
      params: { pageSize: 100, ...params }
    });
  },
  getMaintenanceTicketById(id) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}`);
  },
  getCompatibleAgencies(category, propertyId) {
    return apiRequest('/api/Maintenance/compatible-agencies', {
      params: { category, propertyId }
    });
  },
  createMaintenanceTicket(payload) {
    return apiRequest('/api/Maintenance', {
      method: 'POST',
      body: payload
    });
  },
  updateMaintenanceTicket(id, payload) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { ...payload, id }
    });
  },
  deleteMaintenanceTicket(id) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  updateMaintenanceStatus(id, status) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { id, status }
    });
  },
  allocateMaintenanceTicket(id, payload) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}/allocate`, {
      method: 'POST',
      body: { ...payload, maintenanceId: id }
    });
  },
  addMaintenanceFeedback(id, payload) {
    return apiRequest(`/api/Maintenance/${encodeURIComponent(id)}/feedback`, {
      method: 'POST',
      body: { ...payload, maintenanceId: id }
    });
  },

  // ==========================================
  // SECURITY DEPLOYMENTS
  // ==========================================
  getSecurityDeployments(params = {}) {
    return apiRequest('/api/Security/deployments', { params });
  },
  getSecurityDeploymentById(id) {
    return apiRequest(`/api/Security/deployments/${encodeURIComponent(id)}`);
  },
  createSecurityDeployment(payload) {
    return apiRequest('/api/Security/deployments', {
      method: 'POST',
      body: payload
    });
  },
  updateSecurityDeploymentStatus(id, status) {
    return apiRequest(`/api/Security/deployments/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { id, status }
    });
  },
  deleteSecurityDeployment(id) {
    return apiRequest(`/api/Security/deployments/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // ==========================================
  // SETTINGS & LOOKUPS
  // ==========================================
  getServiceCategories(params = {}) {
    return apiRequest('/api/Settings/categories', { params });
  },
  createServiceCategory(payload) {
    return apiRequest('/api/Settings/categories', {
      method: 'POST',
      body: {
        name: payload.name,
        description: payload.description || '',
        status: payload.status || 'Active'
      }
    });
  },
  updateServiceCategory(id, payload) {
    return apiRequest(`/api/Settings/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: {
        id,
        name: payload.name,
        description: payload.description || '',
        status: payload.status || 'Active'
      }
    });
  },
  toggleServiceCategoryStatus(id) {
    return apiRequest(`/api/Settings/categories/${encodeURIComponent(id)}/toggle-status`, {
      method: 'PATCH'
    });
  },
  deleteServiceCategory(id) {
    return apiRequest(`/api/Settings/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  getLookups(lookupGroup) {
    return apiRequest('/api/Settings/lookups', {
      params: lookupGroup ? { lookupGroup } : {}
    });
  },
  updateLookupGroup(group, values) {
    return apiRequest(`/api/Settings/lookups/${encodeURIComponent(group)}`, {
      method: 'PUT',
      body: values
    });
  },
  getPreferences() {
    return apiRequest('/api/Settings/preferences');
  },
  updatePreferences(payload) {
    return apiRequest('/api/Settings/preferences', {
      method: 'PUT',
      body: payload
    });
  },
  resetData() {
    return apiRequest('/api/Settings/reset', {
      method: 'POST',
      body: { confirmReset: true }
    });
  },

  // ==========================================
  // COMMUNITY & PORTAL DATA
  // ==========================================
  getCommunities() {
    return apiRequest('/api/Community');
  },
  getCommunityById(id) {
    return apiRequest(`/api/Community/${encodeURIComponent(id)}`);
  },
  getAmenities(communityId) {
    return apiRequest('/api/Community/amenities', { params: { communityId } });
  },
  getAmenityBookings(propertyId) {
    return apiRequest('/api/Community/bookings', { params: { propertyId } });
  },
  getAnnouncements(propertyId) {
    return apiRequest('/api/Community/announcements', { params: { propertyId } });
  },
  createAnnouncement(payload) {
    return apiRequest('/api/Community/announcements', { method: 'POST', body: payload });
  },
  getResidents(propertyId) {
    return apiRequest(propertyId ? `/api/Property/${encodeURIComponent(propertyId)}/residents` : '/api/Property/residents');
  },
  getMaintenanceDues(propertyId) {
    return apiRequest(propertyId ? `/api/Property/${encodeURIComponent(propertyId)}/dues` : '/api/Property/dues');
  },
  getRegistrationRequests(propertyId) {
    return apiRequest(propertyId ? `/api/Property/${encodeURIComponent(propertyId)}/registrations` : '/api/Property/registrations');
  },

  // ==========================================
  // FILE UPLOAD
  // ==========================================
  uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest('/api/Upload', {
      method: 'POST',
      body: formData
    });
  }
};

export default adminApi;
