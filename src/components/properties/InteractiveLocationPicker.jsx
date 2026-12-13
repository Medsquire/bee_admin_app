import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, MapPin, Loader2, Navigation, X } from 'lucide-react';

export default function InteractiveLocationPicker({
  latitude,
  longitude,
  onLocationSelect
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const searchDebounceRef = useRef(null);
  const searchWrapperRef = useRef(null);
  const searchInputRef = useRef(null);

  const hasValidInputCoords =
    latitude !== '' &&
    latitude !== null &&
    latitude !== undefined &&
    longitude !== '' &&
    longitude !== null &&
    longitude !== undefined &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude));

  // Map view defaults to Hyderabad when no coordinates are set yet, without writing them into form state
  const viewLat = hasValidInputCoords ? parseFloat(latitude) : 17.4401;
  const viewLng = hasValidInputCoords ? parseFloat(longitude) : 78.3489;

  const [currentCoords, setCurrentCoords] = useState(
    hasValidInputCoords ? { lat: viewLat, lng: viewLng } : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);

  const createCustomPin = () => {
    return L.divIcon({
      className: 'bee-map-pin',
      html: `
        <div style="
          position: relative;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          transform: translate(-17px, -34px);
        ">
          <div style="
            width: 34px;
            height: 34px;
            background: linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%);
            color: #FFFFFF;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.45);
            border: 2.5px solid #FFFFFF;
          ">
            <svg style="transform: rotate(45deg); width: 16px; height: 16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
            </svg>
          </div>
        </div>
      `,
      iconSize: [34, 34],
      iconAnchor: [17, 34]
    });
  };

  // Close suggestions dropdown on outside click inside modal
  useEffect(() => {
    const handleOutside = (e) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const reverseGeocode = async (lat, lng) => {
    // Emit coordinates immediately so form fields update without waiting on network
    onLocationSelect({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      mapLink: `https://www.google.com/maps?q=${lat},${lng}`
    });

    setIsGeocoding(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        const addr = data.address || {};

        const streetParts = [
          addr.house_number,
          addr.road || addr.street || addr.residential || addr.neighbourhood || addr.suburb
        ].filter(Boolean);

        const newAddress =
          streetParts.length > 0 ? streetParts.join(' ') : data.display_name?.split(',')[0] || '';
        const newCity = addr.city || addr.town || addr.municipality || addr.suburb || addr.county || '';
        const newState = addr.state || addr.province || '';
        const newZip = addr.postcode || '';
        const newCountry = addr.country || '';

        onLocationSelect({
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          address: newAddress,
          city: newCity,
          state: newState,
          zip: newZip,
          country: newCountry,
          mapLink: `https://www.google.com/maps?q=${lat},${lng}`
        });
      }
    } catch {
      // Coordinate update already emitted above
    } finally {
      setIsGeocoding(false);
    }
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: [viewLat, viewLng],
      zoom: hasValidInputCoords ? 15 : 12,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    const marker = L.marker([viewLat, viewLng], {
      icon: createCustomPin(),
      draggable: true
    }).addTo(map);

    marker.bindPopup(
      `<strong>Selected Property Location</strong><br/>Lat: ${viewLat.toFixed(5)}, Lng: ${viewLng.toFixed(5)}`
    );

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setCurrentCoords({ lat: pos.lat, lng: pos.lng });
      marker.setPopupContent(
        `<strong>Selected Property Location</strong><br/>Lat: ${pos.lat.toFixed(5)}, Lng: ${pos.lng.toFixed(5)}`
      );
      reverseGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      setCurrentCoords({ lat, lng });
      marker.setPopupContent(
        `<strong>Selected Property Location</strong><br/>Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`
      );
      reverseGeocode(lat, lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync marker when latitude / longitude props change externally (e.g., manual input or draft load)
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    if (
      latitude !== '' &&
      latitude !== null &&
      latitude !== undefined &&
      longitude !== '' &&
      longitude !== null &&
      longitude !== undefined
    ) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        const cur = markerRef.current.getLatLng();
        if (Math.abs(cur.lat - lat) > 0.00001 || Math.abs(cur.lng - lng) > 0.00001) {
          markerRef.current.setLatLng([lat, lng]);
          mapInstanceRef.current.setView([lat, lng], Math.max(mapInstanceRef.current.getZoom(), 14));
        }
        markerRef.current.setPopupContent(
          `<strong>Selected Property Location</strong><br/>Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`
        );
        setCurrentCoords({ lat, lng });
      }
    } else {
      setCurrentCoords(null);
    }
  }, [latitude, longitude]);

  const performSearch = async (queryText, openEvenIfEmpty = false) => {
    const q = (queryText || '').trim();
    if (!q) {
      setSearchResults([]);
      setShowDropdown(false);
      setSearchMessage('');
      return;
    }

    setIsSearching(true);
    setSearchMessage('');

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(q)}&limit=6`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data) ? data : [];
        setSearchResults(items);
        setShowDropdown(items.length > 0 || openEvenIfEmpty);
        if (items.length === 0 && openEvenIfEmpty) {
          setSearchMessage('No matching locations found. Try adding city or landmark.');
        }
      } else if (openEvenIfEmpty) {
        setShowDropdown(true);
        setSearchMessage('Location search service returned an error. Please try again.');
      }
    } catch {
      if (openEvenIfEmpty) {
        setShowDropdown(true);
        setSearchMessage('Unable to reach location search service. You can still click or drag the map marker.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleInputChange = (value) => {
    setSearchQuery(value);
    setSearchMessage('');
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    if (!value.trim() || value.trim().length < 3) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }
    searchDebounceRef.current = setTimeout(() => {
      performSearch(value, false);
    }, 350);
  };

  const handleSearchTrigger = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    performSearch(searchQuery, true);
  };

  const handleClearSearch = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    setSearchQuery('');
    setSearchResults([]);
    setShowDropdown(false);
    setSearchMessage('');
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  };

  const selectSearchResult = (item) => {
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.flyTo([lat, lng], 16, { duration: 1.0 });
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setPopupContent(
        `<strong>${item.display_name?.split(',')[0] || 'Selected Location'}</strong><br/>Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`
      );
      setCurrentCoords({ lat, lng });
      setSearchResults([]);
      setShowDropdown(false);
      setSearchMessage('');
      setSearchQuery(item.display_name?.split(',').slice(0, 3).join(',') || searchQuery);

      const addr = item.address || {};
      const streetParts = [
        addr.house_number,
        addr.road || addr.street || addr.residential || addr.neighbourhood || addr.suburb
      ].filter(Boolean);

      const newAddress =
        streetParts.length > 0 ? streetParts.join(' ') : item.display_name?.split(',')[0] || '';
      const newCity = addr.city || addr.town || addr.municipality || addr.suburb || addr.county || '';
      const newState = addr.state || addr.province || '';
      const newZip = addr.postcode || '';
      const newCountry = addr.country || '';

      onLocationSelect({
        source: 'search',
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        address: newAddress,
        city: newCity,
        state: newState,
        zip: newZip,
        country: newCountry,
        mapLink: `https://www.google.com/maps?q=${lat},${lng}`
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
      {/* Top Search Controls Bar (never nested <form> so outer modal form is never submitted) */}
      <div ref={searchWrapperRef} style={{ position: 'relative', width: '100%' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <div className="search-wrapper" style={{ flex: 1, position: 'relative' }}>
            <MapPin size={16} className="search-icon" color="#2563EB" />
            <input
              ref={searchInputRef}
              type="text"
              className="form-input search-input"
              placeholder="Search property address, area, landmark, or city"
              value={searchQuery}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => {
                if (searchResults.length > 0) setShowDropdown(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearchTrigger(e);
                }
              }}
              style={{ width: '100%', paddingLeft: '2.4rem', paddingRight: searchQuery ? '2.25rem' : undefined }}
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-icon-sm"
                onClick={handleClearSearch}
                aria-label="Clear location search"
                title="Clear search text"
                style={{
                  position: 'absolute',
                  right: '0.4rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '26px',
                  height: '26px',
                  padding: 0,
                  borderRadius: '50%',
                  color: 'var(--text-secondary)'
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSearchTrigger}
            disabled={isSearching}
            style={{ fontWeight: 600, minWidth: '96px', height: '38px' }}
          >
            {isSearching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            {isSearching ? 'Searching...' : 'Search'}
          </button>
        </div>

        {/* Search Results Dropdown */}
        {showDropdown && (searchResults.length > 0 || searchMessage) && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              zIndex: 1000,
              backgroundColor: 'var(--bg-card)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              boxShadow: 'var(--shadow-lg)',
              marginTop: '0.35rem',
              maxHeight: '240px',
              overflowY: 'auto'
            }}
          >
            {searchResults.length === 0 ? (
              <div style={{ padding: '0.75rem 0.9rem', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                {searchMessage}
              </div>
            ) : (
              searchResults.map((item, idx) => (
                <button
                  key={`${item.place_id || idx}`}
                  type="button"
                  onClick={() => selectSearchResult(item)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: '0.65rem 0.85rem',
                    fontSize: '0.8125rem',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    borderBottom: idx < searchResults.length - 1 ? '1px solid var(--border-light)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.55rem'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--light-blue)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <Navigation size={14} color="#2563EB" style={{ flexShrink: 0 }} />
                  <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {item.display_name}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Interactive Map Canvas Container */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '320px',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          border: '1.5px solid var(--border-color)',
          boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.05)'
        }}
      >
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />

        {isGeocoding && (
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              zIndex: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              padding: '0.35rem 0.75rem',
              borderRadius: 'var(--radius-full)',
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--primary-blue)',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
          >
            <Loader2 size={13} className="spin" />
            Updating address...
          </div>
        )}

        {currentCoords && (
          <div
            style={{
              position: 'absolute',
              bottom: '10px',
              right: '10px',
              zIndex: 999,
              backgroundColor: 'rgba(15, 23, 42, 0.82)',
              backdropFilter: 'blur(6px)',
              color: '#FFFFFF',
              padding: '0.3rem 0.65rem',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.7rem',
              fontFamily: 'monospace',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
          >
            <MapPin size={12} color="#93C5FD" />
            Lat: {currentCoords.lat.toFixed(5)}, Lng: {currentCoords.lng.toFixed(5)}
          </div>
        )}
      </div>
    </div>
  );
}
