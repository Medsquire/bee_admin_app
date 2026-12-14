import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { STORAGE_KEYS } from '../utils/storage';
import { parseAdminRoute, buildAdminUrl } from '../utils/router';
import adminApi, {
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  resolveFileUrl,
  unresolveFileUrl
} from '../services/adminApi';

const AppContext = createContext(null);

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
    isHidden: Boolean(flat.isHidden),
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
  const lifts = Array.isArray(block.lifts) ? block.lifts : [];
  const elevatorsCount =
    block.elevators !== undefined && block.elevators !== null && block.elevators !== ''
      ? Number(block.elevators)
      : lifts.length;
  return {
    ...block,
    floors,
    lifts,
    elevators: Number.isNaN(elevatorsCount) ? lifts.length : elevatorsCount,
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

function normalizeRwa(rwa) {
  if (!rwa) return null;
  const committee = Array.isArray(rwa.committee)
    ? rwa.committee.map((m) => ({
        ...m,
        propertyId: m.propertyId ? String(m.propertyId) : '',
        propertyName: m.propertyName || '',
        blockId: m.blockId ? String(m.blockId) : '',
        blockName: m.blockName || '',
        status: m.status === 'Inactive' ? 'Inactive' : 'Active',
        membershipStartDate: m.membershipStartDate || '',
        membershipEndDate: m.membershipEndDate || '',
        hasCustomPassword: Boolean(m.hasCustomPassword),
        email: m.email || '',
        phone: m.phone || '',
        flat: m.flat || ''
      }))
    : [];
  return {
    ...rwa,
    status: rwa.status || 'Not Registered',
    committee,
    totalMembers: committee.length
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

  const apartmentsList = Array.isArray(apt.apartments)
    ? apt.apartments
    : existingApt?.apartments || [];
  const hasMultipleApartments =
    apt.hasMultipleApartments !== undefined
      ? Boolean(apt.hasMultipleApartments)
      : Boolean(existingApt?.hasMultipleApartments || apartmentsList.length > 0);
  const landAreaValue = apt.landAreaValue ?? existingApt?.landAreaValue ?? null;
  const landAreaUnit = apt.landAreaUnit ?? existingApt?.landAreaUnit ?? '';
  const resolvedImage =
    apt.image !== undefined
      ? (apt.image ? resolveFileUrl(apt.image) : '')
      : (existingApt?.image || '');

  return {
    ...existingApt,
    ...apt,
    image: resolvedImage,
    additionalImages: Array.isArray(apt.additionalImages)
      ? apt.additionalImages.filter(Boolean).map(resolveFileUrl)
      : existingApt?.additionalImages || [],
    features: Array.isArray(apt.features) ? apt.features : existingApt?.features || [],
    landAreaValue,
    landAreaUnit,
    landArea:
      apt.landArea ||
      (landAreaValue && landAreaUnit ? `${landAreaValue} ${landAreaUnit}` : existingApt?.landArea || ''),
    hasMultipleApartments,
    apartments: apartmentsList,
    latitude: apt.latitude !== undefined ? apt.latitude : existingApt?.latitude ?? null,
    longitude: apt.longitude !== undefined ? apt.longitude : existingApt?.longitude ?? null,
    blocks,
    documents,
    parkingLevels: Array.isArray(apt.parkingLevels)
      ? apt.parkingLevels
      : existingApt?.parkingLevels || [],
    lifts: Array.isArray(apt.lifts) ? apt.lifts : existingApt?.lifts || [],
    commonAreas: Array.isArray(apt.commonAreas)
      ? apt.commonAreas
      : existingApt?.commonAreas || [],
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
  const rawAttachments = Array.isArray(ticket.attachments)
    ? ticket.attachments
    : existingTicket?.attachments || [];
  const attachments = rawAttachments
    .filter((att) => att && (att.url || att.rawUrl))
    .map((att, idx) => {
      const rawUrl = att.rawUrl || att.url || '';
      return {
        id: att.id || `att-${idx + 1}`,
        rawUrl: unresolveFileUrl(rawUrl) || rawUrl,
        url: resolveFileUrl(rawUrl),
        fileName: att.fileName || rawUrl.split('/').pop() || `attachment-${idx + 1}`,
        fileType: att.fileType || '',
        fileSizeFormatted: att.fileSizeFormatted || ''
      };
    });

  return {
    ...existingTicket,
    ...ticket,
    apartmentName: ticket.apartmentName || existingTicket?.apartmentName || '',
    blockName: ticket.blockName ?? existingTicket?.blockName ?? null,
    floorId: ticket.floorId ?? existingTicket?.floorId ?? null,
    floorName: ticket.floorName || existingTicket?.floorName || '',
    locationDescription: ticket.locationDescription ?? existingTicket?.locationDescription ?? '',
    reportedDate: ticket.reportedDate || existingTicket?.reportedDate || new Date().toISOString().split('T')[0],
    reportedBy: ticket.reportedBy || existingTicket?.reportedBy || 'Facility Team',
    attachments,
    assignedPersonnel: Array.isArray(ticket.assignedPersonnel)
      ? ticket.assignedPersonnel
      : existingTicket?.assignedPersonnel || [],
    adminFeedback: Array.isArray(ticket.adminFeedback)
      ? ticket.adminFeedback
      : existingTicket?.adminFeedback || [],
    scope:
      ticket.scope ||
      existingTicket?.scope ||
      (ticket.flatNumber ? 'Flat' : ticket.floorId ? 'Floor' : ticket.blockId ? 'Block' : 'Common Area')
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

const DEFAULT_RWA_ROLES = [
  'President',
  'Vice President',
  'General Secretary',
  'Joint Secretary',
  'Treasurer',
  'Joint Treasurer',
  'Executive Committee Member',
  'Managing Committee Member',
  'Committee Member',
  'Cultural Secretary',
  'Sports Secretary',
  'Maintenance Secretary',
  "Women's Representative",
  'Senior Advisor',
  'Legal Advisor'
];

export function AppProvider({ children }) {
  const [apartments, setApartments] = useState([]);
  const [agencies, setAgencies] = useState([]);
  const [maintenanceRequests, setMaintenanceRequests] = useState([]);
  const [activities, setActivities] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [securityDeployments, setSecurityDeployments] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [dashboardCharts, setDashboardCharts] = useState(null);
  const [pendingApprovals, setPendingApprovals] = useState({
    pendingRegistrations: [],
    pendingPropertyAssignments: []
  });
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
  const [isLoadingData, setIsLoadingData] = useState(() => {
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
  const [rwaRoles, setRwaRoles] = useState(DEFAULT_RWA_ROLES);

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

  // Navigation State (initialized from current browser URL for refresh & deep-link support)
  const initialRoute = useMemo(() => parseAdminRoute(), []);
  const intendedRouteRef = useRef(initialRoute.isLoginPath ? null : initialRoute);
  const [activePage, setActivePage] = useState(initialRoute.activePage);
  const [selectedApartmentId, setSelectedApartmentId] = useState(initialRoute.selectedApartmentId);
  const [selectedBlockId, setSelectedBlockId] = useState(initialRoute.selectedBlockId);
  const [selectedFloorId, setSelectedFloorId] = useState(initialRoute.selectedFloorId);
  const [selectedFlatNumber, setSelectedFlatNumber] = useState(null);
  const [propertyActiveTab, _setPropertyActiveTab] = useState(initialRoute.propertyActiveTab);
  const [settingsActiveTab, _setSettingsActiveTab] = useState(initialRoute.settingsActiveTab || 'categories');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const syncUrlFromRoute = useCallback(
    (nextRoute, replace = false) => {
      if (typeof window === 'undefined') return;
      const targetUrl = buildAdminUrl({ isAuthenticated: true, ...nextRoute });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== targetUrl) {
        window.history[replace ? 'replaceState' : 'pushState'](null, '', targetUrl);
      }
    },
    []
  );

  // Sync URL on mount / auth changes and handle browser Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    if (!isAuthenticated) {
      const parsed = parseAdminRoute();
      if (!parsed.isLoginPath) {
        intendedRouteRef.current = parsed;
        window.history.replaceState(null, '', '/login');
      }
      return undefined;
    }

    syncUrlFromRoute(
      {
        activePage,
        selectedApartmentId,
        selectedBlockId,
        selectedFloorId,
        propertyActiveTab,
        settingsActiveTab
      },
      true
    );

    const handlePopState = () => {
      const next = parseAdminRoute();
      if (next.isLoginPath) {
        syncUrlFromRoute({ activePage: 'dashboard' }, true);
        setActivePage('dashboard');
        setSelectedApartmentId(null);
        setSelectedBlockId(null);
        setSelectedFloorId(null);
        setSelectedFlatNumber(null);
        _setPropertyActiveTab('blocks');
        _setSettingsActiveTab('categories');
        return;
      }
      setActivePage(next.activePage);
      setSelectedApartmentId(next.selectedApartmentId);
      setSelectedBlockId(next.selectedBlockId);
      setSelectedFloorId(next.selectedFloorId);
      setSelectedFlatNumber(null);
      _setPropertyActiveTab(next.propertyActiveTab);
      _setSettingsActiveTab(next.settingsActiveTab || 'categories');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const [newMaintenanceModalApartmentId, _setNewMaintenanceModalApartmentId] = useState(null);
  const [newMaintenanceModalContext, setNewMaintenanceModalContext] = useState(null);

  const setNewMaintenanceModalApartmentId = useCallback((apartmentId, context = null) => {
    _setNewMaintenanceModalApartmentId(apartmentId || null);
    setNewMaintenanceModalContext(apartmentId ? context : null);
  }, []);

    // Toasts Notification State
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'success', meta = {}) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 9);
    const now = Date.now();
    const isAuto201 = Boolean(meta?.isAuto201);
    setToasts((prev) => {
      const cleaned = !isAuto201
        ? prev.filter((t) => !(t.isAuto201 && now - (t.createdAt || 0) < 800))
        : prev;
      return [...cleaned, { id, message, type, isAuto201, createdAt: now }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    const handleCreated201 = (event) => {
      const msg = event?.detail?.message || 'Created successfully (201).';
      addToast(msg, 'success', { isAuto201: true });
    };
    window.addEventListener('bee:created-201', handleCreated201);
    return () => window.removeEventListener('bee:created-201', handleCreated201);
  }, [addToast]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // ==========================================
  // LIVE HYDRATION HELPERS
  // ==========================================

  const refreshDashboardAndActivities = useCallback(async () => {
    try {
      const [metricsRes, chartsRes, approvalsRes, activitiesRes, notificationsRes] = await Promise.allSettled([
        adminApi.getDashboardMetrics(),
        adminApi.getDashboardCharts(),
        adminApi.getPendingApprovals(),
        adminApi.getActivities({ limit: 50 }),
        adminApi.getNotifications({ limit: 50 })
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
      if (notificationsRes.status === 'fulfilled' && Array.isArray(notificationsRes.value)) {
        setNotifications(notificationsRes.value);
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
      const cleanedTypes = lookups.propertyTypes.filter(
        (t) => !['other', 'others', 'villa'].includes(String(t || '').trim().toLowerCase())
      );
      if (!cleanedTypes.some((t) => t.toLowerCase() === 'villas')) {
        cleanedTypes.push('Villas');
      }
      setPropertyTypes(cleanedTypes);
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
    if (Array.isArray(lookups.rwaRoles) && lookups.rwaRoles.length > 0) {
      setRwaRoles(lookups.rwaRoles);
    }
  }, []);

  const initialLoadInFlightRef = useRef(null);

  const loadInitialData = useCallback(async () => {
    if (initialLoadInFlightRef.current) {
      return initialLoadInFlightRef.current;
    }
    const task = (async () => {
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
        approvalsRes,
        notificationsRes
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
        adminApi.getPendingApprovals(),
        adminApi.getNotifications({ limit: 50 })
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
      if (notificationsRes?.status === 'fulfilled' && Array.isArray(notificationsRes.value)) {
        setNotifications(notificationsRes.value);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load workspace data from server.', 'error');
    } finally {
      setIsLoadingData(false);
    }
    })();
    initialLoadInFlightRef.current = task;
    try {
      await task;
    } finally {
      initialLoadInFlightRef.current = null;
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
    if (isAuthenticated && rwaModalApartmentId) {
      hydratePropertyDetail(rwaModalApartmentId);
    }
  }, [isAuthenticated, rwaModalApartmentId, hydratePropertyDetail]);

  useEffect(() => {
    if (isAuthenticated && agencyDetailModalId) {
      hydrateAgencyDetail(agencyDetailModalId);
    }
  }, [isAuthenticated, agencyDetailModalId, hydrateAgencyDetail]);

  useEffect(() => {
    if (isAuthenticated && agencyOnboardingModal.isOpen && agencyOnboardingModal.mode === 'edit' && agencyOnboardingModal.agencyId) {
      hydrateAgencyDetail(agencyOnboardingModal.agencyId);
    }
  }, [isAuthenticated, agencyOnboardingModal.isOpen, agencyOnboardingModal.mode, agencyOnboardingModal.agencyId, hydrateAgencyDetail]);

  const maintenanceModalTicketId = maintenanceDetailModalRequest?.id;
  useEffect(() => {
    if (isAuthenticated && maintenanceModalTicketId) {
      hydrateMaintenanceDetail(maintenanceModalTicketId);
    }
  }, [isAuthenticated, maintenanceModalTicketId, hydrateMaintenanceDetail]);

  // ==========================================
  // AUTHENTICATION ACTIONS
  // ==========================================

  const login = async (identifier, password) => {
    const trimmedId = (identifier || '').trim();
    const rawPassword = password ?? '';

    if (!trimmedId) {
      return { success: false, error: 'Please enter your email address or mobile number.' };
    }
    if (!rawPassword) {
      return { success: false, error: 'Please enter your password.' };
    }

    const isEmail = trimmedId.includes('@');
    const digitsOnly = trimmedId.replace(/[\s\-+()]/g, '');
    const isPhone = !isEmail && /^\d{10,15}$/.test(digitsOnly);

    if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedId)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (!isEmail && !isPhone) {
      return {
        success: false,
        error: 'Please enter a valid email address or mobile number.'
      };
    }

    try {
      const authRes = await adminApi.login({
        email: isEmail ? trimmedId : undefined,
        phone: isPhone ? trimmedId : undefined,
        identifier: trimmedId,
        password: rawPassword
      });
      const token = authRes?.accessToken || authRes?.token || authRes?.user?.token;
      if (!token) {
        return {
          success: false,
          error: authRes?.message || 'Authentication failed. No session token returned.'
        };
      }

      setAuthToken(token);
      const userObj = normalizeUser(authRes?.user, isEmail ? trimmedId : '');
      sessionStorage.setItem('bee_admin_auth', 'true');
      sessionStorage.setItem('bee_admin_user', JSON.stringify(userObj));
      setCurrentUser(userObj);
      setIsAuthenticated(true);

      const postLoginRoute = intendedRouteRef.current || {
        activePage: 'dashboard',
        selectedApartmentId: null,
        selectedBlockId: null,
        selectedFloorId: null,
        propertyActiveTab: 'blocks',
        settingsActiveTab: 'categories'
      };
      intendedRouteRef.current = null;
      setActivePage(postLoginRoute.activePage);
      setSelectedApartmentId(postLoginRoute.selectedApartmentId);
      setSelectedBlockId(postLoginRoute.selectedBlockId);
      setSelectedFloorId(postLoginRoute.selectedFloorId);
      _setPropertyActiveTab(postLoginRoute.propertyActiveTab || 'blocks');
      _setSettingsActiveTab(postLoginRoute.settingsActiveTab || 'categories');
      syncUrlFromRoute(postLoginRoute, true);

      await loadInitialData();
      return { success: true, user: userObj };
    } catch (err) {
      clearAuthToken();
      sessionStorage.removeItem('bee_admin_auth');
      return {
        success: false,
        error: err.message || 'Invalid email/mobile number or password.'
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
    setNotifications([]);
    setSecurityDeployments([]);
    setDashboardMetrics(null);
    setDashboardCharts(null);
    setPendingApprovals({ pendingRegistrations: [], pendingPropertyAssignments: [] });
    intendedRouteRef.current = null;
    setSelectedApartmentId(null);
    setSelectedBlockId(null);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
    _setPropertyActiveTab('blocks');
    _setSettingsActiveTab('categories');
    setActivePage('dashboard');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/login');
    }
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

    try {
      const created = await adminApi.createServiceCategory({
        name: trimmed,
        description: description.trim(),
        status: status || 'Active'
      });
      const normalized = normalizeServiceCategory(
        created || { id: `sc-${Date.now()}`, name: trimmed, description: description.trim(), status }
      );
      setServiceCategories((prev) => [...prev, normalized]);
      addToast(`Service category "${trimmed}" created successfully.`);
      return normalized;
    } catch (err) {
      addToast(err.message || 'Failed to create service category.', 'error');
      return null;
    }
  };

  const allCategoryNames = useMemo(() => {
    return serviceCategories
      .filter((c) => c.status === 'Active')
      .map((c) => c.name);
  }, [serviceCategories]);

  const updateServiceCategory = async (id, updatedFields) => {
    const current = serviceCategories.find((c) => c.id === id);
    if (!current) return false;
    const payload = {
      name: (updatedFields.name !== undefined ? updatedFields.name : current.name).trim(),
      description: (updatedFields.description !== undefined
        ? updatedFields.description
        : current.description || ''
      ).trim(),
      status: updatedFields.status !== undefined ? updatedFields.status : current.status
    };

    try {
      const updated = await adminApi.updateServiceCategory(id, payload);
      setServiceCategories((prev) =>
        prev.map((cat) =>
          cat.id === id
            ? normalizeServiceCategory({ ...cat, ...payload, ...(updated || {}) })
            : cat
        )
      );
      addToast('Service category updated successfully.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update service category.', 'error');
      return false;
    }
  };

  const toggleServiceCategoryStatus = async (id) => {
    const target = serviceCategories.find((c) => c.id === id);
    if (!target) return false;
    try {
      const updated = await adminApi.toggleServiceCategoryStatus(id);
      const nextStatus =
        updated?.status || (target.status === 'Active' ? 'Inactive' : 'Active');
      setServiceCategories((prev) =>
        prev.map((cat) => (cat.id === id ? { ...cat, status: nextStatus } : cat))
      );
      addToast(`Service category "${target.name}" is now ${nextStatus}.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to toggle service category status.', 'error');
      return false;
    }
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
    try {
      await adminApi.deleteServiceCategory(id);
      setServiceCategories((prev) => prev.filter((c) => c.id !== id));
      addToast(`Service category "${target.name}" removed.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete service category.', 'error');
      return false;
    }
  };

  // ==========================================
  // MASTER LOOKUPS CONFIGURATION ACTIONS
  // ==========================================

  const syncLookupGroup = async (group, nextValues, setter, successMsg) => {
    try {
      const res = await adminApi.updateLookupGroup(group, nextValues);
      setter(nextValues);
      if (res && typeof res === 'object' && !Array.isArray(res)) {
        applyLookups(res);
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

  const addRwaRole = async (roleName) => {
    const trimmed = (roleName || '').trim();
    if (!trimmed) {
      addToast('Role name is required.', 'warning');
      return false;
    }
    if (rwaRoles.some((r) => r.toLowerCase() === trimmed.toLowerCase())) {
      addToast(`Role "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'RwaRoles',
      [...rwaRoles, trimmed],
      setRwaRoles,
      `RWA role "${trimmed}" added.`
    );
  };

  const updateRwaRole = async (oldRole, updatedRole) => {
    const trimmed = (updatedRole || '').trim();
    if (!trimmed) return false;
    if (
      oldRole.toLowerCase() !== trimmed.toLowerCase() &&
      rwaRoles.some((r) => r.toLowerCase() === trimmed.toLowerCase())
    ) {
      addToast(`Role "${trimmed}" already exists.`, 'warning');
      return false;
    }
    return syncLookupGroup(
      'RwaRoles',
      rwaRoles.map((r) => (r === oldRole ? trimmed : r)),
      setRwaRoles,
      `RWA role updated to "${trimmed}".`
    );
  };

  const deleteRwaRole = async (roleName) => {
    if (rwaRoles.length <= 1) {
      addToast('At least one RWA role must remain configured.', 'warning');
      return false;
    }
    return syncLookupGroup(
      'RwaRoles',
      rwaRoles.filter((r) => r !== roleName),
      setRwaRoles,
      `RWA role "${roleName}" removed.`
    );
  };

  // ==========================================
  // ADMIN PROFILE & PREFERENCES
  // ==========================================

  const updateAdminProfile = async ({ name, email, role, phone, title }) => {
    const trimmedName = (name || currentUser.name).trim();
    const trimmedEmail = (email || currentUser.email).trim();
    const nextTitle = (title || role || currentUser.title || currentUser.role || 'Super Admin').trim();
    const nextPhone = (phone || currentUser.phone || '').trim();

    try {
      const updatedUser = await adminApi.updateProfile({
        name: trimmedName,
        email: trimmedEmail,
        phone: nextPhone,
        title: nextTitle
      });
      const normalized = normalizeUser(
        updatedUser || {
          ...currentUser,
          name: trimmedName,
          email: trimmedEmail,
          phone: nextPhone,
          title: nextTitle,
          role: role || nextTitle
        },
        trimmedEmail
      );
      setCurrentUser(normalized);
      sessionStorage.setItem('bee_admin_user', JSON.stringify(normalized));
      addToast('Admin profile details updated successfully.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update admin profile.', 'error');
      return false;
    }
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

    try {
      await adminApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword
      });
      addToast('Admin password changed successfully.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to change password.', 'error');
      return false;
    }
  };

  const updateAppPreferences = async (newPrefs) => {
    const merged = { ...appPreferences, ...newPrefs };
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

  const setPropertyActiveTab = (tab) => {
    const nextTab = tab || 'blocks';
    _setPropertyActiveTab(nextTab);
    syncUrlFromRoute({
      activePage: 'properties',
      selectedApartmentId,
      selectedBlockId,
      selectedFloorId,
      propertyActiveTab: nextTab
    });
  };

  const setSettingsActiveTab = (tab) => {
    const nextTab = tab || 'categories';
    _setSettingsActiveTab(nextTab);
    syncUrlFromRoute({
      activePage: 'settings',
      settingsActiveTab: nextTab
    });
  };

  const navigateTo = (page, options = {}) => {
    setActivePage(page);
    setIsMobileSidebarOpen(false);

    if (page === 'properties') {
      const shouldResetSelection =
        options.apartmentId === null || (options.apartmentId === undefined && !options.tab);
      const nextApt = shouldResetSelection
        ? null
        : options.apartmentId !== undefined
        ? options.apartmentId
        : selectedApartmentId;
      const nextBlock = shouldResetSelection
        ? null
        : options.apartmentId
        ? (options.blockId || null)
        : selectedBlockId;
      const nextFloor = shouldResetSelection
        ? null
        : options.apartmentId
        ? (options.floorId || null)
        : selectedFloorId;
      const nextTab = options.tab || propertyActiveTab || 'blocks';
      if (shouldResetSelection || options.apartmentId) {
        setSelectedApartmentId(nextApt);
        setSelectedBlockId(nextBlock);
        setSelectedFloorId(nextFloor);
        setSelectedFlatNumber(options.flatNumber || null);
      }
      if (options.tab) {
        _setPropertyActiveTab(nextTab);
      }
      syncUrlFromRoute({
        activePage: 'properties',
        selectedApartmentId: nextApt,
        selectedBlockId: nextBlock,
        selectedFloorId: nextFloor,
        propertyActiveTab: nextTab
      });
    } else {
      syncUrlFromRoute({
        activePage: page,
        settingsActiveTab: page === 'settings' ? settingsActiveTab : 'categories'
      });
    }
  };

  const selectApartment = (aptId) => {
    setActivePage('properties');
    setSelectedApartmentId(aptId);
    setSelectedBlockId(null);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
    _setPropertyActiveTab('blocks');
    syncUrlFromRoute({
      activePage: 'properties',
      selectedApartmentId: aptId,
      selectedBlockId: null,
      selectedFloorId: null,
      propertyActiveTab: 'blocks'
    });
  };

  const selectBlock = (blockId) => {
    setActivePage('properties');
    setSelectedBlockId(blockId);
    setSelectedFloorId(null);
    setSelectedFlatNumber(null);
    syncUrlFromRoute({
      activePage: 'properties',
      selectedApartmentId,
      selectedBlockId: blockId,
      selectedFloorId: null,
      propertyActiveTab
    });
  };

  const selectFloor = (floorId) => {
    setActivePage('properties');
    setSelectedFloorId(floorId);
    setSelectedFlatNumber(null);
    syncUrlFromRoute({
      activePage: 'properties',
      selectedApartmentId,
      selectedBlockId,
      selectedFloorId: floorId,
      propertyActiveTab
    });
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
      syncUrlFromRoute({
        activePage: 'properties',
        selectedApartmentId: null,
        selectedBlockId: null,
        selectedFloorId: null,
        propertyActiveTab: 'blocks'
      });
    } else if (level === 'apartment') {
      setSelectedBlockId(null);
      setSelectedFloorId(null);
      setSelectedFlatNumber(null);
      syncUrlFromRoute({
        activePage: 'properties',
        selectedApartmentId,
        selectedBlockId: null,
        selectedFloorId: null,
        propertyActiveTab
      });
    } else if (level === 'block') {
      setSelectedFloorId(null);
      setSelectedFlatNumber(null);
      syncUrlFromRoute({
        activePage: 'properties',
        selectedApartmentId,
        selectedBlockId,
        selectedFloorId: null,
        propertyActiveTab
      });
    }
  };

  // ==========================================
  // PROPERTY CRUD & STRUCTURE ACTIONS
  // ==========================================

  const buildPropertyCommandPayload = (data) => {
    const isDraft = (data.status || '') === 'Draft';
    const code = (data.code || '').trim();
    const numericArea =
      data.landAreaValue !== undefined && data.landAreaValue !== null && data.landAreaValue !== ''
        ? Number(data.landAreaValue)
        : null;
    const unit = (data.landAreaUnit || '').trim();
    const formattedLandArea =
      numericArea !== null && !Number.isNaN(numericArea) && unit
        ? `${numericArea} ${unit}`
        : (data.landArea || '').trim();

    const apartmentsPayload = Array.isArray(data.apartments)
      ? data.apartments.map((ap, idx) => ({
          id: ap.id || `ap-${idx + 1}`,
          code: (ap.code || '').trim() || `APT-${idx + 1}`,
          name: (ap.name || '').trim(),
          description: (ap.description || '').trim()
        }))
      : [];

    const blocks = (data.blocks || []).map((b, bIdx) => {
      const liftsList = Array.isArray(b.lifts)
        ? b.lifts.map((l, lIdx) => ({
            id: l.id || `lft-${bIdx}-${lIdx}`,
            name: (l.name || '').trim() || `Lift ${lIdx + 1}`,
            liftType: l.liftType || 'Passenger Lift',
            description: (l.description || '').trim(),
            status: l.status || 'Operational'
          }))
        : [];
      const explicitElevators =
        b.elevators !== undefined && b.elevators !== null && b.elevators !== ''
          ? Math.max(0, Number(b.elevators) || 0)
          : liftsList.length;

      return {
        ...b,
        apartmentId: b.apartmentId || null,
        apartmentCode: b.apartmentCode || null,
        code: (b.code || '').trim() || `Block-${(b.name || `${bIdx + 1}`).split(' ')[0]}`,
        wing: b.wing || '',
        elevators: Math.max(explicitElevators, liftsList.length),
        lifts: liftsList,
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
            isHidden: Boolean(f.isHidden),
            activeMaintenance: Number(f.activeMaintenance) || 0
          }))
        }))
      };
    });

    const parkingLevels = Array.isArray(data.parkingLevels)
      ? data.parkingLevels.map((pl, idx) => ({
          id: pl.id || '',
          apartmentId: pl.apartmentId || null,
          apartmentCode: pl.apartmentCode || null,
          blockId: pl.blockId || null,
          name: (pl.name || '').trim() || `Parking Level ${idx + 1}`,
          levelCode: (pl.levelCode || '').trim(),
          sortOrder: Number(pl.sortOrder) || idx + 1,
          twoWheelerCapacity: Math.max(0, Number(pl.twoWheelerCapacity) || 0),
          fourWheelerCapacity: Math.max(0, Number(pl.fourWheelerCapacity) || 0),
          visitorCapacity: Math.max(0, Number(pl.visitorCapacity) || 0),
          slots: Array.isArray(pl.slots)
            ? pl.slots.map((s, sIdx) => ({
                id: s.id || '',
                category: s.category || 'Four-Wheeler Parking',
                slotNumber: (s.slotNumber || '').trim() || `S-${sIdx + 1}`,
                status: s.status || 'Available',
                assignmentScope: s.assignmentScope || 'Unassigned',
                apartmentId: s.apartmentId || null,
                apartmentName: s.apartmentName || null,
                flatId: s.flatId || null,
                flatNumber: s.flatNumber || null,
                assignedTo: s.assignedTo || null
              }))
            : []
        }))
      : [];

    const propertyLifts = Array.isArray(data.lifts)
      ? data.lifts.map((l, lIdx) => ({
          id: l.id || '',
          name: (l.name || '').trim() || `Lift ${lIdx + 1}`,
          liftType: l.liftType || 'Passenger Lift',
          description: (l.description || '').trim(),
          status: l.status || 'Operational'
        }))
      : [];

    const commonAreas = Array.isArray(data.commonAreas)
      ? data.commonAreas.map((ca, caIdx) => ({
          id: ca.id || '',
          name: (ca.name || '').trim() || `Common Area ${caIdx + 1}`,
          category: ca.category || 'Other Common Areas',
          location: (ca.location || '').trim(),
          details: (ca.details || '').trim(),
          status: ca.status || 'Operational'
        }))
      : [];

    const documents = (data.documents || []).map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      fileUrl: unresolveFileUrl(d.rawFileUrl || d.fileUrl || ''),
      fileType: d.fileType || 'application/pdf',
      fileSize: d.fileSize || '—',
      fileSizeBytes: Number(d.fileSizeBytes) || 0,
      description: d.description || '',
      uploadDate: d.uploadDate || new Date().toISOString().split('T')[0]
    }));

    return {
      code,
      name: (data.name || '').trim(),
      tagline: data.tagline || '',
      propertyType: data.propertyType || (isDraft ? '' : 'Residential Apartment'),
      status: data.status || 'Active - Optimal',
      address: data.address || '',
      address2: data.address2 || '',
      city: data.city || '',
      state: data.state || '',
      zip: data.zip || '',
      country: data.country || '',
      mapLink: data.mapLink || '',
      latitude:
        data.latitude !== undefined && data.latitude !== null && data.latitude !== ''
          ? Number(data.latitude)
          : null,
      longitude:
        data.longitude !== undefined && data.longitude !== null && data.longitude !== ''
          ? Number(data.longitude)
          : null,
      image: unresolveFileUrl(data.image || ''),
      additionalImages: Array.isArray(data.additionalImages)
        ? data.additionalImages.filter(Boolean).map(unresolveFileUrl)
        : [],
      builtYear: Number(data.builtYear) || new Date().getFullYear(),
      registrationNumber: data.registrationNumber || '',
      landArea: formattedLandArea,
      landAreaValue: numericArea !== null && !Number.isNaN(numericArea) ? numericArea : null,
      landAreaUnit: unit,
      hasMultipleApartments: Boolean(data.hasMultipleApartments),
      apartments: apartmentsPayload,
      description: data.description || '',
      propertyManager: data.propertyManager || '',
      propertyManagerContact: data.propertyManagerContact || '',
      emergencyContact: data.emergencyContact || '',
      internalNotes: data.internalNotes || '',
      rwaStatus: data.rwaStatus || 'Not Registered',
      blocks,
      documents,
      parkingLevels,
      lifts: propertyLifts,
      commonAreas
    };
  };

  const addProperty = async (newPropertyData) => {
    try {
      const payload = buildPropertyCommandPayload(newPropertyData);
      const created = await adminApi.createProperty(payload);
      const normalized = normalizeProperty(created);
      if (normalized) {
        setApartments((prev) => [normalized, ...prev]);
      }
      if (payload.status === 'Draft') {
        addToast('Property saved as draft.');
      } else {
        addToast('Property added successfully');
      }
      await refreshDashboardAndActivities();
      return normalized?.id || null;
    } catch (err) {
      addToast(err.message || 'Failed to register property.', 'error');
      return null;
    }
  };

  const updateProperty = async (propertyId, updatedData) => {
    const existing = apartments.find((a) => a.id === propertyId);
    try {
      const payload = buildPropertyCommandPayload(updatedData);
      const updated = await adminApi.updateProperty(propertyId, payload);
      const normalized = normalizeProperty(updated);
      if (normalized) {
        setApartments((prev) =>
          prev.map((apt) => (apt.id === propertyId ? normalized : apt))
        );
      } else {
        await hydratePropertyDetail(propertyId);
      }
      if (payload.status === 'Draft') {
        addToast('Property draft updated.');
      } else if (existing?.status === 'Draft') {
        addToast('Property added successfully');
      } else {
        addToast('Property details updated successfully.');
      }
      await refreshDashboardAndActivities();
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update property.', 'error');
      return false;
    }
  };

  const deleteProperty = async (propertyId) => {
    const apt = apartments.find((a) => a.id === propertyId);
    try {
      await adminApi.deleteProperty(propertyId);
      setApartments((prev) => prev.filter((a) => a.id !== propertyId));
      if (selectedApartmentId === propertyId) {
        clearPropertySelection('all');
      }
      addToast(`Property "${apt?.name || 'Selected'}" removed.`);
      await refreshDashboardAndActivities();
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete property.', 'error');
      return false;
    }
  };

  const addBlock = async (apartmentId, blockData) => {
    try {
      await adminApi.addBlock(apartmentId, {
        name: blockData.name,
        wing: blockData.wing || '',
        floorsCount: Number(blockData.floorsCount) || 4,
        flatsPerFloor: Number(blockData.flatsPerFloor) || 4,
        elevators: Number(blockData.elevators) || 2,
        powerBackup: blockData.powerBackup || '100% DG Backed',
        security: blockData.security || 'Biometric + CCTV',
        status: blockData.status || 'Operational'
      });
      await hydratePropertyDetail(apartmentId);
      await refreshDashboardAndActivities();
      addToast(`Block "${blockData.name}" added successfully.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to add block.', 'error');
      return false;
    }
  };

  const updateBlock = async (apartmentId, blockId, blockData) => {
    try {
      const existingBlock = apartments
        .find((a) => a.id === apartmentId)
        ?.blocks?.find((b) => b.id === blockId);

      await adminApi.updateBlock(apartmentId, blockId, {
        name: blockData.name,
        wing: blockData.wing ?? existingBlock?.wing ?? '',
        elevators: Number(blockData.elevators ?? existingBlock?.elevators) || 2,
        powerBackup: blockData.powerBackup ?? existingBlock?.powerBackup ?? '100% DG Backed',
        security: blockData.security ?? existingBlock?.security ?? 'Biometric + CCTV',
        status: blockData.status || 'Operational'
      });
      await hydratePropertyDetail(apartmentId);
      addToast('Block details updated.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update block.', 'error');
      return false;
    }
  };

  const deleteBlock = async (apartmentId, blockId) => {
    try {
      await adminApi.deleteBlock(apartmentId, blockId);
      await hydratePropertyDetail(apartmentId);
      if (selectedBlockId === blockId) {
        setSelectedBlockId(null);
        setSelectedFloorId(null);
      }
      await refreshDashboardAndActivities();
      addToast('Block removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete block.', 'error');
      return false;
    }
  };

  const addFloor = async (apartmentId, blockId, floorData) => {
    try {
      const apt = apartments.find((a) => a.id === apartmentId);
      const block = apt?.blocks?.find((b) => b.id === blockId);
      const nextFloorNum =
        Number(floorData.floorNumber) || (block?.floors?.length || 0) + 1;

      await adminApi.addFloor(apartmentId, blockId, {
        floorNumber: nextFloorNum,
        name: floorData.name || `Floor ${nextFloorNum}`,
        flatsCount: Number(floorData.flatsCount) || 4
      });
      await hydratePropertyDetail(apartmentId);
      await refreshDashboardAndActivities();
      addToast('New floor and flats configured successfully.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to add floor.', 'error');
      return false;
    }
  };

  const deleteFloor = async (apartmentId, blockId, floorId) => {
    try {
      await adminApi.deleteFloor(apartmentId, blockId, floorId);
      await hydratePropertyDetail(apartmentId);
      if (selectedFloorId === floorId) {
        setSelectedFloorId(null);
      }
      await refreshDashboardAndActivities();
      addToast('Floor removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete floor.', 'error');
      return false;
    }
  };

  const addFlat = async (apartmentId, blockId, floorId, flatData) => {
    try {
      await adminApi.addFlat(apartmentId, blockId, floorId, {
        number: String(flatData.number),
        status: flatData.status || 'Vacant',
        bhkType: flatData.bhkType || null,
        carpetAreaSqFt: flatData.carpetAreaSqFt ? Number(flatData.carpetAreaSqFt) : null,
        residentType: flatData.status === 'Occupied' ? flatData.residentType : null,
        residentName: flatData.status === 'Occupied' ? flatData.residentName : null,
        phone: flatData.status === 'Occupied' ? flatData.phone : null,
        email: flatData.status === 'Occupied' ? flatData.email : null
      });
      await hydratePropertyDetail(apartmentId);
      await refreshDashboardAndActivities();
      addToast(`Flat ${flatData.number} added successfully.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to add flat.', 'error');
      return false;
    }
  };

  const deleteFlat = async (apartmentId, blockId, floorId, flatNumber) => {
    try {
      await adminApi.deleteFlat(apartmentId, blockId, floorId, flatNumber);
      await hydratePropertyDetail(apartmentId);
      await refreshDashboardAndActivities();
      addToast(`Flat ${flatNumber} removed.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to remove flat.', 'error');
      return false;
    }
  };

  const updateFlatResident = async (apartmentId, blockId, floorId, flatNumber, residentData) => {
    try {
      const payload = {
        status: residentData.status,
        residentType: residentData.status === 'Occupied' ? residentData.residentType : null,
        residentName: residentData.status === 'Occupied' ? residentData.residentName : null,
        phone: residentData.status === 'Occupied' ? residentData.phone : null,
        email: residentData.status === 'Occupied' ? residentData.email : null
      };
      await adminApi.updateFlatResident(apartmentId, blockId, floorId, flatNumber, payload);
      await hydratePropertyDetail(apartmentId);
      setFlatDetailModalData((prev) =>
        prev &&
        prev.apartment.id === apartmentId &&
        prev.block.id === blockId &&
        String(prev.flat.number) === String(flatNumber)
          ? { ...prev, flat: { ...prev.flat, ...payload } }
          : prev
      );
      await refreshDashboardAndActivities();
      addToast(`Flat ${flatNumber} resident record updated successfully.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update flat resident.', 'error');
      return false;
    }
  };

  // Property Documents Actions
  const addPropertyDocument = async (apartmentId, docData) => {
    try {
      const created = await adminApi.addPropertyDocument(apartmentId, {
        name: docData.name,
        category: docData.category,
        fileUrl: docData.rawFileUrl || docData.fileUrl || '',
        fileType: docData.fileType || 'application/pdf',
        fileSize: docData.fileSize || '2.4 MB',
        fileSizeBytes: Number(docData.fileSizeBytes) || 0,
        description: docData.description || ''
      });
      await hydratePropertyDetail(apartmentId);
      addToast(`Document "${created?.name || docData.name}" uploaded successfully.`);
      return created || true;
    } catch (err) {
      addToast(err.message || 'Failed to upload property document.', 'error');
      return null;
    }
  };

  const deletePropertyDocument = async (apartmentId, docId) => {
    try {
      await adminApi.deletePropertyDocument(apartmentId, docId);
      await hydratePropertyDetail(apartmentId);
      addToast('Document removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete property document.', 'error');
      return false;
    }
  };

  // RWA Management Actions
  const updateRWA = async (apartmentId, rwaData) => {
    try {
      await adminApi.savePropertyRwa(apartmentId, {
        status: rwaData.status || 'Active',
        name: rwaData.name || '',
        regNumber: rwaData.regNumber || '',
        regDate: rwaData.regDate || '',
        president: rwaData.president || '',
        secretary: rwaData.secretary || '',
        treasurer: rwaData.treasurer || '',
        contactPhone: rwaData.contactPhone || '',
        contactEmail: rwaData.contactEmail || '',
        officeHours: rwaData.officeHours || '',
        username: rwaData.credentials?.username || rwaData.username || '',
        password: rwaData.password || '',
        committee: (rwaData.committee || []).map((m) => ({
          id: m.id,
          propertyId: m.propertyId || apartmentId,
          propertyName: m.propertyName || '',
          blockId: m.blockId || null,
          blockName: m.blockName || '',
          name: m.name,
          role: m.role,
          flat: m.flat || '',
          phone: m.phone || '',
          email: m.email || '',
          status: m.status === 'Inactive' ? 'Inactive' : 'Active',
          membershipStartDate: m.membershipStartDate || '',
          membershipEndDate: m.membershipEndDate || ''
        }))
      });
      await hydratePropertyDetail(apartmentId);
      await refreshDashboardAndActivities();
      addToast('RWA Association information updated successfully.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update RWA details.', 'error');
      return false;
    }
  };

  const updateRwaStatus = async (apartmentId, status) => {
    try {
      await adminApi.updatePropertyRwaStatus(apartmentId, status);
      await hydratePropertyDetail(apartmentId);
      addToast(`RWA status updated to ${status}.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update RWA status.', 'error');
      return false;
    }
  };

  const addRwaCommitteeMember = async (apartmentId, member) => {
    try {
      await adminApi.addRwaCommitteeMember(apartmentId, {
        memberPropertyId: member.propertyId || apartmentId,
        propertyName: member.propertyName || '',
        blockId: member.blockId || null,
        blockName: member.blockName || '',
        name: member.name,
        role: member.role,
        flat: member.flat || '',
        phone: member.phone || '',
        email: member.email || '',
        status: member.status === 'Inactive' ? 'Inactive' : 'Active',
        membershipStartDate: member.membershipStartDate || '',
        membershipEndDate: member.membershipEndDate || ''
      });
      await hydratePropertyDetail(apartmentId);
      addToast('Committee member added.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to add committee member.', 'error');
      return false;
    }
  };

  const deleteRwaCommitteeMember = async (apartmentId, memberId) => {
    try {
      await adminApi.deleteRwaCommitteeMember(apartmentId, memberId);
      await hydratePropertyDetail(apartmentId);
      addToast('Committee member removed.', 'info');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to remove committee member.', 'error');
      return false;
    }
  };

  // ==========================================
  // AGENCY ONBOARDING & CRUD ACTIONS
  // ==========================================

  const buildAgencyCommandPayload = (agencyData) => {
    const isDraft = (agencyData.registrationStatus || '') === 'Draft';
    const name = (agencyData.name || agencyData.company?.name || '').trim();
    const initials =
      agencyData.logoText ||
      (name
        ? name
            .split(' ')
            .filter(Boolean)
            .map((w) => w[0])
            .slice(0, 4)
            .join('')
            .toUpperCase()
        : '');

    const company = agencyData.company
      ? {
          ...agencyData.company,
          yearOfEstablishment: Number(agencyData.company.yearOfEstablishment) || 0,
          numberOfEmployees: Number(agencyData.company.numberOfEmployees) || 0
        }
      : undefined;

    const services = (agencyData.services || []).map((s) => ({
      ...s,
      experienceYears: Number(s.experienceYears ?? s.yearsOfExperience) || 0
    }));

    const documents = (agencyData.documents || []).map((d) => ({
      ...d,
      fileUrl: unresolveFileUrl(d.rawFileUrl || d.fileUrl || ''),
      fileSizeBytes: Number(d.fileSizeBytes) || 0
    }));

    const propertyAssignments = Array.isArray(agencyData.propertyAssignments)
      ? agencyData.propertyAssignments.map((pa) => ({
          ...pa,
          id: pa.id ? String(pa.id) : '',
          organization: pa.organization || 'Bee Property Management',
          propertyId: String(pa.propertyId || ''),
          propertyName: pa.propertyName || '',
          propertyCode: pa.propertyCode || '',
          propertyType: pa.propertyType || '',
          propertyAddress: pa.propertyAddress || '',
          city: pa.city || '',
          state: pa.state || '',
          assignmentType: pa.assignmentType || 'Property Assignment',
          assignedBlocks: Array.isArray(pa.assignedBlocks) ? pa.assignedBlocks : [],
          assignedFloorsZones: pa.assignedFloorsZones || '',
          assignedFacilitiesAreas: Array.isArray(pa.assignedFacilitiesAreas)
            ? pa.assignedFacilitiesAreas
            : [],
          startDate: pa.startDate || new Date().toISOString().split('T')[0],
          endDate: pa.endDate || '',
          requestedServices: Array.isArray(pa.requestedServices) ? pa.requestedServices : [],
          approvedServices: Array.isArray(pa.approvedServices) ? pa.approvedServices : [],
          approvedBlocks: Array.isArray(pa.approvedBlocks) ? pa.approvedBlocks : [],
          propertyContactPerson: pa.propertyContactPerson || '',
          propertyContactNumber: pa.propertyContactNumber || '',
          propertyManagerSponsor: pa.propertyManagerSponsor || '',
          supportingDocs: Array.isArray(pa.supportingDocs) ? pa.supportingDocs : [],
          reason: pa.reason || '',
          reviewer: pa.reviewer || '',
          comments: pa.comments || '',
          restrictions: pa.restrictions || '',
          status: pa.status || (isDraft ? 'Draft' : 'Submitted for Approval')
        }))
      : undefined;

    const fullName = (
      agencyData.agent?.fullName ||
      `${agencyData.agent?.firstName || ''} ${agencyData.agent?.lastName || ''}`.trim()
    ).trim();
    const nameParts = fullName ? fullName.split(/\s+/) : [];
    const agent = agencyData.agent
      ? {
          ...agencyData.agent,
          firstName: agencyData.agent.firstName || nameParts[0] || '',
          lastName: agencyData.agent.lastName || nameParts.slice(1).join(' ')
        }
      : undefined;

    const categories =
      Array.isArray(agencyData.categories) && agencyData.categories.filter(Boolean).length > 0
        ? agencyData.categories.filter(Boolean)
        : [agencyData.category || services[0]?.category].filter(Boolean);

    return {
      ...agencyData,
      name,
      category: agencyData.category || categories[0] || services[0]?.category || '',
      categories,
      logoText: initials,
      contactPerson:
        fullName ||
        agencyData.contactPerson ||
        `${agencyData.agent?.firstName || ''} ${agencyData.agent?.lastName || ''}`.trim() ||
        '',
      phone:
        agencyData.phone ||
        agencyData.agent?.phone ||
        agencyData.company?.companyPhone ||
        '',
      email:
        agencyData.email ||
        agencyData.agent?.email ||
        agencyData.company?.companyEmail ||
        '',
      agreementStatus: isDraft
        ? 'Draft'
        : agencyData.agreementStatus ||
          (agencyData.registrationStatus === 'Approved for Property Assignment'
            ? 'Approved (Eligible for Property Assignment)'
            : `Registration ${agencyData.registrationStatus || 'Submitted'}`),
      availabilityStatus: agencyData.availabilityStatus || (isDraft ? '' : 'Available'),
      totalPersonnel: Number(agencyData.totalPersonnel) || Number(company?.numberOfEmployees) || 0,
      allocatedPersonnel: Number(agencyData.allocatedPersonnel) || 0,
      availablePersonnel:
        agencyData.availablePersonnel !== undefined && agencyData.availablePersonnel !== ''
          ? Number(agencyData.availablePersonnel)
          : Number(agencyData.totalPersonnel) || Number(company?.numberOfEmployees) || 0,
      onLeavePersonnel: Number(agencyData.onLeavePersonnel) || 0,
      activeAssignmentsCount:
        propertyAssignments !== undefined
          ? propertyAssignments.filter((pa) =>
              ['Approved', 'Approved with Restrictions', 'Active'].includes(pa.status)
            ).length
          : Number(agencyData.activeAssignmentsCount) || 0,
      registrationStatus: agencyData.registrationStatus || 'Submitted',
      submissionDate: agencyData.submissionDate || new Date().toISOString().split('T')[0],
      termsAccepted: Boolean(agencyData.termsAccepted),
      declarationAccepted: Boolean(agencyData.declarationAccepted),
      agent,
      company,
      services,
      documents,
      propertyAssignments
    };
  };

  const addAgency = async (agencyData) => {
    try {
      const payload = buildAgencyCommandPayload(agencyData);
      const created = await adminApi.createAgency(payload);
      const normalized = normalizeAgency(created);
      if (normalized) {
        setAgencies((prev) => [normalized, ...prev]);
      }
      if (payload.registrationStatus === 'Draft') {
        addToast('Agency saved as draft.');
      } else {
        addToast('Agency added successfully');
      }
      await refreshDashboardAndActivities();
      return normalized?.id || null;
    } catch (err) {
      addToast(err.message || 'Failed to create agency.', 'error');
      return null;
    }
  };

  const updateAgency = async (agencyId, updatedData) => {
    const existing = agencies.find((a) => a.id === agencyId) || {};
    const wasDraft = existing?.registrationStatus === 'Draft';
    try {
      const payload = buildAgencyCommandPayload({ ...existing, ...updatedData, id: agencyId });
      const updated = await adminApi.updateAgency(agencyId, payload);
      const normalized = normalizeAgency(updated, existing);
      if (normalized) {
        setAgencies((prev) =>
          prev.map((ag) => (ag.id === agencyId ? normalized : ag))
        );
      } else {
        await hydrateAgencyDetail(agencyId);
      }
      if (payload.registrationStatus === 'Draft') {
        addToast('Agency draft updated.');
      } else if (wasDraft) {
        addToast('Agency added successfully');
      } else {
        addToast('Agency profile updated successfully.');
      }
      await refreshDashboardAndActivities();
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update agency.', 'error');
      return false;
    }
  };

  const deleteAgency = async (agencyId) => {
    const ag = agencies.find((a) => a.id === agencyId);
    try {
      await adminApi.deleteAgency(agencyId);
      setAgencies((prev) => prev.filter((a) => a.id !== agencyId));
      if (agencyDetailModalId === agencyId) {
        setAgencyDetailModalId(null);
      }
      addToast(`Agency "${ag?.name || 'Selected'}" deleted.`);
      await refreshDashboardAndActivities();
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete agency.', 'error');
      return false;
    }
  };

  const reviewAgencyRegistration = async (
    agencyId,
    decision,
    comments,
    changesRequested = null
  ) => {
    const ag = agencies.find((a) => a.id === agencyId);
    try {
      const updated = await adminApi.reviewAgencyRegistration(agencyId, {
        decision,
        comments: comments || 'Reviewed by administrator.',
        changesRequested: changesRequested || null
      });
      if (updated) {
        setAgencies((prev) =>
          prev.map((a) => (a.id === agencyId ? normalizeAgency(updated, a) : a))
        );
      } else {
        await hydrateAgencyDetail(agencyId);
      }
      await refreshDashboardAndActivities();
      addToast(`Registration decision "${decision}" recorded for ${ag?.name || 'agency'}.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to submit registration review.', 'error');
      return false;
    }
  };

  // Personnel CRUD
  const addAgencyPersonnel = async (agencyId, personnelData) => {
    try {
      await adminApi.addAgencyPersonnel(agencyId, {
        name: personnelData.name,
        role: personnelData.role || 'Field Technician',
        experience: personnelData.experience || '5 yrs',
        phone: personnelData.phone || '',
        email: personnelData.email || '',
        status: personnelData.status || 'Available',
        currentShift: personnelData.currentShift || 'Unassigned'
      });
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast(`Personnel "${personnelData.name}" added to roster.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to add personnel.', 'error');
      return false;
    }
  };

  const updateAgencyPersonnel = async (agencyId, personnelId, personnelData) => {
    try {
      await adminApi.updateAgencyPersonnel(agencyId, personnelId, {
        name: personnelData.name,
        role: personnelData.role,
        experience: personnelData.experience,
        phone: personnelData.phone,
        email: personnelData.email,
        status: personnelData.status,
        currentShift: personnelData.currentShift
      });
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast('Personnel record updated.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update personnel.', 'error');
      return false;
    }
  };

  const deleteAgencyPersonnel = async (agencyId, personnelId) => {
    try {
      await adminApi.deleteAgencyPersonnel(agencyId, personnelId);
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast('Personnel removed from agency.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to remove personnel.', 'error');
      return false;
    }
  };

  // Property Assignment (Stage 2) & Approval
  const requestPropertyAssignment = async (agencyId, assignmentData) => {
    try {
      const created = await adminApi.requestPropertyAssignment(agencyId, {
        propertyId: assignmentData.propertyId,
        propertyName: assignmentData.propertyName,
        propertyCode: assignmentData.propertyCode,
        propertyType: assignmentData.propertyType,
        propertyAddress: assignmentData.propertyAddress,
        city: assignmentData.city,
        state: assignmentData.state,
        organization: assignmentData.organization || 'Bee Property / Zivion Management',
        assignmentType: assignmentData.assignmentType || 'Single Property',
        assignedBlocks: assignmentData.assignedBlocks || [],
        assignedFloorsZones: assignmentData.assignedFloorsZones || '',
        assignedFacilitiesAreas: assignmentData.assignedFacilitiesAreas || [],
        startDate: assignmentData.startDate,
        endDate: assignmentData.endDate || null,
        requestedServices: assignmentData.requestedServices || [],
        propertyContactPerson: assignmentData.propertyContactPerson || '',
        propertyContactNumber: assignmentData.propertyContactNumber || '',
        propertyManagerSponsor: assignmentData.propertyManagerSponsor || 'Property Manager',
        supportingDocs: assignmentData.supportingDocs || [],
        reason: assignmentData.reason || ''
      });
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast(`Property assignment request submitted for ${assignmentData.propertyName}.`);
      return created?.id || null;
    } catch (err) {
      addToast(err.message || 'Failed to request property assignment.', 'error');
      return null;
    }
  };

  const reviewPropertyAssignment = async (agencyId, assignmentId, decisionData) => {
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

    try {
      await adminApi.reviewPropertyAssignment(agencyId, assignmentId, {
        decision,
        approvedServices,
        approvedBlocks,
        approvedStartDate,
        approvedEndDate,
        comments,
        rejectionReason,
        restrictions,
        checklist
      });
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast(`Property assignment ${decision} confirmed.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to review property assignment.', 'error');
      return false;
    }
  };

  const revokePropertyAssignment = async (agencyId, assignmentId) => {
    try {
      await adminApi.revokePropertyAssignment(agencyId, assignmentId);
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast('Property assignment revoked.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to revoke property assignment.', 'error');
      return false;
    }
  };

  const addAgencyService = async (agencyId, serviceData) => {
    try {
      const created = await adminApi.addAgencyService(agencyId, {
        category: serviceData.category,
        specialization: serviceData.specialization,
        description: serviceData.description || '',
        coverageArea: serviceData.coverageArea || 'All Residential Zones',
        yearsOfExperience: Number(serviceData.experienceYears ?? serviceData.yearsOfExperience) || 1,
        certifications: serviceData.certifications || '',
        availability: serviceData.availability || 'Standard Working Hours'
      });
      await hydrateAgencyDetail(agencyId);
      addToast('Service capability added.');
      return created || true;
    } catch (err) {
      addToast(err.message || 'Failed to add service.', 'error');
      return null;
    }
  };

  const deleteAgencyService = async (agencyId, serviceId) => {
    try {
      await adminApi.deleteAgencyService(agencyId, serviceId);
      await hydrateAgencyDetail(agencyId);
      addToast('Service removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to remove service.', 'error');
      return false;
    }
  };

  const addAgencyDocument = async (agencyId, docData) => {
    try {
      const created = await adminApi.addAgencyDocument(agencyId, {
        documentType: docData.documentType,
        fileName: docData.fileName,
        fileUrl: docData.rawFileUrl || docData.fileUrl || '',
        fileType: docData.fileType || 'application/pdf',
        fileSizeBytes: Number(docData.fileSizeBytes) || 0,
        expiryDate: docData.expiryDate || null,
        remarks: docData.remarks || '',
        description: docData.description || '',
        verificationStatus: docData.verificationStatus || 'Submitted'
      });
      await hydrateAgencyDetail(agencyId);
      addToast('Agency document uploaded.');
      return created || true;
    } catch (err) {
      addToast(err.message || 'Failed to upload agency document.', 'error');
      return null;
    }
  };

  const deleteAgencyDocument = async (agencyId, documentId) => {
    try {
      await adminApi.deleteAgencyDocument(agencyId, documentId);
      await hydrateAgencyDetail(agencyId);
      addToast('Agency document removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete agency document.', 'error');
      return false;
    }
  };

  // ==========================================
  // MAINTENANCE & SECURITY ALLOCATIONS
  // ==========================================

  const assignAgencyToMaintenance = async (
    maintenanceId,
    agencyId,
    personnelNames,
    scheduledDate,
    scheduledTime
  ) => {
    const agency = agencies.find((ag) => ag.id === agencyId);
    try {
      const updated = await adminApi.allocateMaintenanceTicket(maintenanceId, {
        agencyId,
        personnelNames,
        scheduledDate,
        scheduledTimeSlot: scheduledTime
      });
      if (updated) {
        setMaintenanceRequests((prev) =>
          prev.map((req) =>
            req.id === maintenanceId ? normalizeMaintenance(updated, req) : req
          )
        );
      } else {
        await hydrateMaintenanceDetail(maintenanceId);
      }
      await hydrateAgencyDetail(agencyId);
      await refreshDashboardAndActivities();
      addToast(`Assigned ${agency?.name || 'agency'} to ticket successfully.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to allocate agency to maintenance ticket.', 'error');
      return false;
    }
  };

  const updateMaintenanceStatus = async (maintenanceId, newStatus) => {
    try {
      await adminApi.updateMaintenanceStatus(maintenanceId, newStatus);
      await hydrateMaintenanceDetail(maintenanceId);
      await refreshDashboardAndActivities();
      addToast(`Status updated to "${newStatus}".`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update maintenance status.', 'error');
      return false;
    }
  };

  const addMaintenanceFeedback = async (maintenanceId, feedbackData) => {
    try {
      const created = await adminApi.addMaintenanceFeedback(maintenanceId, {
        adminName: feedbackData.adminName || currentUser?.name || 'Sarah Jenkins',
        message: feedbackData.message,
        status: feedbackData.status || 'Sent'
      });
      const detail = await hydrateMaintenanceDetail(maintenanceId);
      const reqTitle = detail?.title || 'Maintenance Request';
      addToast(`Feedback sent for "${reqTitle}".`);
      return created || true;
    } catch (err) {
      addToast(err.message || 'Failed to send maintenance feedback.', 'error');
      return null;
    }
  };

  const createMaintenanceRequest = async (newRequestData) => {
    try {
      const payloadAttachments = Array.isArray(newRequestData.attachments)
        ? newRequestData.attachments
            .filter((att) => att && (att.rawUrl || att.url))
            .map((att, idx) => ({
              id: att.id || `att-${idx + 1}`,
              url: unresolveFileUrl(att.rawUrl || att.url),
              fileName: att.fileName || 'attachment',
              fileType: att.fileType || '',
              fileSizeFormatted: att.fileSizeFormatted || ''
            }))
        : [];

      const isDraftSave =
        String(newRequestData.status || '').trim().toLowerCase() === 'draft';
      const created = await adminApi.createMaintenanceTicket({
        title: newRequestData.title || '',
        description: newRequestData.description || '',
        category: newRequestData.category || '',
        apartmentId: newRequestData.apartmentId,
        apartmentName: newRequestData.apartmentName || '',
        blockId: newRequestData.blockId || null,
        blockName: newRequestData.blockName || null,
        floorId: newRequestData.floorId || null,
        flatNumber: null,
        locationDescription:
          newRequestData.locationDescription ||
          [newRequestData.blockName, newRequestData.floorName].filter(Boolean).join(', '),
        priority: newRequestData.priority || 'Normal',
        status: isDraftSave ? 'Draft' : 'Reported',
        reportedDate: newRequestData.reportedDate || new Date().toISOString().split('T')[0],
        reportedBy: newRequestData.reportedBy || currentUser?.name || 'Admin Portal',
        attachments: payloadAttachments
      });

      const normalized = normalizeMaintenance(created, {
        ...newRequestData,
        flatNumber: null
      });

      try {
        const listRes = await adminApi.getMaintenanceTickets({ pageSize: 100 });
        const items = Array.isArray(listRes?.items)
          ? listRes.items
          : Array.isArray(listRes)
          ? listRes
          : [];
        if (items.length > 0) {
          setMaintenanceRequests(items.map((item) => normalizeMaintenance(item)));
        } else if (normalized) {
          setMaintenanceRequests((prev) => [normalized, ...prev]);
        }
      } catch {
        if (normalized) {
          setMaintenanceRequests((prev) => [normalized, ...prev]);
        }
      }

      if (newRequestData.apartmentId) {
        await hydratePropertyDetail(newRequestData.apartmentId);
      }
      await refreshDashboardAndActivities();
      addToast(
        isDraftSave
          ? 'Maintenance issue saved as draft.'
          : 'Maintenance issue reported successfully.'
      );
      return { success: true, data: normalized };
    } catch (err) {
      const errorMessage = err?.message || 'Failed to create maintenance ticket.';
      addToast(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  const updateMaintenanceRequest = async (maintenanceId, updatedData) => {
    try {
      const payloadAttachments = Array.isArray(updatedData.attachments)
        ? updatedData.attachments
            .filter((att) => att && (att.rawUrl || att.url))
            .map((att, idx) => ({
              id: att.id || `att-${idx + 1}`,
              url: unresolveFileUrl(att.rawUrl || att.url),
              fileName: att.fileName || 'attachment',
              fileType: att.fileType || '',
              fileSizeFormatted: att.fileSizeFormatted || ''
            }))
        : undefined;

      const isDraftSave =
        String(updatedData.status || '').trim().toLowerCase() === 'draft';
      const updated = await adminApi.updateMaintenanceTicket(maintenanceId, {
        ...updatedData,
        ...(payloadAttachments !== undefined ? { attachments: payloadAttachments } : {})
      });
      if (updated) {
        setMaintenanceRequests((prev) =>
          prev.map((m) => (m.id === maintenanceId ? normalizeMaintenance(updated, m) : m))
        );
      }
      if (updatedData.apartmentId) {
        await hydratePropertyDetail(updatedData.apartmentId);
      }
      await refreshDashboardAndActivities();
      addToast(
        isDraftSave
          ? 'Maintenance issue draft updated.'
          : 'Maintenance issue updated.'
      );
      return { success: true, data: updated };
    } catch (err) {
      const errorMessage = err?.message || 'Failed to update maintenance ticket.';
      addToast(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  const sendNotification = async ({ title, message, targetPortal = 'All', propertyId = null }) => {
    try {
      const created = await adminApi.addNotification({
        title: (title || '').trim(),
        message: (message || '').trim(),
        targetPortal,
        propertyId,
        notificationType: 'info',
        relatedType: 'admin_broadcast'
      });
      const listRes = await adminApi.getNotifications({ limit: 50 }).catch(() => null);
      if (Array.isArray(listRes)) {
        setNotifications(listRes);
      } else if (created) {
        setNotifications((prev) => [created, ...prev]);
      }
      addToast('Notification sent successfully.');
      return { success: true, data: created };
    } catch (err) {
      const errorMessage = err?.message || 'Failed to send notification.';
      addToast(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  const deleteMaintenanceRequest = async (maintenanceId) => {
    try {
      await adminApi.deleteMaintenanceTicket(maintenanceId);
      setMaintenanceRequests((prev) => prev.filter((m) => m.id !== maintenanceId));
      await refreshDashboardAndActivities();
      addToast('Maintenance ticket deleted.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete maintenance ticket.', 'error');
      return false;
    }
  };

  const allocateSecurity = async (deployment) => {
    try {
      const created = await adminApi.createSecurityDeployment({
        apartmentId: deployment.apartmentId,
        agencyId: deployment.agencyId,
        blockName: deployment.blockName,
        shift: deployment.shift,
        requiredGuards: Number(deployment.requiredGuards) || 1,
        allocatedGuards: Number(deployment.allocatedGuards) || 1,
        personnelNames: deployment.personnelNames || [],
        startDate: deployment.startDate || new Date().toISOString().split('T')[0],
        endDate: deployment.endDate || null
      });
      if (created) {
        setSecurityDeployments((prev) => [created, ...prev]);
      }
      if (deployment.agencyId) {
        await hydrateAgencyDetail(deployment.agencyId);
      }
      await refreshDashboardAndActivities();
      const aptName =
        created?.apartmentName ||
        apartments.find((a) => a.id === deployment.apartmentId)?.name ||
        'Community';
      addToast(`Security squad deployed for ${aptName}.`);
      return created;
    } catch (err) {
      addToast(err.message || 'Failed to deploy security squad.', 'error');
      return null;
    }
  };

  const updateSecurityDeploymentStatus = async (deploymentId, status) => {
    try {
      await adminApi.updateSecurityDeploymentStatus(deploymentId, status);
      setSecurityDeployments((prev) =>
        prev.map((d) => (d.id === deploymentId ? { ...d, status } : d))
      );
      addToast(`Security deployment status updated to ${status}.`);
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to update deployment status.', 'error');
      return false;
    }
  };

  const deleteSecurityDeployment = async (deploymentId) => {
    try {
      await adminApi.deleteSecurityDeployment(deploymentId);
      setSecurityDeployments((prev) => prev.filter((d) => d.id !== deploymentId));
      addToast('Security deployment removed.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to remove security deployment.', 'error');
      return false;
    }
  };

  // Reset backend data to seeded state
  const resetToDefaultData = async () => {
    try {
      await adminApi.resetData();
      clearPropertySelection('all');
      await loadInitialData();
      addToast('All data has been reset to seeded server state.');
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to reset server data.', 'error');
      return false;
    }
  };

  // Calculated System Metrics for Dashboard & Headers (merged with live backend metrics)
  const metrics = useMemo(() => {
    const activeApartments = apartments.filter((apt) => apt.status !== 'Draft');
    const activeAgenciesList = agencies.filter((a) => a.registrationStatus !== 'Draft');
    let totalBlocks = 0;
    let totalFlats = 0;
    let occupiedFlats = 0;
    let vacantFlats = 0;

    activeApartments.forEach((apt) => {
      totalBlocks += apt.totalBlocks || apt.blocks?.length || 0;
      totalFlats += apt.totalFlats || 0;
      occupiedFlats += apt.occupiedFlats || 0;
      vacantFlats += apt.vacantFlats || 0;
    });

    const activeAgencies = activeAgenciesList.filter(
      (a) =>
        (a.agreementStatus || '').includes('Active') ||
        a.registrationStatus === 'Approved for Property Assignment'
    ).length;

    const availableAgencies = activeAgenciesList.filter(
      (a) =>
        a.availabilityStatus === 'Available' ||
        a.availabilityStatus === 'Partially Available'
    ).length;

    const currentlyAssignedAgencies = activeAgenciesList.filter(
      (a) => (a.allocatedPersonnel || 0) > 0
    ).length;

    const totalAllocatedPersonnel = activeAgenciesList.reduce(
      (acc, a) => acc + (a.allocatedPersonnel || 0),
      0
    );

    let pendingAgencyRegistrations = 0;
    let pendingPropertyAssignments = 0;

    activeAgenciesList.forEach((ag) => {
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
      totalApartments: activeApartments.length || dashboardMetrics?.totalApartments || 0,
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
    notifications,
    sendNotification,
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
    settingsActiveTab,
    setSettingsActiveTab,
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
    newMaintenanceModalContext,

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
    rwaRoles,
    addRwaRole,
    updateRwaRole,
    deleteRwaRole,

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
