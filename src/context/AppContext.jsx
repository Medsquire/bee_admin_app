import React, { createContext, useContext, useState, useMemo, useEffect } from 'react';
import {
  INITIAL_APARTMENTS,
  INITIAL_AGENCIES,
  INITIAL_MAINTENANCE,
  INITIAL_ACTIVITIES,
  INITIAL_SECURITY_DEPLOYMENTS
} from '../data/initialData';
import {
  SERVICE_CATEGORIES,
  PROPERTY_TYPES,
  PROPERTY_STATUSES,
  PROPERTY_DOCUMENT_CATEGORIES,
  BUSINESS_TYPES,
  AGENT_TYPES,
  PREFERRED_CONTACT_METHODS,
  AGENCY_DOCUMENT_TYPES
} from '../data/constants';
import {
  STORAGE_KEYS,
  loadFromStorage,
  saveToStorage,
  resetAllStorage
} from '../utils/storage';

const AppContext = createContext(null);

// Helper to re-calculate apartment counters accurately
function recalculateApartmentCounters(aptList) {
  return aptList.map((apt) => {
    let totalFlats = 0;
    let occupiedFlats = 0;
    let vacantFlats = 0;
    let totalFloors = 0;

    (apt.blocks || []).forEach((block) => {
      let bOcc = 0;
      let bVac = 0;
      const floors = block.floors || [];
      totalFloors += floors.length;

      floors.forEach((floor) => {
        let fOcc = 0;
        let fVac = 0;
        (floor.flats || []).forEach((flat) => {
          if (flat.status === 'Occupied') {
            fOcc++;
          } else {
            fVac++;
          }
        });
        floor.occupiedFlats = fOcc;
        floor.vacantFlats = fVac;
        floor.totalFlats = fOcc + fVac;
        bOcc += fOcc;
        bVac += fVac;
      });

      block.occupiedFlats = bOcc;
      block.vacantFlats = bVac;
      block.flatsCount = bOcc + bVac;
      block.floorsCount = floors.length;
      totalFlats += block.flatsCount;
      occupiedFlats += bOcc;
      vacantFlats += bVac;
    });

    return {
      ...apt,
      totalBlocks: (apt.blocks || []).length,
      totalFloors: Math.max(totalFloors, apt.totalFloors || 0),
      totalFlats,
      occupiedFlats,
      vacantFlats
    };
  });
}

const DEFAULT_ADMIN = {
  id: 'usr-1',
  username: 'admin',
  name: 'Sarah Jenkins',
  role: 'Super Admin',
  initials: 'SJ',
  email: 'sarah.jenkins@beeproperty.com',
  phone: '+91 9876543210',
  title: 'Super Admin'
};

const DEFAULT_APP_PREFERENCES = {
  defaultRequestStatus: 'Pending Review',
  defaultRequestPriority: 'Normal',
  notificationEmail: true,
  notificationSms: true,
  notificationSlaBreach: true,
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12-Hour (AM/PM)',
  currency: 'INR (₹)',
  itemsPerPage: '10',
  autoRefreshInterval: '60s',
  autoAssignCompatibleAgency: false,
  defaultScheduledSlot: '09:00 - 12:00 (Morning Slot)'
};

function computeInitials(name) {
  return (
    (name || 'Admin')
      .split(' ')
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'AD'
  );
}

function normalizeUser(rawUser, fallbackEmail = '') {
  const user = rawUser || {};
  const name = user.name || DEFAULT_ADMIN.name;
  return {
    id: user.id || DEFAULT_ADMIN.id,
    username: user.username || 'admin',
    name,
    role: user.role || user.title || 'Super Admin',
    title: user.title || user.role || 'Super Admin',
    initials: user.initials || computeInitials(name),
    email: user.email || fallbackEmail || DEFAULT_ADMIN.email,
    phone: user.phone || DEFAULT_ADMIN.phone
  };
}

function normalizeFlat(flat) {
  return {
    ...flat,
    number: String(flat.number ?? flat.flatNumber ?? ''),
    status: flat.status || 'Vacant',
    residentType: flat.residentType || null,
    residentName: flat.residentName || null,
    phone: flat.phone || null,
    email: flat.email || null,
    activeMaintenance: Number(flat.activeMaintenance) || 0
  };
}

function normalizeFloor(floor) {
  const flats = Array.isArray(floor.flats) ? floor.flats.map(normalizeFlat) : [];
  const occupied = flats.length
    ? flats.filter((f) => f.status === 'Occupied').length
    : Number(floor.occupiedFlats) || 0;
  const vacant = flats.length
    ? flats.length - occupied
    : Number(floor.vacantFlats) || 0;
  return {
    ...floor,
    floorNumber: Number(floor.floorNumber) || 1,
    name: floor.name || `Floor ${floor.floorNumber || 1}`,
    flats,
    totalFlats: flats.length || Number(floor.totalFlats) || 0,
    occupiedFlats: occupied,
    vacantFlats: vacant,
    activeMaintenance: Number(floor.activeMaintenance) || 0
  };
}

function normalizeBlock(block) {
  const floors = Array.isArray(block.floors) ? block.floors.map(normalizeFloor) : [];
  const flatsCount = floors.length
    ? floors.reduce((sum, fl) => sum + (fl.totalFlats || 0), 0)
    : Number(block.flatsCount) || 0;
  const occupiedFlats = floors.length
    ? floors.reduce((sum, fl) => sum + (fl.occupiedFlats || 0), 0)
    : Number(block.occupiedFlats) || 0;
  const vacantFlats = floors.length
    ? floors.reduce((sum, fl) => sum + (fl.vacantFlats || 0), 0)
    : Number(block.vacantFlats) || 0;
  return {
    ...block,
    floors,
    floorsCount: floors.length || Number(block.floorsCount) || 0,
    flatsCount,
    occupiedFlats,
    vacantFlats,
    activeMaintenance: Number(block.activeMaintenance) || 0,
    assignedAgencies: Array.isArray(block.assignedAgencies) ? block.assignedAgencies : []
  };
}

function normalizePropertyDoc(doc) {
  const rawUrl = doc.rawFileUrl || doc.fileUrl || '';
  const resolvedUrl = resolveFileUrl(rawUrl);
  const derivedName = rawUrl ? rawUrl.split('/').pop() : '';
  return {
    ...doc,
    rawFileUrl: rawUrl,
    fileUrl: resolvedUrl,
    fileName:
      doc.fileName ||
      derivedName ||
      `${(doc.name || 'document').toLowerCase().replace(/\s+/g, '_')}.pdf`,
    uploadDate: doc.uploadDate || new Date().toISOString().split('T')[0],
    fileType: doc.fileType || 'application/pdf',
    fileSize: doc.fileSize || '—'
  };
}

function normalizeRwa(rwa, aptCode, aptName) {
  if (!rwa) return null;
  const defaultUsername = `rwa_${(aptCode || aptName || 'property')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;
  const committee = Array.isArray(rwa.committee) ? rwa.committee : [];
  return {
    ...rwa,
    status: rwa.status || 'Not Registered',
    committee,
    totalMembers: rwa.totalMembers || committee.length + 3,
    credentials: rwa.credentials || {
      username: rwa.username || defaultUsername,
      passwordHash: rwa.password || '$sha256$rwaDefault$protected',
      lastUpdated: rwa.regDate || new Date().toISOString().split('T')[0],
      authStatus: rwa.status === 'Active' ? 'Active' : 'Pending'
    }
  };
}

function normalizeProperty(apt, existingApt = null) {
  if (!apt) return null;
  const blocks = Array.isArray(apt.blocks)
    ? apt.blocks.map(normalizeBlock)
    : existingApt?.blocks || [];
  const documents = Array.isArray(apt.documents)
    ? apt.documents.map(normalizePropertyDoc)
    : existingApt?.documents || [];
  const rwa = apt.rwa !== undefined ? normalizeRwa(apt.rwa, apt.code, apt.name) : existingApt?.rwa || null;

  let totalFlats = Number(apt.totalFlats) || 0;
  let occupiedFlats = Number(apt.occupiedFlats) || 0;
  let vacantFlats = Number(apt.vacantFlats) || 0;
  let totalFloors = Number(apt.totalFloors) || 0;

  if (blocks.length > 0) {
    totalFloors = blocks.reduce((sum, b) => sum + (b.floorsCount || b.floors.length), 0);
    totalFlats = blocks.reduce((sum, b) => sum + (b.flatsCount || 0), 0);
    occupiedFlats = blocks.reduce((sum, b) => sum + (b.occupiedFlats || 0), 0);
    vacantFlats = blocks.reduce((sum, b) => sum + (b.vacantFlats || 0), 0);
  }

  return {
    ...existingApt,
    ...apt,
    image: resolveFileUrl(apt.image || existingApt?.image || '/Images/bee-community-master.jpg'),
    additionalImages: Array.isArray(apt.additionalImages)
      ? apt.additionalImages.map(resolveFileUrl)
      : existingApt?.additionalImages || [],
    features: Array.isArray(apt.features) ? apt.features : existingApt?.features || [],
    blocks,
    documents,
    rwa,
    totalBlocks: blocks.length || Number(apt.totalBlocks) || 0,
    totalFloors: Math.max(totalFloors, Number(apt.totalFloors) || 0),
    totalFlats,
    occupiedFlats,
    vacantFlats,
    activeMaintenance: Number(apt.activeMaintenance) || 0
  };
}

function normalizeAgency(ag, existingAg = null) {
  if (!ag) return null;
  const categories =
    Array.isArray(ag.categories) && ag.categories.length > 0
      ? ag.categories
      : ag.category
      ? [ag.category]
      : existingAg?.categories || [];

  const personnel = Array.isArray(ag.personnel)
    ? ag.personnel
    : existingAg?.personnel || [];

  const services = Array.isArray(ag.services)
    ? ag.services.map((s) => ({
        ...s,
        experienceYears: s.experienceYears ?? s.yearsOfExperience ?? 0
      }))
    : existingAg?.services || [];

  const documents = Array.isArray(ag.documents)
    ? ag.documents.map((d) => ({
        ...d,
        rawFileUrl: d.rawFileUrl || d.fileUrl || '',
        fileUrl: resolveFileUrl(d.fileUrl || '')
      }))
    : existingAg?.documents || [];

  const propertyAssignments = Array.isArray(ag.propertyAssignments)
    ? ag.propertyAssignments.map((pa) => ({
        ...pa,
        assignedBlocks: Array.isArray(pa.assignedBlocks) ? pa.assignedBlocks : [],
        assignedFacilitiesAreas: Array.isArray(pa.assignedFacilitiesAreas)
          ? pa.assignedFacilitiesAreas
          : [],
        requestedServices: Array.isArray(pa.requestedServices) ? pa.requestedServices : [],
        approvedServices: Array.isArray(pa.approvedServices) ? pa.approvedServices : [],
        approvedBlocks: Array.isArray(pa.approvedBlocks) ? pa.approvedBlocks : [],
        supportingDocs: Array.isArray(pa.supportingDocs) ? pa.supportingDocs : []
      }))
    : existingAg?.propertyAssignments || [];

  const assignments = Array.isArray(ag.assignments)
    ? ag.assignments
    : existingAg?.assignments || [];

  const approvalHistory = Array.isArray(ag.approvalHistory)
    ? ag.approvalHistory
    : existingAg?.approvalHistory || [];

  const defaultUsername = `partner_${(ag.code || ag.name || 'agency')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;

  return {
    ...existingAg,
    ...ag,
    categories,
    category: ag.category || categories[0] || 'Facility Management',
    logoText:
      ag.logoText ||
      (ag.name || 'AG')
        .split(' ')
        .map((w) => w[0])
        .slice(0, 4)
        .join('')
        .toUpperCase(),
    personnel,
    services,
    documents,
    propertyAssignments,
    assignments,
    approvalHistory,
    credentials: ag.credentials || existingAg?.credentials || {
      username: defaultUsername,
      passwordHash: '$sha256$partnerDefault$protected',
      lastUpdated: ag.submissionDate || new Date().toISOString().split('T')[0],
      authStatus: 'Active'
    }
  };
}

function normalizeMaintenance(ticket, existingTicket = null) {
  if (!ticket) return null;
  return {
    ...existingTicket,
    ...ticket,
    apartmentName: ticket.apartmentName || existingTicket?.apartmentName || '',
    assignedPersonnel: Array.isArray(ticket.assignedPersonnel)
      ? ticket.assignedPersonnel
      : existingTicket?.assignedPersonnel || [],
    adminFeedback: Array.isArray(ticket.adminFeedback)
      ? ticket.adminFeedback
      : existingTicket?.adminFeedback || [],
    scope:
      ticket.scope ||
      existingTicket?.scope ||
      (ticket.flatNumber ? 'Flat' : ticket.blockId ? 'Block' : 'Common Area'),
    reportedBy: ticket.reportedBy || existingTicket?.reportedBy || 'Facility Team'
  };
}

function normalizeServiceCategory(cat) {
  const isSeededId = /^cat-(?:[1-9]|1\d|2[0-3])$/i.test(cat.id || '');
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description || '',
    status: cat.status || 'Active',
    isPredefined: Boolean(cat.isPredefined ?? isSeededId)
  };
}

