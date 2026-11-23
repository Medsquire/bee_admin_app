import apiClient from './client';

export const propertyApi = {
  // Properties CRUD
  getAll: (params = {}) => apiClient.get('property', params),
  getById: (id) => apiClient.get(`property/${id}`),
  getSummary: (propertyId = null) => apiClient.get('property/summary', { propertyId }),
  create: (propertyData) => apiClient.post('property', propertyData),
  update: (id, propertyData) => apiClient.put(`property/${id}`, propertyData),
  delete: (id) => apiClient.del(`property/${id}`),

  // Block management
  getBlocks: (propertyId) => apiClient.get(`property/${propertyId}/blocks`),
  createBlock: (propertyId, blockData) => apiClient.post(`property/${propertyId}/blocks`, blockData),
  updateBlock: (propertyId, blockId, blockData) => apiClient.put(`property/${propertyId}/blocks/${blockId}`, blockData),
  deleteBlock: (propertyId, blockId) => apiClient.del(`property/${propertyId}/blocks/${blockId}`),

  // Floor management
  getFloors: (propertyId, blockId) => apiClient.get(`property/${propertyId}/blocks/${blockId}/floors`),
  createFloor: (propertyId, blockId, floorData) => apiClient.post(`property/${propertyId}/blocks/${blockId}/floors`, floorData),
  deleteFloor: (propertyId, blockId, floorId) => apiClient.del(`property/${propertyId}/blocks/${blockId}/floors/${floorId}`),

  // Flat management
  getFlats: (propertyId, blockId, floorId) => apiClient.get(`property/${propertyId}/blocks/${blockId}/floors/${floorId}/flats`),
  createFlat: (propertyId, blockId, floorId, flatData) => apiClient.post(`property/${propertyId}/blocks/${blockId}/floors/${floorId}/flats`, flatData),
  updateFlatResident: (propertyId, blockId, floorId, flatNumber, residentData) =>
    apiClient.put(`property/${propertyId}/blocks/${blockId}/floors/${floorId}/flats/${flatNumber}/resident`, residentData),
  deleteFlat: (propertyId, blockId, floorId, flatNumber) =>
    apiClient.del(`property/${propertyId}/blocks/${blockId}/floors/${floorId}/flats/${flatNumber}`),

  // Property Documents
  getDocuments: (propertyId, category = null) => apiClient.get(`property/${propertyId}/documents`, { category }),
  addDocument: (propertyId, documentData) => apiClient.post(`property/${propertyId}/documents`, documentData),
  deleteDocument: (propertyId, documentId) => apiClient.del(`property/${propertyId}/documents/${documentId}`),

  // RWA Management
  getRwa: (propertyId) => apiClient.get(`property/${propertyId}/rwa`),
  saveRwa: (propertyId, rwaData) => apiClient.post(`property/${propertyId}/rwa`, rwaData),
  updateRwaStatus: (propertyId, status) => apiClient.patch(`property/${propertyId}/rwa/status`, { status }),
  addCommitteeMember: (propertyId, memberData) => apiClient.post(`property/${propertyId}/rwa/committee`, memberData),
  deleteCommitteeMember: (propertyId, memberId) => apiClient.del(`property/${propertyId}/rwa/committee/${memberId}`)
};

export default propertyApi;
