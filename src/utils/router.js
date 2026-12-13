const VALID_PAGES = new Set(['dashboard', 'properties', 'agencies', 'settings']);
const VALID_PROPERTY_TABS = new Set(['blocks', 'maintenance', 'documents']);
const VALID_SETTINGS_TABS = new Set(['categories', 'properties', 'agencies', 'account', 'preferences']);

export function parseAdminRoute(
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/dashboard',
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const segments = cleanPath.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  const params = new URLSearchParams(search || '');

  const rawPropTab = params.get('tab') || 'blocks';
  const propertyActiveTab = VALID_PROPERTY_TABS.has(rawPropTab) ? rawPropTab : 'blocks';

  const rawSettingsTab = params.get('tab') || 'categories';
  const settingsActiveTab = VALID_SETTINGS_TABS.has(rawSettingsTab) ? rawSettingsTab : 'categories';

  if (segments.length === 0 || segments[0] === 'dashboard') {
    return {
      activePage: 'dashboard',
      selectedApartmentId: null,
      selectedBlockId: null,
      selectedFloorId: null,
      propertyActiveTab: 'blocks',
      settingsActiveTab: 'categories',
      isLoginPath: false
    };
  }

  if (segments[0] === 'login') {
    return {
      activePage: 'dashboard',
      selectedApartmentId: null,
      selectedBlockId: null,
      selectedFloorId: null,
      propertyActiveTab: 'blocks',
      settingsActiveTab: 'categories',
      isLoginPath: true
    };
  }

  if (segments[0] === 'agencies') {
    return {
      activePage: 'agencies',
      selectedApartmentId: null,
      selectedBlockId: null,
      selectedFloorId: null,
      propertyActiveTab: 'blocks',
      settingsActiveTab: 'categories',
      isLoginPath: false
    };
  }

  if (segments[0] === 'settings') {
    return {
      activePage: 'settings',
      selectedApartmentId: null,
      selectedBlockId: null,
      selectedFloorId: null,
      propertyActiveTab: 'blocks',
      settingsActiveTab,
      isLoginPath: false
    };
  }

  if (segments[0] === 'properties') {
    const selectedApartmentId = segments[1] || null;
    const selectedBlockId = segments[2] === 'blocks' && segments[3] ? segments[3] : null;
    const selectedFloorId =
      selectedBlockId && segments[4] === 'floors' && segments[5] ? segments[5] : null;

    return {
      activePage: 'properties',
      selectedApartmentId,
      selectedBlockId,
      selectedFloorId,
      propertyActiveTab,
      settingsActiveTab: 'categories',
      isLoginPath: false
    };
  }

  const fallbackPage = VALID_PAGES.has(segments[0]) ? segments[0] : 'dashboard';
  return {
    activePage: fallbackPage,
    selectedApartmentId: null,
    selectedBlockId: null,
    selectedFloorId: null,
    propertyActiveTab: 'blocks',
    settingsActiveTab: 'categories',
    isLoginPath: false
  };
}

export function buildAdminUrl({
  isAuthenticated = true,
  activePage = 'dashboard',
  selectedApartmentId = null,
  selectedBlockId = null,
  selectedFloorId = null,
  propertyActiveTab = 'blocks',
  settingsActiveTab = 'categories'
} = {}) {
  if (!isAuthenticated) {
    return '/login';
  }

  if (activePage === 'agencies') {
    return '/agencies';
  }

  if (activePage === 'settings') {
    const query =
      settingsActiveTab && settingsActiveTab !== 'categories'
        ? `?tab=${encodeURIComponent(settingsActiveTab)}`
        : '';
    return `/settings${query}`;
  }

  if (activePage === 'properties') {
    let path = '/properties';
    if (selectedApartmentId) {
      path += `/${encodeURIComponent(String(selectedApartmentId))}`;
      if (selectedBlockId) {
        path += `/blocks/${encodeURIComponent(String(selectedBlockId))}`;
        if (selectedFloorId) {
          path += `/floors/${encodeURIComponent(String(selectedFloorId))}`;
        }
      }
    }
    const query =
      propertyActiveTab && propertyActiveTab !== 'blocks'
        ? `?tab=${encodeURIComponent(propertyActiveTab)}`
        : '';
    return `${path}${query}`;
  }

  return '/dashboard';
}