function parsePreferencesFromApi(prefDto) {
  if (!prefDto) return DEFAULT_APP_PREFERENCES;
  let parsedExtra = {};
  if (prefDto.preferencesJson) {
    try {
      parsedExtra = JSON.parse(prefDto.preferencesJson) || {};
    } catch {
      parsedExtra = {};
    }
  }
  return {
    ...DEFAULT_APP_PREFERENCES,
    ...parsedExtra,
    notificationEmail:
      prefDto.emailNotifications !== undefined
        ? Boolean(prefDto.emailNotifications)
        : parsedExtra.notificationEmail ?? DEFAULT_APP_PREFERENCES.notificationEmail,
    autoAssignCompatibleAgency:
      prefDto.autoAssignCompatibleAgency !== undefined
        ? Boolean(prefDto.autoAssignCompatibleAgency)
        : DEFAULT_APP_PREFERENCES.autoAssignCompatibleAgency,
    defaultScheduledSlot:
      prefDto.defaultScheduledSlot || DEFAULT_APP_PREFERENCES.defaultScheduledSlot
  };
}

export function AppProvider({ children }) {
  const [apartments, setApartments] = useState([]);
  const [agencies, setAgencies] = useState([]);
  const [maintenanceRequests, setMaintenanceRequests] = useState([]);
  const [activities, setActivities] = useState([]);
  const [securityDeployments, setSecurityDeployments] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [dashboardCharts, setDashboardCharts] = useState(null);
  const [pendingApprovals, setPendingApprovals] = useState({
    pendingRegistrations: [],
    pendingPropertyAssignments: []
  });
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      return (
        sessionStorage.getItem('bee_admin_auth') === 'true' &&
        Boolean(getAuthToken())
      );
    } catch {
      return false;
    }
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = sessionStorage.getItem('bee_admin_user');
      return stored ? normalizeUser(JSON.parse(stored)) : DEFAULT_ADMIN;
    } catch {
      return DEFAULT_ADMIN;
    }
  });

  // Service Categories State (hydrated from SQL /api/Settings/categories)
  const [serviceCategories, setServiceCategories] = useState([]);

  const [addServiceCategoryModal, setAddServiceCategoryModal] = useState({
    isOpen: false,
    onCategoryAdded: null
  });

  // Master Lookups / Configuration Options (hydrated from SQL /api/Settings/lookups)
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [propertyStatuses, setPropertyStatuses] = useState([]);
  const [propertyDocumentCategories, setPropertyDocumentCategories] = useState([]);
  const [agencyBusinessTypes, setAgencyBusinessTypes] = useState([]);
  const [agencyAgentTypes, setAgencyAgentTypes] = useState([]);
  const [agencyContactMethods, setAgencyContactMethods] = useState([]);
  const [agencyDocumentTypes, setAgencyDocumentTypes] = useState([]);
  const [registrationStatuses, setRegistrationStatuses] = useState([]);
  const [assignmentTypes, setAssignmentTypes] = useState([]);
  const [assignmentStatuses, setAssignmentStatuses] = useState([]);
  const [approvalDecisions, setApprovalDecisions] = useState([]);

  // Application Preferences
  const [appPreferences, setAppPreferences] = useState(DEFAULT_APP_PREFERENCES);

  // Theme State (UI preference kept in localStorage)
  const [theme, setThemeState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.THEME);
      if (stored === 'dark' || stored === 'light') return stored;
    } catch {
      // ignore
    }
    return 'light';
  });

  const setTheme = (newTheme) => {
    const validTheme = newTheme === 'dark' ? 'dark' : 'light';
    setThemeState(validTheme);
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, validTheme);
      document.documentElement.setAttribute('data-theme', validTheme);
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  useEffect(() => {
    try {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Navigation State
  const [activePage, setActivePage] = useState('dashboard');
  const [selectedApartmentId, setSelectedApartmentId] = useState(null);
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [selectedFloorId, setSelectedFloorId] = useState(null);
  const [selectedFlatNumber, setSelectedFlatNumber] = useState(null);
  const [propertyActiveTab, setPropertyActiveTab] = useState('blocks');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Global Search State
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  // Modals State
  const [propertyFormModal, setPropertyFormModal] = useState({
    isOpen: false,
    mode: 'create',
    propertyId: null
  });
  const [propertyDocumentsModal, setPropertyDocumentsModal] = useState({
    isOpen: false,
    propertyId: null
  });
  const [addBlockModal, setAddBlockModal] = useState({
    isOpen: false,
    apartmentId: null
  });
  const [editBlockModal, setEditBlockModal] = useState({
    isOpen: false,
    apartmentId: null,
    block: null
  });
  const [addFloorModal, setAddFloorModal] = useState({
    isOpen: false,
    apartmentId: null,
    blockId: null
  });
  const [addFlatModal, setAddFlatModal] = useState({
    isOpen: false,
    apartmentId: null,
    blockId: null,
    floorId: null
  });
  const [agencyOnboardingModal, setAgencyOnboardingModal] = useState({
    isOpen: false,
    mode: 'create',
    agencyId: null
  });
  const [propertyAssignmentModal, setPropertyAssignmentModal] = useState({
    isOpen: false,
    agencyId: null
  });
  const [registrationReviewModal, setRegistrationReviewModal] = useState({
    isOpen: false,
    agencyId: null
  });
  const [assignmentApprovalModal, setAssignmentApprovalModal] = useState({
    isOpen: false,
    agencyId: null,
    assignmentId: null
  });
  const [personnelModal, setPersonnelModal] = useState({
    isOpen: false,
    agencyId: null,
    personnel: null
  });
  const [rwaModalApartmentId, setRwaModalApartmentId] = useState(null);
  const [agencyAllocationRequest, setAgencyAllocationRequest] = useState(null);
  const [securityAllocationModalOpen, setSecurityAllocationModalOpen] = useState(false);
  const [flatDetailModalData, setFlatDetailModalData] = useState(null);
  const [maintenanceDetailModalRequest, setMaintenanceDetailModalRequest] = useState(null);
  const [agencyDetailModalId, setAgencyDetailModalId] = useState(null);
  const [newMaintenanceModalApartmentId, setNewMaintenanceModalApartmentId] = useState(null);

  // Toasts Notification State
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // ==========================================
  // LIVE HYDRATION HELPERS
  // ==========================================

  const refreshDashboardAndActivities = useCallback(async () => {
    try {
      const [metricsRes, chartsRes, approvalsRes, activitiesRes] = await Promise.allSettled([
        adminApi.getDashboardMetrics(),
        adminApi.getDashboardCharts(),
        adminApi.getPendingApprovals(),
        adminApi.getActivities({ limit: 50 })
      ]);
      if (metricsRes.status === 'fulfilled' && metricsRes.value) {
        setDashboardMetrics(metricsRes.value);
      }
      if (chartsRes.status === 'fulfilled' && chartsRes.value) {
        setDashboardCharts(chartsRes.value);
      }
      if (approvalsRes.status === 'fulfilled' && approvalsRes.value) {
        setPendingApprovals(approvalsRes.value);
      }
      if (activitiesRes.status === 'fulfilled' && Array.isArray(activitiesRes.value)) {
        setActivities(activitiesRes.value);
      }
    } catch {
      // background refresh best-effort
    }
  }, []);

  const hydratePropertyDetail = useCallback(async (propertyId) => {
    if (!propertyId) return null;
    try {
      const detail = await adminApi.getPropertyById(propertyId);
      if (!detail) return null;
      const normalized = normalizeProperty(detail);
      setApartments((prev) => {
        const exists = prev.some((a) => a.id === propertyId);
        if (exists) {
          return prev.map((a) => (a.id === propertyId ? normalizeProperty(detail, a) : a));
        }
        return [normalized, ...prev];
      });
      return normalized;
    } catch {
      return null;
    }
  }, []);

  const hydrateAgencyDetail = useCallback(async (agencyId) => {
    if (!agencyId) return null;
    try {
      const detail = await adminApi.getAgencyById(agencyId);
      if (!detail) return null;
      const normalized = normalizeAgency(detail);
      setAgencies((prev) => {
        const exists = prev.some((a) => a.id === agencyId);
        if (exists) {
          return prev.map((a) => (a.id === agencyId ? normalizeAgency(detail, a) : a));
        }
        return [normalized, ...prev];
      });
      return normalized;
    } catch {
      return null;
    }
  }, []);

  const hydrateMaintenanceDetail = useCallback(async (ticketId) => {
    if (!ticketId) return null;
    try {
      const detail = await adminApi.getMaintenanceTicketById(ticketId);
      if (!detail) return null;
      const normalized = normalizeMaintenance(detail);
      setMaintenanceRequests((prev) => {
        const exists = prev.some((m) => m.id === ticketId);
        if (exists) {
          return prev.map((m) => (m.id === ticketId ? normalizeMaintenance(detail, m) : m));
        }
        return [normalized, ...prev];
      });
      setMaintenanceDetailModalRequest((prev) =>
        prev && prev.id === ticketId ? normalizeMaintenance(detail, prev) : prev
      );
      return normalized;
    } catch {
      return null;
    }
  }, []);

  const applyLookups = useCallback((lookups) => {
    if (!lookups) return;
    if (Array.isArray(lookups.propertyTypes) && lookups.propertyTypes.length > 0) {
      setPropertyTypes(lookups.propertyTypes);
    }
    if (Array.isArray(lookups.propertyStatuses) && lookups.propertyStatuses.length > 0) {
      setPropertyStatuses(lookups.propertyStatuses);
    }
    if (
      Array.isArray(lookups.propertyDocumentCategories) &&
      lookups.propertyDocumentCategories.length > 0
    ) {
      setPropertyDocumentCategories(lookups.propertyDocumentCategories);
    }
    if (Array.isArray(lookups.businessTypes) && lookups.businessTypes.length > 0) {
      setAgencyBusinessTypes(lookups.businessTypes);
    }
    if (Array.isArray(lookups.agentTypes) && lookups.agentTypes.length > 0) {
      setAgencyAgentTypes(lookups.agentTypes);
    }
    if (
      Array.isArray(lookups.preferredContactMethods) &&
      lookups.preferredContactMethods.length > 0
    ) {
      setAgencyContactMethods(lookups.preferredContactMethods);
    }
    if (Array.isArray(lookups.agencyDocumentTypes) && lookups.agencyDocumentTypes.length > 0) {
      setAgencyDocumentTypes(lookups.agencyDocumentTypes);
    }
    if (Array.isArray(lookups.registrationStatuses) && lookups.registrationStatuses.length > 0) {
      setRegistrationStatuses(lookups.registrationStatuses);
    }
    if (Array.isArray(lookups.assignmentTypes) && lookups.assignmentTypes.length > 0) {
      setAssignmentTypes(lookups.assignmentTypes);
    }
    if (Array.isArray(lookups.assignmentStatuses) && lookups.assignmentStatuses.length > 0) {
      setAssignmentStatuses(lookups.assignmentStatuses);
    }
    if (Array.isArray(lookups.approvalDecisions) && lookups.approvalDecisions.length > 0) {
      setApprovalDecisions(lookups.approvalDecisions);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [
        propsRes,
        agenciesRes,
        maintRes,
        activitiesRes,
        securityRes,
        categoriesRes,
        lookupsRes,
        prefsRes,
        metricsRes,
        chartsRes,
        approvalsRes
      ] = await Promise.allSettled([
        adminApi.getProperties(),
        adminApi.getAgencies(),
        adminApi.getMaintenanceTickets({ pageSize: 100 }),
        adminApi.getActivities({ limit: 50 }),
        adminApi.getSecurityDeployments(),
        adminApi.getServiceCategories(),
        adminApi.getLookups(),
        adminApi.getPreferences(),
        adminApi.getDashboardMetrics(),
        adminApi.getDashboardCharts(),
        adminApi.getPendingApprovals()
      ]);

      // 1. Properties + full hierarchy hydration via /api/Property/{id}
      if (propsRes.status === 'fulfilled' && Array.isArray(propsRes.value)) {
        const list = propsRes.value;
        const details = await Promise.allSettled(
          list.map((p) => adminApi.getPropertyById(p.id))
        );
        const hydratedProps = list.map((p, idx) => {
          const d = details[idx];
          if (d?.status === 'fulfilled' && d.value) {
            return normalizeProperty(d.value, p);
          }
          return normalizeProperty(p);
        });
        setApartments(hydratedProps);
      }

      // 2. Agencies + full detail hydration via /api/Agency/{id}
      if (agenciesRes.status === 'fulfilled' && Array.isArray(agenciesRes.value)) {
        const list = agenciesRes.value;
        const details = await Promise.allSettled(
          list.map((ag) => adminApi.getAgencyById(ag.id))
        );
        const hydratedAgencies = list.map((ag, idx) => {
          const d = details[idx];
          if (d?.status === 'fulfilled' && d.value) {
            return normalizeAgency(d.value, ag);
          }
          return normalizeAgency(ag);
        });
        setAgencies(hydratedAgencies);
      }

      // 3. Maintenance tickets (from paged result data.items + detail feedback hydration)
      if (maintRes.status === 'fulfilled' && maintRes.value) {
        const items = Array.isArray(maintRes.value.items)
          ? maintRes.value.items
          : Array.isArray(maintRes.value)
          ? maintRes.value
          : [];
        const details = await Promise.allSettled(
          items.map((item) => adminApi.getMaintenanceTicketById(item.id))
        );
        const hydratedTickets = items.map((item, idx) => {
          const d = details[idx];
          if (d?.status === 'fulfilled' && d.value) {
            return normalizeMaintenance(d.value, item);
          }
          return normalizeMaintenance(item);
        });
        setMaintenanceRequests(hydratedTickets);
      }

      // 4. Activities
      if (activitiesRes.status === 'fulfilled' && Array.isArray(activitiesRes.value)) {
        setActivities(activitiesRes.value);
      }

      // 5. Security Deployments
      if (securityRes.status === 'fulfilled' && Array.isArray(securityRes.value)) {
        setSecurityDeployments(securityRes.value);
      }

      // 6. Service Categories
      if (categoriesRes.status === 'fulfilled' && Array.isArray(categoriesRes.value)) {
        setServiceCategories(categoriesRes.value.map(normalizeServiceCategory));
      }

      // 7. Lookups
      if (lookupsRes.status === 'fulfilled' && lookupsRes.value) {
        applyLookups(lookupsRes.value);
      }

      // 8. Preferences
      if (prefsRes.status === 'fulfilled' && prefsRes.value) {
        setAppPreferences(parsePreferencesFromApi(prefsRes.value));
      }

      // 9. Dashboard metrics / charts / pending approvals
      if (metricsRes.status === 'fulfilled' && metricsRes.value) {
        setDashboardMetrics(metricsRes.value);
      }
      if (chartsRes.status === 'fulfilled' && chartsRes.value) {
        setDashboardCharts(chartsRes.value);
      }
      if (approvalsRes.status === 'fulfilled' && approvalsRes.value) {
        setPendingApprovals(approvalsRes.value);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load workspace data from server.', 'error');
    } finally {
      setIsLoadingData(false);
    }
  }, [addToast, applyLookups]);

  // Restore session & hydrate live data on mount
  useEffect(() => {
    const token = getAuthToken();
    const isAuthStored = sessionStorage.getItem('bee_admin_auth') === 'true';
    if (!token || !isAuthStored) return;

    let cancelled = false;
    (async () => {
      try {
        const me = await adminApi.getMe();
        if (cancelled) return;
        if (me) {
          const normalized = normalizeUser(me);
          setCurrentUser(normalized);
          sessionStorage.setItem('bee_admin_user', JSON.stringify(normalized));
        }
        await loadInitialData();
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          clearAuthToken();
          sessionStorage.removeItem('bee_admin_auth');
          sessionStorage.removeItem('bee_admin_user');
          setIsAuthenticated(false);
        } else {
          await loadInitialData();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadInitialData]);

  // Lazy refresh detail whenever a detail view or modal opens
  useEffect(() => {
    if (isAuthenticated && selectedApartmentId) {
      hydratePropertyDetail(selectedApartmentId);
    }
  }, [isAuthenticated, selectedApartmentId, hydratePropertyDetail]);

  useEffect(() => {
    if (isAuthenticated && propertyFormModal.isOpen && propertyFormModal.mode === 'edit' && propertyFormModal.propertyId) {
      hydratePropertyDetail(propertyFormModal.propertyId);
    }
  }, [isAuthenticated, propertyFormModal.isOpen, propertyFormModal.mode, propertyFormModal.propertyId, hydratePropertyDetail]);

  useEffect(() => {
    if (isAuthenticated && propertyDocumentsModal.isOpen && propertyDocumentsModal.propertyId) {
      hydratePropertyDetail(propertyDocumentsModal.propertyId);
    }
  }, [isAuthenticated, propertyDocumentsModal.isOpen, propertyDocumentsModal.propertyId, hydratePropertyDetail]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.SECURITY, securityDeployments);
  }, [securityDeployments]);

  // Authentication State strictly adhering to Requirement 3
  const DEFAULT_ADMIN = {
    name: 'Sarah Jenkins',
    role: 'Super Admin',
    initials: 'SJ',
    email: 'sarah.jenkins@beeproperty.com',
    phone: '+91 9876543210',
    title: 'Super Admin'
  };

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return sessionStorage.getItem('bee_admin_auth') === 'true';
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = sessionStorage.getItem('bee_admin_user');
      return stored ? JSON.parse(stored) : DEFAULT_ADMIN;
    } catch {
      return DEFAULT_ADMIN;
    }
  });

  const login = (username, password) => {
    const trimmedUser = (username || '').trim();
    const trimmedPass = (password || '').trim();

    if (!trimmedUser) {
      return { success: false, error: 'Please enter your admin username or email address.' };
    }
    if (!trimmedPass) {
      return { success: false, error: 'Please enter your admin password.' };
    }

    // Try real backend Web API authentication first
    try {
      const authData = await authApi.login({ username: trimmedUser, password: trimmedPass });
      if (authData && authData.user) {
        const adminData = {
          name: authData.user.name || 'Super Admin',
          role: authData.user.role || 'Super Admin',
          initials: authData.user.initials || 'SA',
          email: authData.user.email || trimmedUser,
          phone: authData.user.phone || '+91 9876543210',
          title: authData.user.title || 'Super Admin'
        };
        sessionStorage.setItem('bee_admin_auth', 'true');
        sessionStorage.setItem('bee_admin_user', JSON.stringify(adminData));
        setCurrentUser(adminData);
        setIsAuthenticated(true);
        setActivePage('dashboard');
        setIsApiConnected(true);
        refreshData();
        addToast(`Welcome back, ${adminData.name}. Authenticated via Bee Web API.`);
        return { success: true };
      }
    } catch (apiErr) {
      console.warn('[AppContext] Backend login attempt:', apiErr.message);
      if (apiErr.status === 401) {
        return { success: false, error: apiErr.message || 'Invalid username or password.' };
      }
    }

    try {
      const authRes = await adminApi.login({ username: trimmedUser, password: trimmedPass });
      const token = authRes?.token || authRes?.user?.token;
      if (!token) {
        return {
          success: false,
          error: authRes?.message || 'Authentication failed. No session token returned.'
        };
      }

      setAuthToken(token);
      const userObj = normalizeUser(
        authRes?.user,
        trimmedUser.includes('@') ? trimmedUser : ''
      );
      sessionStorage.setItem('bee_admin_auth', 'true');
      sessionStorage.setItem('bee_admin_user', JSON.stringify(userObj));
      setCurrentUser(userObj);
      setIsAuthenticated(true);
      setActivePage('dashboard');
      addToast('Welcome back, Sarah Jenkins. Authenticated as Super Admin.');
      return { success: true };
    }

      await loadInitialData();
      return { success: true, user: userObj };
    } catch (err) {
      clearAuthToken();
      sessionStorage.removeItem('bee_admin_auth');
      return {
        success: false,
        error: err.message || 'Invalid credentials. Please verify your admin username and password.'
      };
    }
  };

  const logout = () => {
    clearAuthToken();
    sessionStorage.removeItem('bee_admin_auth');
    sessionStorage.removeItem('bee_admin_user');
    setIsAuthenticated(false);
    setCurrentUser(DEFAULT_ADMIN);
    setApartments([]);
    setAgencies([]);
    setMaintenanceRequests([]);
    setActivities([]);
    setSecurityDeployments([]);
    setDashboardMetrics(null);
    setDashboardCharts(null);
    setPendingApprovals({ pendingRegistrations: [], pendingPropertyAssignments: [] });
    setSelectedApartmentId(null);
    setSelectedBlockId(null);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
    setActivePage('dashboard');
    addToast('You have been signed out successfully.', 'info');
  };

  // ==========================================
  // SERVICE CATEGORIES ACTIONS
  // ==========================================

  const addServiceCategory = async ({ name, description = '', status = 'Active' }) => {
    const trimmed = (name || '').trim();
    if (!trimmed) {
      addToast('Service category name is required.', 'warning');
      return null;
    }
    const existing = serviceCategories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      addToast(`Service category "${trimmed}" already exists.`, 'warning');
      return existing;
    }
    const newCat = {
      id: `sc-${Date.now()}`,
      name: trimmed,
      description: description.trim(),
      status: status || 'Active',
      isPredefined: false
    };
    setServiceCategories((prev) => [...prev, newCat]);
    addToast(`Service category "${trimmed}" created successfully.`);
    return newCat;
  };

  const allCategoryNames = useMemo(() => {
    return serviceCategories
      .filter((c) => c.status === 'Active')
      .map((c) => c.name);
  }, [serviceCategories]);

  const updateServiceCategory = (id, updatedFields) => {
    setServiceCategories((prev) =>
      prev.map((cat) => {
        if (cat.id === id) {
          return {
            ...cat,
            ...updatedFields,
            name: updatedFields.name !== undefined ? updatedFields.name.trim() : cat.name,
            description: updatedFields.description !== undefined ? updatedFields.description.trim() : cat.description,
            status: updatedFields.status !== undefined ? updatedFields.status : cat.status
          };
        }
        return cat;
      })
    );
    addToast('Service category updated successfully.');
  };

  const toggleServiceCategoryStatus = (id) => {
    setServiceCategories((prev) =>
      prev.map((cat) => {
        if (cat.id === id) {
          const nextStatus = cat.status === 'Active' ? 'Inactive' : 'Active';
          addToast(`Service category "${cat.name}" is now ${nextStatus}.`);
          return { ...cat, status: nextStatus };
        }
        return cat;
      })
    );
  };

  const deleteServiceCategory = async (id) => {
    const target = serviceCategories.find((c) => c.id === id);
    if (!target) return false;
    if (target.isPredefined) {
      addToast(
        'Predefined system service categories cannot be deleted. You can deactivate it instead.',
        'warning'
      );
      return false;
    }
    setServiceCategories((prev) => prev.filter((c) => c.id !== id));
    addToast(`Service category "${target.name}" removed.`);
  };

  const [addServiceCategoryModal, setAddServiceCategoryModal] = useState({
    isOpen: false,
    onCategoryAdded: null
  });

  // ==========================================
  // MASTER LOOKUPS CONFIGURATION ACTIONS
  // ==========================================

  const syncLookupGroup = async (group, nextValues, setter, successMsg) => {
    try {
      const res = await adminApi.updateLookupGroup(group, nextValues);
      if (res) {
        applyLookups(res);
      } else {
        setter(nextValues);
      }
      if (successMsg) addToast(successMsg);
      return true;
    } catch (err) {
      addToast(err.message || `Failed to update ${group}.`, 'error');
      return false;
    }
  };

  const addPropertyType = async (type) => {
    const trimmed = (type || '').trim();
    if (!trimmed) {
      addToast('Property type name is required.', 'warning');
      return false;
    }
    if (propertyTypes.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Property type "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'PropertyTypes',
      [...propertyTypes, trimmed],
      setPropertyTypes,
      `Property type "${trimmed}" added successfully.`
    );
  };

  const updatePropertyType = async (oldType, updatedType) => {
    const trimmed = (updatedType || '').trim();
    if (!trimmed) return false;
    return syncLookupGroup(
      'PropertyTypes',
      propertyTypes.map((t) => (t === oldType ? trimmed : t)),
      setPropertyTypes,
      `Property type updated to "${trimmed}".`
    );
  };

  const deletePropertyType = async (type) => {
    if (propertyTypes.length <= 1) {
      addToast('At least one property type must remain configured.', 'warning');
      return false;
    }
    return syncLookupGroup(
      'PropertyTypes',
      propertyTypes.filter((t) => t !== type),
      setPropertyTypes,
      `Property type "${type}" removed.`
    );
  };

  const addPropertyStatus = async (status) => {
    const trimmed = (status || '').trim();
    if (!trimmed) return false;
    if (propertyStatuses.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Status "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'PropertyStatuses',
      [...propertyStatuses, trimmed],
      setPropertyStatuses,
      `Property status "${trimmed}" added.`
    );
  };

  const updatePropertyStatus = async (oldStatus, updatedStatus) => {
    const trimmed = (updatedStatus || '').trim();
    if (!trimmed) return false;
    return syncLookupGroup(
      'PropertyStatuses',
      propertyStatuses.map((s) => (s === oldStatus ? trimmed : s)),
      setPropertyStatuses,
      `Property status updated to "${trimmed}".`
    );
  };

  const addPropertyDocumentCategory = async (cat) => {
    const trimmed = (cat || '').trim();
    if (!trimmed) return false;
    if (propertyDocumentCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Document category "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'PropertyDocumentCategories',
      [...propertyDocumentCategories, trimmed],
      setPropertyDocumentCategories,
      `Document category "${trimmed}" added.`
    );
  };

  const addAgencyBusinessType = async (type) => {
    const trimmed = (type || '').trim();
    if (!trimmed) return false;
    if (agencyBusinessTypes.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Business type "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'BusinessTypes',
      [...agencyBusinessTypes, trimmed],
      setAgencyBusinessTypes,
      `Business type "${trimmed}" added.`
    );
  };

  const updateAgencyBusinessType = async (oldType, updatedType) => {
    const trimmed = (updatedType || '').trim();
    if (!trimmed) return false;
    return syncLookupGroup(
      'BusinessTypes',
      agencyBusinessTypes.map((t) => (t === oldType ? trimmed : t)),
      setAgencyBusinessTypes,
      `Business type updated to "${trimmed}".`
    );
  };

  const addAgencyAgentType = async (type) => {
    const trimmed = (type || '').trim();
    if (!trimmed) return false;
    if (agencyAgentTypes.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Agent designation "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'AgentTypes',
      [...agencyAgentTypes, trimmed],
      setAgencyAgentTypes,
      `Agent designation "${trimmed}" added.`
    );
  };

  const addAgencyContactMethod = async (method) => {
    const trimmed = (method || '').trim();
    if (!trimmed) return false;
    if (agencyContactMethods.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Contact method "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'PreferredContactMethods',
      [...agencyContactMethods, trimmed],
      setAgencyContactMethods,
      `Contact method "${trimmed}" added.`
    );
  };

  const addAgencyDocumentType = async (docType) => {
    const trimmed = (docType || '').trim();
    if (!trimmed) return false;
    if (agencyDocumentTypes.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Document type "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'AgencyDocumentTypes',
      [...agencyDocumentTypes, trimmed],
      setAgencyDocumentTypes,
      `Document type "${trimmed}" added.`
    );
  };

  // Admin Profile & Account Management
  const updateAdminProfile = ({ name, email, role, phone, title }) => {
    const trimmedName = (name || currentUser.name).trim();
    const trimmedEmail = (email || currentUser.email).trim();
    const initials = trimmedName
      .split(' ')
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'SJ';

    const updated = {
      ...currentUser,
      name: trimmedName,
      email: trimmedEmail,
      initials,
      role: (role || currentUser.role || 'Super Admin').trim(),
      phone: (phone || currentUser.phone || '+91 9876543210').trim(),
      title: (title || currentUser.title || 'Super Admin').trim()
    };
    setCurrentUser(updated);
    sessionStorage.setItem('bee_admin_user', JSON.stringify(updated));
    addToast('Admin profile details updated successfully.');
    return true;
  };

  const changeAdminPassword = async ({ currentPassword, newPassword, confirmPassword }) => {
    if (!currentPassword) {
      addToast('Please enter your current password.', 'warning');
      return false;
    }
    if (!newPassword || newPassword.length < 6) {
      addToast('New password must be at least 6 characters long.', 'warning');
      return false;
    }
    if (newPassword !== confirmPassword) {
      addToast('New passwords do not match. Please verify.', 'warning');
      return false;
    }
    sessionStorage.setItem('bee_admin_custom_password', newPassword);
    addToast('Admin password changed successfully.');
    return true;
  };

  // Application Preferences
  const DEFAULT_APP_PREFERENCES = {
    defaultRequestStatus: 'Pending Review',
    defaultRequestPriority: 'Normal',
    notificationEmail: true,
    notificationSms: true,
    notificationSlaBreach: true,
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12-Hour (AM/PM)',
    currency: 'INR (₹)',
    itemsPerPage: '10',
    autoRefreshInterval: '60s'
  };

  const [appPreferences, setAppPreferences] = useState(() => {
    return loadFromStorage(STORAGE_KEYS.APP_PREFERENCES, DEFAULT_APP_PREFERENCES);
  });

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.APP_PREFERENCES, appPreferences);
  }, [appPreferences]);

  const updateAppPreferences = (newPrefs) => {
    setAppPreferences((prev) => ({ ...prev, ...newPrefs }));
    addToast('Application preferences saved.');
  };

  // Theme State (Dark / Light Mode)
  const [theme, setThemeState] = useState(() => {
    try {
      const saved = await adminApi.updatePreferences({
        theme: merged.theme || theme,
        emailNotifications: Boolean(merged.notificationEmail),
        autoAssignCompatibleAgency: Boolean(merged.autoAssignCompatibleAgency),
        defaultScheduledSlot:
          merged.defaultScheduledSlot || DEFAULT_APP_PREFERENCES.defaultScheduledSlot,
        preferencesJson: JSON.stringify(merged)
      });
      setAppPreferences(saved ? parsePreferencesFromApi(saved) : merged);
      addToast('Application preferences saved.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to save application preferences.', 'error');
      return false;
    }
  };

  // ==========================================
  // NAVIGATION ACTIONS
  // ==========================================

  const navigateTo = (page, options = {}) => {
    setActivePage(page);
    setIsMobileSidebarOpen(false);

    if (page === 'properties') {
      if (options.apartmentId) {
        setSelectedApartmentId(options.apartmentId);
        setSelectedBlockId(options.blockId || null);
        setSelectedFloorId(options.floorId || null);
        setSelectedFlatNumber(options.flatNumber || null);
        if (options.tab) {
          setPropertyActiveTab(options.tab);
        }
      }
    }
  };

  const selectApartment = (aptId) => {
    setSelectedApartmentId(aptId);
    setSelectedBlockId(null);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
    setPropertyActiveTab('blocks');
  };

  const selectBlock = (blockId) => {
    setSelectedBlockId(blockId);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
  };

  const selectFloor = (floorId) => {
    setSelectedFloorId(floorId);
    setSelectedFlatNumber(null);
  };

  const selectFlat = (apartment, block, floor, flat) => {
    setFlatDetailModalData({ apartment, block, floor, flat });
  };

  const clearPropertySelection = (level) => {
    if (level === 'all') {
      setSelectedApartmentId(null);
      setSelectedBlockId(null);
      setSelectedFloorId(null);
      setSelectedFlatNumber(null);
    } else if (level === 'apartment') {
      setSelectedBlockId(null);
      setSelectedFloorId(null);
      setSelectedFlatNumber(null);
    } else if (level === 'block') {
      setSelectedFloorId(null);
      setSelectedFlatNumber(null);
    }
  };

  // ==========================================
  // PROPERTY CRUD & STRUCTURE ACTIONS
  // ==========================================

  const buildPropertyCommandPayload = (data) => {
    const code = data.code || `BR-${Math.floor(100 + Math.random() * 900)}`;
    const blocks = (data.blocks || []).map((b) => ({
      ...b,
      code: b.code || `Block-${(b.name || 'A').split(' ')[0]}`,
      wing: b.wing || '',
      elevators: Number(b.elevators) || 2,
      powerBackup: b.powerBackup || '100% DG Backed',
      security: b.security || 'Biometric + CCTV',
      floorsCount: Number(b.floorsCount) || (b.floors?.length || 0),
      flatsCount: Number(b.flatsCount) || 0,
      occupiedFlats: Number(b.occupiedFlats) || 0,
      vacantFlats: Number(b.vacantFlats) || 0,
      activeMaintenance: Number(b.activeMaintenance) || 0,
      status: b.status || 'Operational',
      floors: (b.floors || []).map((fl) => ({
        ...fl,
        floorNumber: Number(fl.floorNumber) || 1,
        totalFlats: Number(fl.totalFlats) || (fl.flats?.length || 0),
        occupiedFlats: Number(fl.occupiedFlats) || 0,
        vacantFlats: Number(fl.vacantFlats) || 0,
        activeMaintenance: Number(fl.activeMaintenance) || 0,
        flats: (fl.flats || []).map((f) => ({
          ...f,
          number: String(f.number),
          status: f.status || 'Vacant',
          activeMaintenance: Number(f.activeMaintenance) || 0
        }))
      }))
    }));

    const documents = (data.documents || []).map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      fileUrl: d.rawFileUrl || d.fileUrl || '',
      fileType: d.fileType || 'application/pdf',
      fileSize: d.fileSize || '2.4 MB',
      fileSizeBytes: Number(d.fileSizeBytes) || 0,
      description: d.description || '',
      uploadDate: d.uploadDate || new Date().toISOString().split('T')[0]
    }));

    return {
      code,
      name: newPropertyData.name,
      propertyType: newPropertyData.propertyType || 'Residential Apartment',
      tagline: newPropertyData.tagline || 'Residential Community',
      address: newPropertyData.address || '',
      address2: newPropertyData.address2 || '',
      city: newPropertyData.city || 'Hyderabad',
      state: newPropertyData.state || 'Telangana',
      zip: newPropertyData.zip || '500032',
      country: newPropertyData.country || 'India',
      mapLink: newPropertyData.mapLink || '',
      image: newPropertyData.image || '/Images/bee-community-master.jpg',
      additionalImages: newPropertyData.additionalImages || [],
      builtYear: Number(newPropertyData.builtYear) || new Date().getFullYear(),
      registrationNumber: newPropertyData.registrationNumber || `REG-${code}-2026`,
      landArea: newPropertyData.landArea || '12.0 Acres',
      description: newPropertyData.description || 'Master community registered with Bee Property.',
      propertyManager: newPropertyData.propertyManager || 'Admin Operations Desk',
      propertyManagerContact: newPropertyData.propertyManagerContact || '+91 9811001122',
      emergencyContact: newPropertyData.emergencyContact || '+91 9811191100',
      internalNotes: newPropertyData.internalNotes || '',
      status: newPropertyData.status || 'Active - Optimal',
      activeMaintenance: 0,
      rwaStatus: newPropertyData.rwaStatus || 'Not Registered',
      rwa: null,
      blocks: newPropertyData.blocks || [],
      documents: newPropertyData.documents || []
    };

    setApartments((prev) => {
      const updated = [newApt, ...prev];
      return recalculateApartmentCounters(updated);
    });

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'property',
        title: 'New Property Registered',
        description: `"${newApt.name}" (${newApt.code}) was registered with ${newApt.blocks.length} blocks.`,
        time: 'Just now',
        icon: 'Building2'
      },
      ...prev
    ]);

    addToast(`Property "${newApt.name}" registered successfully.`);
    return id;
  };

  // Update existing property
  const updateProperty = (propertyId, updatedData) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== propertyId) return apt;
        return {
          ...apt,
          ...updatedData,
          // Preserve existing blocks if not explicitly modified
          blocks: updatedData.blocks || apt.blocks,
          // Preserve documents if not explicitly modified
          documents: updatedData.documents || apt.documents
        };
      });
      return recalculateApartmentCounters(updated);
    });

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'property',
        title: 'Property Information Updated',
        description: `Updated property details for ${updatedData.name || 'Property'}.`,
        time: 'Just now',
        icon: 'Building2'
      },
      ...prev
    ]);

    addToast('Property details updated successfully.');
  };

  // Delete property
  const deleteProperty = (propertyId) => {
    const apt = apartments.find((a) => a.id === propertyId);
    setApartments((prev) => prev.filter((a) => a.id !== propertyId));
    if (selectedApartmentId === propertyId) {
      clearPropertySelection('all');
    }
    addToast(`Property "${apt?.name || 'Selected'}" removed.`);
  };

  // Add block to apartment
  const addBlock = (apartmentId, blockData) => {
    const blockId = `${apartmentId}-B${Date.now().toString().slice(-4)}`;
    const floorsCount = Number(blockData.floorsCount) || 4;
    const flatsPerFloor = Number(blockData.flatsPerFloor) || 4;

    // Generate floors and flats for this block
    const floors = [];
    for (let f = 1; f <= floorsCount; f++) {
      const floorId = `${blockId}-F${f}`;
      const flats = [];
      for (let fl = 1; fl <= flatsPerFloor; fl++) {
        const flatNumber = `${f}${fl < 10 ? '0' : ''}${fl}`;
        flats.push({
          number: flatNumber,
          status: 'Vacant',
          residentType: null,
          residentName: null,
          phone: null,
          email: null,
          activeMaintenance: 0
        });
      }
      floors.push({
        id: floorId,
        floorNumber: f,
        name: `Floor ${f}`,
        totalFlats: flatsPerFloor,
        occupiedFlats: 0,
        vacantFlats: flatsPerFloor,
        activeMaintenance: 0,
        flats
      });
    }

    const newBlock = {
      id: blockId,
      code: `Block-${blockData.name.split(' ')[0]}`,
      name: blockData.name,
      floorsCount,
      flatsCount: floorsCount * flatsPerFloor,
      occupiedFlats: 0,
      vacantFlats: floorsCount * flatsPerFloor,
      activeMaintenance: 0,
      status: blockData.status || 'Operational',
      assignedAgencies: [],
      floors
    };

    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        return {
          ...apt,
          blocks: [...(apt.blocks || []), newBlock]
        };
      });
      return recalculateApartmentCounters(updated);
    });

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'property',
        title: 'New Tower/Block Added',
        description: `Added "${newBlock.name}" with ${floorsCount} floors to property.`,
        time: 'Just now',
        icon: 'Layers'
      },
      ...prev
    ]);

    addToast(`Block "${newBlock.name}" added successfully.`);
  };

  // Update block
  const updateBlock = (apartmentId, blockId, blockData) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        const updatedBlocks = apt.blocks.map((b) => {
          if (b.id !== blockId) return b;
          return { ...b, ...blockData };
        });
        return { ...apt, blocks: updatedBlocks };
      });
      return recalculateApartmentCounters(updated);
    });
    addToast('Block details updated.');
  };

  // Delete block
  const deleteBlock = (apartmentId, blockId) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        return {
          ...apt,
          blocks: apt.blocks.filter((b) => b.id !== blockId)
        };
      });
      return recalculateApartmentCounters(updated);
    });
    if (selectedBlockId === blockId) {
      setSelectedBlockId(null);
      setSelectedFloorId(null);
    }
    addToast('Block removed.');
  };

  // Add Floor to block
  const addFloor = (apartmentId, blockId, floorData) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        const updatedBlocks = apt.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const nextFloorNum = (block.floors?.length || 0) + 1;
          const floorId = `${blockId}-F${nextFloorNum}`;
          const flatsPerFloor = Number(floorData.flatsCount) || 4;
          const flats = [];
          for (let fl = 1; fl <= flatsPerFloor; fl++) {
            const flatNum = `${nextFloorNum}${fl < 10 ? '0' : ''}${fl}`;
            flats.push({
              number: flatNum,
              status: 'Vacant',
              residentType: null,
              residentName: null,
              phone: null,
              email: null,
              activeMaintenance: 0
            });
          }

          const newFloor = {
            id: floorId,
            floorNumber: nextFloorNum,
            name: floorData.name || `Floor ${nextFloorNum}`,
            totalFlats: flatsPerFloor,
            occupiedFlats: 0,
            vacantFlats: flatsPerFloor,
            activeMaintenance: 0,
            flats
          };

          return {
            ...block,
            floors: [...(block.floors || []), newFloor]
          };
        });
        return { ...apt, blocks: updatedBlocks };
      });
      return recalculateApartmentCounters(updated);
    });
    addToast('New floor and flats configured successfully.');
  };

  // Add Flat to floor
  const addFlat = (apartmentId, blockId, floorId, flatData) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        const updatedBlocks = apt.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const updatedFloors = block.floors.map((floor) => {
            if (floor.id !== floorId) return floor;
            const newFlat = {
              number: flatData.number,
              status: flatData.status || 'Vacant',
              residentType: flatData.residentType || null,
              residentName: flatData.residentName || null,
              phone: flatData.phone || null,
              email: flatData.email || null,
              activeMaintenance: 0
            };
            return {
              ...floor,
              flats: [...(floor.flats || []), newFlat]
            };
          });
          return { ...block, floors: updatedFloors };
        });
        return { ...apt, blocks: updatedBlocks };
      });
      return recalculateApartmentCounters(updated);
    });
    addToast(`Flat ${flatData.number} added successfully.`);
  };

  // Update Flat resident & occupancy
  const updateFlatResident = (apartmentId, blockId, floorId, flatNumber, residentData) => {
    setApartments((prev) => {
      const updated = prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;

        const updatedBlocks = apt.blocks.map((block) => {
          if (block.id !== blockId) return block;

          const updatedFloors = block.floors.map((floor) => {
            if (floor.id !== floorId) return floor;

            const updatedFlats = floor.flats.map((flat) => {
              if (flat.number !== flatNumber) return flat;
              return {
                ...flat,
                ...residentData
              };
            });

            return { ...floor, flats: updatedFlats };
          });

          return { ...block, floors: updatedFloors };
        });

        return { ...apt, blocks: updatedBlocks };
      });

      return recalculateApartmentCounters(updated);
    });

    addToast(`Flat ${flatNumber} resident record updated successfully.`);
  };

  // Property Documents Actions
  const addPropertyDocument = (apartmentId, docData) => {
    const newDoc = {
      id: `doc-${Date.now()}`,
      uploadDate: new Date().toISOString().split('T')[0],
      fileType: docData.fileType || 'application/pdf',
      fileSize: docData.fileSize || '2.4 MB',
      ...docData
    };

    setApartments((prev) =>
      prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        return {
          ...apt,
          documents: [newDoc, ...(apt.documents || [])]
        };
      })
    );

    addToast(`Document "${newDoc.name}" uploaded successfully.`);
  };

  const deletePropertyDocument = (apartmentId, docId) => {
    setApartments((prev) =>
      prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        return {
          ...apt,
          documents: (apt.documents || []).filter((d) => d.id !== docId)
        };
      })
    );
    addToast('Document removed.');
  };

  // RWA Management Actions
  const updateRWA = (apartmentId, rwaData) => {
    setApartments((prev) =>
      prev.map((apt) => {
        if (apt.id !== apartmentId) return apt;
        return {
          ...apt,
          rwaStatus: rwaData.status,
          rwa: {
            ...rwaData,
            totalMembers: (rwaData.committee ? rwaData.committee.length : 0) + 3
          }
        };
      })
    );

    const apt = apartments.find((a) => a.id === apartmentId);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'rwa',
        title: 'RWA Association Record Updated',
        description: `${apt ? apt.name : 'Apartment'} RWA details modified by Administrator.`,
        time: 'Just now',
        icon: 'FileText'
      },
      ...prev
    ]);

    addToast('RWA Association information updated successfully.');
  };

  // ==========================================
  // AGENCY ONBOARDING & CRUD ACTIONS
  // ==========================================

  const buildAgencyCommandPayload = (agencyData) => {
    const name = agencyData.name || agencyData.company?.name || 'Service Partner';
    const initials =
      agencyData.logoText ||
      name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 4)
        .join('')
        .toUpperCase();

    const company = agencyData.company
      ? {
          ...agencyData.company,
          yearOfEstablishment: Number(agencyData.company.yearOfEstablishment) || 2020,
          numberOfEmployees: Number(agencyData.company.numberOfEmployees) || 10
        }
      : undefined;

    const services = (agencyData.services || []).map((s) => ({
      ...s,
      experienceYears: Number(s.experienceYears ?? s.yearsOfExperience) || 1
    }));

    const documents = (agencyData.documents || []).map((d) => ({
      ...d,
      fileUrl: d.rawFileUrl || d.fileUrl || '',
      fileSizeBytes: Number(d.fileSizeBytes) || 0
    }));

    return {
      ...agencyData,
      name,
      category:
        agencyData.category || agencyData.categories?.[0] || services[0]?.category || 'Facility Management',
      categories:
        Array.isArray(agencyData.categories) && agencyData.categories.length > 0
          ? agencyData.categories
          : [agencyData.category || services[0]?.category || 'Facility Management'],
      logoText: initials,
      contactPerson:
        agencyData.contactPerson ||
        `${agencyData.agent?.firstName || ''} ${agencyData.agent?.lastName || ''}`.trim() ||
        'Primary Contact',
      phone:
        agencyData.phone ||
        agencyData.company?.companyPhone ||
        agencyData.agent?.phone ||
        '',
      email:
        agencyData.email ||
        agencyData.company?.companyEmail ||
        agencyData.agent?.email ||
        '',
      agreementStatus:
        agencyData.agreementStatus ||
        (agencyData.registrationStatus === 'Approved for Property Assignment'
          ? 'Approved (Eligible for Property Assignment)'
          : `Registration ${agencyData.registrationStatus || 'Submitted'}`),
      availabilityStatus: agencyData.availabilityStatus || 'Available',
      totalPersonnel: Number(agencyData.totalPersonnel) || Number(company?.numberOfEmployees) || 10,
      allocatedPersonnel: Number(agencyData.allocatedPersonnel) || 0,
      availablePersonnel:
        agencyData.availablePersonnel !== undefined
          ? Number(agencyData.availablePersonnel)
          : Number(agencyData.totalPersonnel) || Number(company?.numberOfEmployees) || 10,
      onLeavePersonnel: Number(agencyData.onLeavePersonnel) || 0,
      activeAssignmentsCount: Number(agencyData.activeAssignmentsCount) || 0,
      registrationStatus: agencyData.registrationStatus || 'Submitted',
      submissionDate: agencyData.submissionDate || new Date().toISOString().split('T')[0],
      termsAccepted: agencyData.termsAccepted !== undefined ? agencyData.termsAccepted : true,
      declarationAccepted: agencyData.declarationAccepted !== undefined ? agencyData.declarationAccepted : true,
      agent: agencyData.agent || {},
      company: agencyData.company || {},
      contacts: agencyData.contacts || {},
      services: agencyData.services || [],
      documents: agencyData.documents || [],
      personnel: agencyData.personnel || [],
      assignments: [],
      propertyAssignments: agencyData.propertyAssignments || [],
      approvalHistory: agencyData.approvalHistory || [
        {
          id: `appr-${Date.now()}`,
          timestamp: new Date().toLocaleString(),
          type: 'registration',
          decision: agencyData.registrationStatus || 'Submitted',
          reviewer: 'System Gateway',
          comments: 'Registration submitted for administrative review.',
          changesRequested: null
        }
      ]
    };

    setAgencies((prev) => [newAg, ...prev]);

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'agency',
        title: 'New Agency Registration Submitted',
        description: `"${newAg.name}" submitted onboarding application (${newAg.registrationRefNumber}).`,
        time: 'Just now',
        icon: 'Briefcase'
      },
      ...prev
    ]);

    addToast(`Agency "${newAg.name}" onboarding record created.`);
    return id;
  };

  // Update existing agency
  const updateAgency = (agencyId, updatedData) => {
    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;
        return {
          ...ag,
          ...updatedData
        };
      })
    );
    addToast('Agency profile updated successfully.');
  };

  // Delete agency
  const deleteAgency = (agencyId) => {
    const ag = agencies.find((a) => a.id === agencyId);
    setAgencies((prev) => prev.filter((a) => a.id !== agencyId));
    addToast(`Agency "${ag?.name || 'Selected'}" deleted.`);
  };

  // Review Agency Registration (Admin Stage 1 Approval)
  const reviewAgencyRegistration = (agencyId, decision, comments, changesRequested = null) => {
    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;

        const newStatus =
          decision === 'Approve'
            ? 'Approved for Property Assignment'
            : decision === 'Request Changes'
            ? 'Changes Requested'
            : decision === 'Reject'
            ? 'Rejected'
            : decision;

        const newHistory = {
          id: `appr-${Date.now()}`,
          timestamp: new Date().toLocaleString(),
          type: 'registration',
          decision: newStatus,
          reviewer: 'Zivion Admin',
          comments: comments || 'Reviewed by administrator.',
          changesRequested
        };

        return {
          ...ag,
          registrationStatus: newStatus,
          agreementStatus:
            newStatus === 'Approved for Property Assignment'
              ? 'Approved (Eligible for Property Assignment)'
              : `Registration ${newStatus}`,
          approvalHistory: [newHistory, ...(ag.approvalHistory || [])]
        };
      })
    );

    const ag = agencies.find((a) => a.id === agencyId);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'approval',
        title: `Agency Registration ${decision === 'Approve' ? 'Approved' : decision}`,
        description: `${ag?.name || 'Agency'} registration updated to "${decision}".`,
        time: 'Just now',
        icon: 'CheckCircle2'
      },
      ...prev
    ]);

    addToast(`Registration decision "${decision}" recorded for ${ag?.name || 'agency'}.`);
  };

  // Add / Update Personnel
  const addAgencyPersonnel = (agencyId, personnelData) => {
    const id = `p-${Date.now()}`;
    const newP = {
      id,
      experience: '5 yrs',
      status: 'Available',
      currentShift: 'Unassigned',
      ...personnelData
    };

    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;
        const currentPersonnel = ag.personnel || [];
        const updatedPersonnel = [newP, ...currentPersonnel];
        const total = updatedPersonnel.length;
        const allocated = updatedPersonnel.filter((p) => p.status === 'Assigned').length;
        const onLeave = updatedPersonnel.filter((p) => p.status === 'On Leave').length;
        const available = Math.max(0, total - allocated - onLeave);

        return {
          ...ag,
          totalPersonnel: total,
          allocatedPersonnel: allocated,
          availablePersonnel: available,
          onLeavePersonnel: onLeave,
          personnel: updatedPersonnel
        };
      })
    );

    addToast(`Personnel "${newP.name}" added to roster.`);
  };

  const updateAgencyPersonnel = (agencyId, personnelId, personnelData) => {
    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;
        const updatedPersonnel = (ag.personnel || []).map((p) => {
          if (p.id !== personnelId) return p;
          return { ...p, ...personnelData };
        });

        const total = updatedPersonnel.length;
        const allocated = updatedPersonnel.filter((p) => p.status === 'Assigned').length;
        const onLeave = updatedPersonnel.filter((p) => p.status === 'On Leave').length;
        const available = Math.max(0, total - allocated - onLeave);

        return {
          ...ag,
          totalPersonnel: total,
          allocatedPersonnel: allocated,
          availablePersonnel: available,
          onLeavePersonnel: onLeave,
          personnel: updatedPersonnel
        };
      })
    );
    addToast('Personnel record updated.');
  };

  const deleteAgencyPersonnel = (agencyId, personnelId) => {
    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;
        const updatedPersonnel = (ag.personnel || []).filter((p) => p.id !== personnelId);
        const total = updatedPersonnel.length;
        const allocated = updatedPersonnel.filter((p) => p.status === 'Assigned').length;
        const onLeave = updatedPersonnel.filter((p) => p.status === 'On Leave').length;
        const available = Math.max(0, total - allocated - onLeave);

        return {
          ...ag,
          totalPersonnel: total,
          allocatedPersonnel: allocated,
          availablePersonnel: available,
          onLeavePersonnel: onLeave,
          personnel: updatedPersonnel
        };
      })
    );
    addToast('Personnel removed from agency.');
  };

  // ==========================================
  // PROPERTY ASSIGNMENT (STAGE 2) & APPROVAL
  // ==========================================

  // Request Property Assignment (Stage 2)
  const requestPropertyAssignment = (agencyId, assignmentData) => {
    const id = `par-${Date.now()}`;
    const newAssignment = {
      id,
      organization: assignmentData.organization || 'Bee Property / Zivion Management',
      propertyId: assignmentData.propertyId,
      propertyName: assignmentData.propertyName,
      propertyCode: assignmentData.propertyCode,
      propertyType: assignmentData.propertyType,
      propertyAddress: assignmentData.propertyAddress,
      city: assignmentData.city,
      state: assignmentData.state,
      assignmentType: assignmentData.assignmentType || 'Single Property',
      assignedBlocks: assignmentData.assignedBlocks || [],
      assignedFloorsZones: assignmentData.assignedFloorsZones || '',
      assignedFacilitiesAreas: assignmentData.assignedFacilitiesAreas || [],
      startDate: assignmentData.startDate,
      endDate: assignmentData.endDate || null,
      requestedServices: assignmentData.requestedServices || [],
      approvedServices: [],
      approvedBlocks: [],
      propertyContactPerson: assignmentData.propertyContactPerson || '',
      propertyContactNumber: assignmentData.propertyContactNumber || '',
      propertyManagerSponsor: assignmentData.propertyManagerSponsor || 'Property Manager',
      supportingDocs: assignmentData.supportingDocs || [],
      reason: assignmentData.reason || '',
      status: 'Submitted for Approval',
      submissionDate: new Date().toISOString().split('T')[0],
      reviewDate: null,
      reviewer: null,
      comments: '',
      restrictions: ''
    };

    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;
        return {
          ...ag,
          propertyAssignments: [newAssignment, ...(ag.propertyAssignments || [])]
        };
      })
    );

    const ag = agencies.find((a) => a.id === agencyId);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'assignment_request',
        title: 'Property Assignment Requested',
        description: `${ag?.name || 'Agency'} requested assignment to "${newAssignment.propertyName}".`,
        time: 'Just now',
        icon: 'Building2'
      },
      ...prev
    ]);

    addToast(`Property assignment request submitted for ${newAssignment.propertyName}.`);
    return id;
  };

  // Review & Decide on Property Assignment (Admin Stage 2 Approval)
  const reviewPropertyAssignment = (agencyId, assignmentId, decisionData) => {
    const {
      decision,
      approvedServices = [],
      approvedBlocks = [],
      approvedStartDate = null,
      approvedEndDate = null,
      comments = '',
      rejectionReason = '',
      restrictions = '',
      checklist = {}
    } = decisionData;

    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;

        let newStatus = 'Approved';
        if (decision === 'Approve with Restrictions') {
          newStatus = 'Approved with Restrictions';
        } else if (decision === 'Request Changes') {
          newStatus = 'Changes Requested';
        } else if (decision === 'Reject') {
          newStatus = 'Rejected';
        }

        const updatedAssignments = (ag.propertyAssignments || []).map((as) => {
          if (as.id !== assignmentId) return as;

          return {
            ...as,
            status: newStatus,
            reviewDate: new Date().toISOString().split('T')[0],
            reviewer: 'Zivion Admin',
            comments: comments || rejectionReason,
            checklist,
            approvedServices:
              decision === 'Approve'
                ? as.requestedServices
                : decision === 'Approve with Restrictions'
                ? approvedServices
                : [],
            approvedBlocks:
              decision === 'Approve'
                ? as.assignedBlocks
                : decision === 'Approve with Restrictions'
                ? approvedBlocks
                : [],
            approvedStartDate: approvedStartDate || as.startDate,
            approvedEndDate: approvedEndDate || as.endDate
          };
        });

        const targetAssignment = (ag.propertyAssignments || []).find((as) => as.id === assignmentId);

        const newHistory = {
          id: `appr-${Date.now()}`,
          timestamp: new Date().toLocaleString(),
          type: 'property_assignment',
          decision: newStatus,
          reviewer: 'Zivion Admin',
          comments: comments || rejectionReason,
          details: `Property: ${targetAssignment?.propertyName || 'Property'} • Services: ${(decision === 'Approve' ? targetAssignment?.requestedServices : approvedServices)?.join(', ')}`
        };

        const activeCount = updatedAssignments.filter(
          (a) => a.status === 'Approved' || a.status === 'Approved with Restrictions'
        ).length;

        return {
          ...ag,
          activeAssignmentsCount: Math.max(ag.activeAssignmentsCount || 0, activeCount),
          propertyAssignments: updatedAssignments,
          approvalHistory: [newHistory, ...(ag.approvalHistory || [])]
        };
      })
    );

    const ag = agencies.find((a) => a.id === agencyId);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'assignment_approval',
        title: `Property Assignment ${decision}`,
        description: `${ag?.name || 'Agency'} assignment decision: "${decision}".`,
        time: 'Just now',
        icon: 'ShieldCheck'
      },
      ...prev
    ]);

    addToast(`Property assignment ${decision} confirmed.`);
  };

  // ==========================================
  // MAINTENANCE & SECURITY ALLOCATIONS
  // ==========================================

  // Agency Assignment to Maintenance Ticket
  const assignAgencyToMaintenance = (maintenanceId, agencyId, personnelNames, scheduledDate, scheduledTime) => {
    const agency = agencies.find((ag) => ag.id === agencyId);
    if (!agency) return;

    let targetRequest = null;

    setMaintenanceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== maintenanceId) return req;
        targetRequest = {
          ...req,
          status: 'Assigned',
          assignedAgencyId: agencyId,
          assignedAgencyName: agency.name,
          assignedPersonnel: personnelNames,
          scheduledDate,
          scheduledTime
        };
        return targetRequest;
      })
    );

    // Update Agency Personnel status and allocated count
    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== agencyId) return ag;

        const countAssigned = personnelNames.length;
        const newAllocated = Math.min(ag.totalPersonnel, (ag.allocatedPersonnel || 0) + countAssigned);
        const newAvailable = Math.max(0, ag.totalPersonnel - newAllocated - (ag.onLeavePersonnel || 0));

        const updatedPersonnel = (ag.personnel || []).map((p) => {
          if (personnelNames.includes(p.name)) {
            return {
              ...p,
              status: 'Assigned',
              currentShift: `${scheduledDate} (${scheduledTime})`
            };
          }
          return p;
        });

        const newAssignment = {
          id: `as-${Date.now()}`,
          property: targetRequest ? targetRequest.apartmentName : 'Apartment Community',
          location: targetRequest
            ? `${targetRequest.blockName || ''} ${targetRequest.flatNumber ? `Flat ${targetRequest.flatNumber}` : ''}`
            : 'Service Location',
          type: targetRequest ? targetRequest.title : 'Maintenance Ticket',
          personnel: personnelNames,
          shift: scheduledTime,
          date: scheduledDate,
          status: 'Scheduled'
        };

        return {
          ...ag,
          allocatedPersonnel: newAllocated,
          availablePersonnel: newAvailable,
          activeAssignmentsCount: (ag.activeAssignmentsCount || 0) + 1,
          availabilityStatus: newAvailable === 0 ? 'Fully Allocated' : newAvailable < 3 ? 'Partially Available' : 'Available',
          personnel: updatedPersonnel,
          assignments: [newAssignment, ...(ag.assignments || [])]
        };
      })
    );

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'assignment',
        title: 'Maintenance Agency Allocated',
        description: `${agency.name} assigned to "${targetRequest ? targetRequest.title : 'Ticket'}" with ${personnelNames.join(', ')}.`,
        time: 'Just now',
        icon: 'Wrench'
      },
      ...prev
    ]);

    addToast(`Assigned ${agency.name} to ticket successfully.`);
  };

  // Update Maintenance Status
  const updateMaintenanceStatus = (maintenanceId, newStatus) => {
    let reqTitle = '';
    setMaintenanceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== maintenanceId) return req;
        reqTitle = req.title;
        return { ...req, status: newStatus };
      })
    );

    if (newStatus === 'Completed') {
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: 'completion',
          title: 'Maintenance Request Completed',
          description: `Work order "${reqTitle}" marked as completed.`,
          time: 'Just now',
          icon: 'CheckCircle2'
        },
        ...prev
      ]);
    }

    addToast(`Status updated to "${newStatus}".`);
  };

  // Add Admin Feedback / Request Action to Maintenance Work Order
  const addMaintenanceFeedback = (maintenanceId, feedbackData) => {
    let reqTitle = '';
    const newFeedback = {
      id: `fb-${Date.now()}`,
      message: feedbackData.message,
      adminName: feedbackData.adminName || currentUser?.name || 'Sarah Jenkins',
      timestamp: feedbackData.timestamp || new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }),
      status: feedbackData.status || 'Sent'
    };

    setMaintenanceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== maintenanceId) return req;
        reqTitle = req.title;
        const currentFeedback = Array.isArray(req.adminFeedback) ? req.adminFeedback : [];
        return {
          ...req,
          adminFeedback: [...currentFeedback, newFeedback]
        };
      })
    );

    setMaintenanceDetailModalRequest((prev) => {
      if (prev && prev.id === maintenanceId) {
        const currentFeedback = Array.isArray(prev.adminFeedback) ? prev.adminFeedback : [];
        return {
          ...prev,
          adminFeedback: [...currentFeedback, newFeedback]
        };
      }
      return prev;
    });

    addToast(`Feedback sent for "${reqTitle || 'Maintenance Request'}".`);
    return newFeedback;
  };

  // Create New Maintenance Request
  const createMaintenanceRequest = (newRequestData) => {
    const newReq = {
      id: `maint-${Date.now()}`,
      reportedDate: new Date().toISOString().split('T')[0],
      status: 'Reported',
      assignedAgencyId: null,
      assignedAgencyName: null,
      assignedPersonnel: [],
      scheduledDate: null,
      scheduledTime: null,
      ...newRequestData
    };

    setMaintenanceRequests((prev) => [newReq, ...prev]);

    // Increment activeMaintenance in apartment
    setApartments((prev) =>
      prev.map((apt) => {
        if (apt.id !== newReq.apartmentId) return apt;
        return {
          ...apt,
          activeMaintenance: (apt.activeMaintenance || 0) + 1
        };
      })
    );

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'maintenance',
        title: 'New Maintenance Ticket Registered',
        description: `New issue "${newReq.title}" reported at ${newReq.apartmentName}.`,
        time: 'Just now',
        icon: 'AlertTriangle'
      },
      ...prev
    ]);

    addToast('New maintenance ticket reported successfully.');
  };

  // Allocate Security Forces
  const allocateSecurity = (deployment) => {
    const agency = agencies.find((a) => a.id === deployment.agencyId);
    if (!agency) return;

    const newDep = {
      id: `sec-${Date.now()}`,
      apartmentName: apartments.find((a) => a.id === deployment.apartmentId)?.name || 'Community',
      agencyName: agency.name,
      status: 'Active',
      startDate: new Date().toISOString().split('T')[0],
      ...deployment
    };

    setSecurityDeployments((prev) => [newDep, ...prev]);

    setAgencies((prev) =>
      prev.map((ag) => {
        if (ag.id !== deployment.agencyId) return ag;

        const count = deployment.personnelNames ? deployment.personnelNames.length : deployment.allocatedGuards || 1;
        const newAllocated = Math.min(ag.totalPersonnel, (ag.allocatedPersonnel || 0) + count);
        const newAvailable = Math.max(0, ag.totalPersonnel - newAllocated - (ag.onLeavePersonnel || 0));

        const updatedPersonnel = (ag.personnel || []).map((p) => {
          if (deployment.personnelNames && deployment.personnelNames.some((name) => name.includes(p.name))) {
            return {
              ...p,
              status: 'Assigned',
              currentShift: deployment.shift
            };
          }
          return p;
        });

        const newAssignment = {
          id: `as-${Date.now()}`,
          property: newDep.apartmentName,
          location: deployment.blockName || 'Perimeter',
          type: 'Security Deployment',
          personnel: deployment.personnelNames || [`${deployment.allocatedGuards} Guards`],
          shift: deployment.shift,
          date: newDep.startDate,
          status: 'Active'
        };

        return {
          ...ag,
          allocatedPersonnel: newAllocated,
          availablePersonnel: newAvailable,
          activeAssignmentsCount: (ag.activeAssignmentsCount || 0) + 1,
          availabilityStatus: newAvailable === 0 ? 'Fully Allocated' : newAvailable < 3 ? 'Partially Available' : 'Available',
          personnel: updatedPersonnel,
          assignments: [newAssignment, ...(ag.assignments || [])]
        };
      })
    );

    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'security',
        title: 'Security Shift Deployed',
        description: `${agency.name} deployed ${deployment.allocatedGuards} personnel at ${newDep.apartmentName}.`,
        time: 'Just now',
        icon: 'ShieldCheck'
      },
      ...prev
    ]);

    addToast(`Security squad deployed for ${newDep.apartmentName}.`);
  };

  // Reset to default demo data
  const resetToDefaultData = () => {
    resetAllStorage();
    setApartments(INITIAL_APARTMENTS);
    setAgencies(INITIAL_AGENCIES);
    setMaintenanceRequests(INITIAL_MAINTENANCE);
    setActivities(INITIAL_ACTIVITIES);
    setSecurityDeployments(INITIAL_SECURITY_DEPLOYMENTS);
    clearPropertySelection('all');
    addToast('All data has been reset to default demo records.');
  };

  // Calculated System Metrics for Dashboard & Headers (merged with live backend metrics)
  const metrics = useMemo(() => {
    let totalApartments = apartments.length;
    let totalBlocks = 0;
    let totalFlats = 0;
    let occupiedFlats = 0;
    let vacantFlats = 0;

    apartments.forEach((apt) => {
      totalBlocks += apt.totalBlocks || apt.blocks?.length || 0;
      totalFlats += apt.totalFlats || 0;
      occupiedFlats += apt.occupiedFlats || 0;
      vacantFlats += apt.vacantFlats || 0;
    });

    const activeAgencies = agencies.filter(
      (a) =>
        (a.agreementStatus || '').includes('Active') ||
        a.registrationStatus === 'Approved for Property Assignment'
    ).length;

    const availableAgencies = agencies.filter(
      (a) =>
        a.availabilityStatus === 'Available' ||
        a.availabilityStatus === 'Partially Available'
    ).length;

    const currentlyAssignedAgencies = agencies.filter(
      (a) => (a.allocatedPersonnel || 0) > 0
    ).length;

    const totalAllocatedPersonnel = agencies.reduce(
      (acc, a) => acc + (a.allocatedPersonnel || 0),
      0
    );

    let pendingAgencyRegistrations = 0;
    let pendingPropertyAssignments = 0;

    agencies.forEach((ag) => {
      if (ag.registrationStatus === 'Submitted' || ag.registrationStatus === 'Under Review') {
        pendingAgencyRegistrations++;
      }
      (ag.propertyAssignments || []).forEach((pa) => {
        if (pa.status === 'Submitted for Approval' || pa.status === 'Under Review') {
          pendingPropertyAssignments++;
        }
      });
    });

    if (
      pendingAgencyRegistrations === 0 &&
      pendingPropertyAssignments === 0 &&
      pendingApprovals
    ) {
      pendingAgencyRegistrations = pendingApprovals.pendingRegistrations?.length || 0;
      pendingPropertyAssignments = pendingApprovals.pendingPropertyAssignments?.length || 0;
    }

    const pendingApprovalsCount = pendingAgencyRegistrations + pendingPropertyAssignments;

    const activeMaintenanceRequests = maintenanceRequests.filter(
      (m) =>
        m.status === 'Reported' ||
        m.status === 'Pending Assignment' ||
        m.status === 'Assigned' ||
        m.status === 'In Progress'
    ).length;

    return {
      totalApartments: apartments.length || dashboardMetrics?.totalApartments || 0,
      totalBlocks: totalBlocks || dashboardMetrics?.totalBlocks || 0,
      totalFlats: totalFlats || dashboardMetrics?.totalFlats || 0,
      occupiedFlats: occupiedFlats || dashboardMetrics?.occupiedFlats || 0,
      vacantFlats: vacantFlats || dashboardMetrics?.vacantFlats || 0,
      occupancyRate:
        totalFlats > 0
          ? Math.round((occupiedFlats / totalFlats) * 100)
          : dashboardMetrics?.occupancyRate || 0,
      activeAgencies: activeAgencies || dashboardMetrics?.activeAgencies || 0,
      availableAgencies: availableAgencies || dashboardMetrics?.availableAgencies || 0,
      currentlyAssignedAgencies,
      totalAllocatedPersonnel:
        totalAllocatedPersonnel || dashboardMetrics?.totalAllocatedPersonnel || 0,
      pendingApprovals: pendingApprovalsCount || dashboardMetrics?.pendingApprovals || 0,
      pendingAgencyRegistrations,
      pendingPropertyAssignments,
      activeMaintenanceRequests:
        maintenanceRequests.length > 0
          ? activeMaintenanceRequests
          : dashboardMetrics?.activeMaintenanceRequests || 0
    };
  }, [apartments, agencies, maintenanceRequests, dashboardMetrics, pendingApprovals]);

  const value = {
    apartments,
    agencies,
    maintenanceRequests,
    activities,
    securityDeployments,
    metrics,
    dashboardMetrics,
    dashboardCharts,
    pendingApprovals,
    isLoadingData,
    refreshAllData: loadInitialData,

    // Navigation
    activePage,
    navigateTo,
    selectedApartmentId,
    selectedBlockId,
    selectedFloorId,
    selectedFlatNumber,
    propertyActiveTab,
    setPropertyActiveTab,
    selectApartment,
    selectBlock,
    selectFloor,
    selectFlat,
    clearPropertySelection,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,

    // Search
    globalSearchQuery,
    setGlobalSearchQuery,

    // Modals
    propertyFormModal,
    setPropertyFormModal,
    propertyDocumentsModal,
    setPropertyDocumentsModal,
    addBlockModal,
    setAddBlockModal,
    editBlockModal,
    setEditBlockModal,
    addFloorModal,
    setAddFloorModal,
    addFlatModal,
    setAddFlatModal,
    agencyOnboardingModal,
    setAgencyOnboardingModal,
    propertyAssignmentModal,
    setPropertyAssignmentModal,
    registrationReviewModal,
    setRegistrationReviewModal,
    assignmentApprovalModal,
    setAssignmentApprovalModal,
    personnelModal,
    setPersonnelModal,
    rwaModalApartmentId,
    setRwaModalApartmentId,
    agencyAllocationRequest,
    setAgencyAllocationRequest,
    securityAllocationModalOpen,
    setSecurityAllocationModalOpen,
    flatDetailModalData,
    setFlatDetailModalData,
    maintenanceDetailModalRequest,
    setMaintenanceDetailModalRequest,
    agencyDetailModalId,
    setAgencyDetailModalId,
    newMaintenanceModalApartmentId,
    setNewMaintenanceModalApartmentId,

    // Core Property Mutators
    addProperty,
    updateProperty,
    deleteProperty,
    addBlock,
    updateBlock,
    deleteBlock,
    addFloor,
    deleteFloor,
    addFlat,
    deleteFlat,
    updateFlatResident,
    addPropertyDocument,
    deletePropertyDocument,
    updateRWA,
    updateRwaStatus,
    addRwaCommitteeMember,
    deleteRwaCommitteeMember,

    // Core Agency Mutators
    addAgency,
    updateAgency,
    deleteAgency,
    reviewAgencyRegistration,
    addAgencyPersonnel,
    updateAgencyPersonnel,
    deleteAgencyPersonnel,
    requestPropertyAssignment,
    reviewPropertyAssignment,
    revokePropertyAssignment,
    addAgencyService,
    deleteAgencyService,
    addAgencyDocument,
    deleteAgencyDocument,

    // Maintenance & Security
    assignAgencyToMaintenance,
    updateMaintenanceStatus,
    addMaintenanceFeedback,
    createMaintenanceRequest,
    updateMaintenanceRequest,
    deleteMaintenanceRequest,
    allocateSecurity,
    updateSecurityDeploymentStatus,
    deleteSecurityDeployment,

    // Reset Data
    resetToDefaultData,

    // Authentication
    isAuthenticated,
    currentUser,
    login,
    logout,

    // Live Web API Connection Status & Synchronization
    isApiConnected,
    isInitialLoading,
    refreshData,

    // Service Categories
    serviceCategories,
    addServiceCategory,
    updateServiceCategory,
    toggleServiceCategoryStatus,
    deleteServiceCategory,
    allCategoryNames,
    addServiceCategoryModal,
    setAddServiceCategoryModal,

    // Admin Profile & Account
    updateAdminProfile,
    changeAdminPassword,

    // Property & Agency Lookups Configuration
    propertyTypes,
    addPropertyType,
    updatePropertyType,
    deletePropertyType,
    propertyStatuses,
    addPropertyStatus,
    updatePropertyStatus,
    propertyDocumentCategories,
    addPropertyDocumentCategory,
    agencyBusinessTypes,
    addAgencyBusinessType,
    updateAgencyBusinessType,
    agencyAgentTypes,
    addAgencyAgentType,
    agencyContactMethods,
    addAgencyContactMethod,
    agencyDocumentTypes,
    addAgencyDocumentType,
    registrationStatuses,
    assignmentTypes,
    assignmentStatuses,
    approvalDecisions,

    // Application Preferences & Theme
    theme,
    setTheme,
    toggleTheme,
    appPreferences,
    updateAppPreferences,

    // Toasts
    toasts,
    addToast,
    removeToast
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
