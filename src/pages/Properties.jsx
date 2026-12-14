import React, { useState, useMemo } from 'react';
import ApartmentCard from '../components/properties/ApartmentCard';
import ApartmentHero from '../components/properties/ApartmentHero';
import BlockCard from '../components/properties/BlockCard';
import FloorCard from '../components/properties/FloorCard';
import FlatCard from '../components/properties/FlatCard';
import PropertyBreadcrumbs from '../components/properties/PropertyBreadcrumbs';
import MaintenanceList from '../components/properties/MaintenanceList';
import EmptyState from '../components/common/EmptyState';
import { ShimmerCards, useCappedShimmer } from '../components/common/Shimmer';
import { useApp } from '../context/AppContext';
import { resolveFileUrl } from '../services/adminApi';
import {
  Building2,
  Wrench,
  Search,
  Plus,
  FileText,
  Upload,
  Eye,
  Download
} from 'lucide-react';

export default function Properties() {
  const {
    apartments,
    selectedApartmentId,
    selectedBlockId,
    selectedFloorId,
    selectApartment,
    selectBlock,
    selectFloor,
    selectFlat,
    propertyActiveTab,
    setPropertyActiveTab,
    maintenanceRequests,
    setPropertyFormModal,
    setAddBlockModal,
    setAddFloorModal,
    setAddFlatModal,
    setPropertyDocumentsModal,
    isLoadingData,
    addToast
  } = useApp();
  const showShimmer = useCappedShimmer(isLoadingData, 3000);

  const [apartmentSearch, setApartmentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Identify selected entities in hierarchy (string-safe for URL params after refresh)
  const currentApartment = useMemo(() => {
    return apartments.find((a) => String(a.id) === String(selectedApartmentId)) || null;
  }, [apartments, selectedApartmentId]);

  const currentBlock = useMemo(() => {
    return (currentApartment?.blocks || []).find((b) => String(b.id) === String(selectedBlockId)) || null;
  }, [currentApartment, selectedBlockId]);

  const currentFloor = useMemo(() => {
    return (currentBlock?.floors || []).find((f) => String(f.id) === String(selectedFloorId)) || null;
  }, [currentBlock, selectedFloorId]);

  const draftCount = useMemo(
    () => apartments.filter((apt) => apt.status === 'Draft').length,
    [apartments]
  );

  // Filtered apartments list (exclude Draft records from active ALL view)
  const filteredApartments = useMemo(() => {
    return apartments.filter((apt) => {
      if (statusFilter === 'Draft') {
        if (apt.status !== 'Draft') return false;
      } else if (statusFilter === 'ALL') {
        if (apt.status === 'Draft') return false;
      } else if (apt.status !== statusFilter) {
        return false;
      }
      if (apartmentSearch.trim()) {
        const q = apartmentSearch.toLowerCase();
        return (
          (apt.name || '').toLowerCase().includes(q) ||
          (apt.address || '').toLowerCase().includes(q) ||
          (apt.city || '').toLowerCase().includes(q) ||
          (apt.code && apt.code.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [apartments, statusFilter, apartmentSearch]);

  // Restore deep property route cleanly while initial data loads
  if (!currentApartment && selectedApartmentId && showShimmer) {
    return (
      <div className="page-container">
        <ShimmerCards count={3} withImage />
      </div>
    );
  }

  // LEVEL 1: ALL APARTMENTS LISTING
  if (!currentApartment) {
    if (showShimmer && apartments.length === 0) {
      return (
        <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
          <ShimmerCards count={6} withImage />
        </div>
      );
    }
    return (
      <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
        {/* Header Bar strictly matching PRD Section 4.A */}
        <div
          className="glass-panel"
          style={{
            padding: '1.25rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem'
          }}
        >
          <div>
            <h1 style={{ fontSize: '1.375rem', fontWeight: 800, color: 'var(--dark-navy)', margin: 0 }}>
              Properties
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 auto', justifyContent: 'flex-end' }}>
            {/* Search Input */}
            <div className="search-wrapper" style={{ flex: '1 1 220px', maxWidth: '280px' }}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="form-input search-input"
                placeholder="Search properties, city, code..."
                value={apartmentSearch}
                onChange={(e) => setApartmentSearch(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            {/* Property Status Filter */}
            <div style={{ flex: '1 1 160px', maxWidth: '200px' }}>
              <select
                className="form-select"
                value={statusFilter === 'Draft' ? 'ALL' : statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Property Statuses</option>
                <option value="Active - Optimal">Active - Optimal</option>
                <option value="Active - Maintenance Due">Active - Maintenance Due</option>
                <option value="Under Expansion">Under Expansion</option>
                <option value="Under Inspection">Under Inspection</option>
              </select>
            </div>

            <button
              type="button"
              className={statusFilter === 'Draft' ? 'btn btn-primary' : 'btn btn-secondary'}
              onClick={() => setStatusFilter(statusFilter === 'Draft' ? 'ALL' : 'Draft')}
              style={{ fontWeight: 600 }}
            >
              Drafts ({draftCount})
            </button>

            {/* Prominent Add Property Button strictly matching PRD Section 4.A */}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setPropertyFormModal({ isOpen: true, mode: 'create', propertyId: null })}
              style={{ fontWeight: 700 }}
            >
              <Plus size={16} />
              Add Property
            </button>
          </div>
        </div>

        {/* Responsive Grid of Apartments strictly matching PRD Section 4.B */}
        {filteredApartments.length === 0 ? (
          <EmptyState
            title="No properties match your filter"
            description="Clear search or filter criteria to view all registered residential complexes."
            actionLabel="Reset Search"
            onAction={() => {
              setApartmentSearch('');
              setStatusFilter('ALL');
            }}
          />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
              gap: '1.5rem'
            }}
          >
            {filteredApartments.map((apartment) => (
              <ApartmentCard
                key={apartment.id}
                apartment={apartment}
                onSelect={(id) => selectApartment(id)}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // Calculate active property-level structure & facility maintenance for this specific apartment (excluding flat-level issues)
  const apartmentMaintenanceCount = maintenanceRequests.filter((m) => {
    if (m.apartmentId !== currentApartment.id) return false;
    const scope = (m.scope || '').toLowerCase().trim();
    if (scope === 'flat' || scope === 'unit' || scope === 'private' || m.flatNumber || m.flatId) return false;
    return (
      m.status === 'Reported' ||
      m.status === 'Pending Assignment' ||
      m.status === 'Assigned' ||
      m.status === 'In Progress'
    );
  }).length;

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* SECTION A: Apartment Hero Image with Translucent Dark Overlay & Integrated Property Summary */}
      {/* Note: The 6 large StatCards beneath hero are REMOVED and integrated INSIDE the hero image overlay per PRD Section 4.C */}
      <ApartmentHero apartment={currentApartment} />

      {/* Tabs Below Hero: Blocks & Towers, Maintenance & Facilities, Property Documents */}
      <div className="tabs-nav">
        <button
          type="button"
          className={`tab-btn ${propertyActiveTab === 'blocks' ? 'active' : ''}`}
          onClick={() => setPropertyActiveTab('blocks')}
        >
          <Building2 size={16} />
          Blocks & Towers ({(currentApartment.blocks || []).length})
        </button>

        <button
          type="button"
          className={`tab-btn ${propertyActiveTab === 'maintenance' ? 'active' : ''}`}
          onClick={() => setPropertyActiveTab('maintenance')}
        >
          <Wrench size={16} />
          Maintenance & Facilities ({apartmentMaintenanceCount})
        </button>

        <button
          type="button"
          className={`tab-btn ${propertyActiveTab === 'documents' ? 'active' : ''}`}
          onClick={() => setPropertyActiveTab('documents')}
        >
          <FileText size={16} />
          Property Documents ({(currentApartment.documents || []).length})
        </button>
      </div>

      {/* TAB 1: BLOCKS & HIERARCHY EXPLORATION */}
      {propertyActiveTab === 'blocks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Breadcrumb Bar below tabs when deeper in hierarchy */}
          {(selectedBlockId || selectedFloorId) && (
            <div
              style={{
                padding: '0.75rem 1rem',
                backgroundColor: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <PropertyBreadcrumbs isOverHero={false} />
            </div>
          )}

          {/* SUB-VIEW 1: All Blocks of this Apartment */}
          {!currentBlock && (
            <div>
              <div className="section-header" style={{ marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0 }}>Residential Blocks & Towers</h2>
                </div>
                {/* Add Block Action strictly matching PRD Section 4.F */}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setAddBlockModal({ isOpen: true, apartmentId: currentApartment.id })}
                >
                  <Plus size={15} />
                  Add Tower / Block
                </button>
              </div>

              {(currentApartment.blocks || []).length === 0 ? (
                <EmptyState
                  title="No blocks registered yet"
                  description="Add the first residential tower or block to this property."
                  actionLabel="+ Add Block"
                  onAction={() => setAddBlockModal({ isOpen: true, apartmentId: currentApartment.id })}
                />
              ) : currentApartment.hasMultipleApartments && (currentApartment.apartments || []).length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  {currentApartment.apartments.map((apGroup) => {
                    const apBlocks = currentApartment.blocks.filter(
                      (b) => b.apartmentId === apGroup.id || (apGroup.code && b.apartmentCode === apGroup.code)
                    );
                    return (
                      <div key={apGroup.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Building2 size={16} style={{ color: 'var(--primary-blue)' }} />
                          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                            {apGroup.name} {apGroup.code ? `(${apGroup.code})` : ''}
                          </h3>
                          <span className="badge badge-blue">{apBlocks.length} Towers</span>
                        </div>
                        {apBlocks.length === 0 ? (
                          <div className="text-xs text-muted">No towers assigned under this apartment yet.</div>
                        ) : (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                              gap: '1.25rem'
                            }}
                          >
                            {apBlocks.map((block) => (
                              <BlockCard
                                key={block.id}
                                block={block}
                                apartmentId={currentApartment.id}
                                onSelect={(id) => selectBlock(id)}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: '1.25rem'
                  }}
                >
                  {currentApartment.blocks.map((block) => (
                    <BlockCard
                      key={block.id}
                      block={block}
                      apartmentId={currentApartment.id}
                      onSelect={(id) => selectBlock(id)}
                    />
                  ))}
                </div>
              )}

              {((currentApartment.parkingLevels && currentApartment.parkingLevels.length > 0) ||
                (currentApartment.lifts && currentApartment.lifts.length > 0) ||
                (currentApartment.commonAreas && currentApartment.commonAreas.length > 0)) && (
                <div
                  style={{
                    marginTop: '1.25rem',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                    gap: '1rem'
                  }}
                >
                  {currentApartment.parkingLevels && currentApartment.parkingLevels.length > 0 && (
                    <div className="card">
                      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                          Parking Levels ({currentApartment.parkingLevels.length})
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {currentApartment.parkingLevels.map((lvl, idx) => {
                            const lvlSlots = lvl.slots || [];
                            const assignedCount = lvlSlots.filter(
                              (s) =>
                                String(s.status || '').toLowerCase() === 'assigned' ||
                                (s.assignmentScope && s.assignmentScope !== 'Unassigned')
                            ).length;
                            const availableCount = Math.max(0, lvlSlots.length - assignedCount);
                            return (
                              <div
                                key={lvl.id || idx}
                                style={{
                                  padding: '0.6rem 0.75rem',
                                  backgroundColor: 'var(--bg-subtle)',
                                  borderRadius: 'var(--radius-sm)',
                                  border: '1px solid var(--border-color)'
                                }}
                              >
                                <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                                  {lvl.name} {lvl.levelCode ? `(${lvl.levelCode})` : ''}
                                </div>
                                <div className="text-xs text-muted" style={{ marginTop: '0.2rem' }}>
                                  {lvlSlots.length > 0
                                    ? `Total: ${lvlSlots.length} • Assigned: ${assignedCount} • Available: ${availableCount}`
                                    : `2W: ${lvl.twoWheelerCapacity || 0} • 4W: ${lvl.fourWheelerCapacity || 0} • Visitor: ${lvl.visitorCapacity || 0}`}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {currentApartment.commonAreas && currentApartment.commonAreas.length > 0 && (
                    <div className="card">
                      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                          Property Common Areas ({currentApartment.commonAreas.length})
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {currentApartment.commonAreas.map((ca, idx) => (
                            <div
                              key={ca.id || idx}
                              style={{
                                padding: '0.6rem 0.75rem',
                                backgroundColor: 'var(--bg-subtle)',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid var(--border-color)'
                              }}
                            >
                              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                                {ca.name} <span className="text-xs text-muted">({ca.category})</span>
                              </div>
                              {(ca.location || ca.details) && (
                                <div className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                                  {[ca.location, ca.details].filter(Boolean).join(' • ')}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {currentApartment.lifts && currentApartment.lifts.length > 0 && (
                    <div className="card">
                      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                          Property Lifts ({currentApartment.lifts.length})
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {currentApartment.lifts.map((lift, idx) => (
                            <div
                              key={lift.id || idx}
                              style={{
                                padding: '0.6rem 0.75rem',
                                backgroundColor: 'var(--bg-subtle)',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid var(--border-color)'
                              }}
                            >
                              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                                {lift.name} {lift.liftType ? `(${lift.liftType})` : ''}
                              </div>
                              {lift.description && (
                                <div className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                                  {lift.description}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUB-VIEW 2: Floors within Selected Block */}
          {currentBlock && !currentFloor && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Block Details Header strictly matching consistent dark-blue header layout */}
              <div className="property-level-header">
                <div>
                  <div className="text-xs font-semibold" style={{ color: '#93C5FD', letterSpacing: '0.05em' }}>
                    SELECTED TOWER
                  </div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF', margin: '0.15rem 0 0 0' }}>
                    {currentBlock.name}
                  </h2>
                  <p className="text-xs" style={{ marginTop: '0.25rem', color: '#CBD5E1' }}>
                    {currentApartment.name} • {currentBlock.floorsCount || (currentBlock.floors?.length || 0)} Floors • {currentBlock.flatsCount} Units
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="text-xs" style={{ color: '#BAE6FD' }}>Occupancy</div>
                    <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.9375rem' }}>
                      {currentBlock.occupiedFlats} / {currentBlock.flatsCount} Flats
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{
                      backgroundColor: '#FFFFFF',
                      color: 'var(--primary-blue)',
                      borderColor: '#FFFFFF',
                      fontWeight: 700,
                      height: '36px'
                    }}
                    onClick={() =>
                      setAddFloorModal({
                        isOpen: true,
                        apartmentId: currentApartment.id,
                        blockId: currentBlock.id
                      })
                    }
                  >
                    <Plus size={15} />
                    Add Floor
                  </button>
                </div>
              </div>

              {/* Floors Grid strictly matching PRD Section 4.G */}
              <div>
                <div className="section-header" style={{ marginBottom: '0.75rem' }}>
                  <div>
                    <h2 style={{ margin: 0 }}>Floors in {currentBlock.name}</h2>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(currentBlock.floors || []).map((floor) => (
                    <FloorCard
                      key={floor.id}
                      floor={floor}
                      apartmentId={currentApartment.id}
                      blockId={currentBlock.id}
                      onSelect={(id) => selectFloor(id)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SUB-VIEW 3: Flats within Selected Floor */}
          {currentFloor && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Floor Details Header sharing exact unified header structure, styles & button alignment */}
              <div className="property-level-header">
                <div>
                  <div className="text-xs font-semibold" style={{ color: '#93C5FD', letterSpacing: '0.05em' }}>
                    SELECTED FLOOR
                  </div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF', margin: '0.15rem 0 0 0' }}>
                    {currentFloor.name}
                  </h2>
                  <p className="text-xs" style={{ marginTop: '0.25rem', color: '#CBD5E1' }}>
                    {currentApartment.name} • {currentBlock.name} • {(currentFloor.flats || []).filter((f) => !f.isHidden).length} Units
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="text-xs" style={{ color: '#BAE6FD' }}>Occupancy</div>
                    <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.9375rem' }}>
                      <span style={{ color: '#86EFAC' }}>
                        {(currentFloor.flats || []).filter((f) => !f.isHidden && f.status === 'Occupied').length}
                      </span>{' '}
                      / {(currentFloor.flats || []).filter((f) => !f.isHidden).length} Flats
                      <span style={{ color: '#FDE68A', fontSize: '0.75rem', marginLeft: '0.45rem' }}>
                        ({(currentFloor.flats || []).filter((f) => !f.isHidden && f.status !== 'Occupied').length} Vacant)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{
                      backgroundColor: '#FFFFFF',
                      color: 'var(--primary-blue)',
                      borderColor: '#FFFFFF',
                      fontWeight: 700,
                      height: '36px'
                    }}
                    onClick={() =>
                      setAddFlatModal({
                        isOpen: true,
                        apartmentId: currentApartment.id,
                        blockId: currentBlock.id,
                        floorId: currentFloor.id
                      })
                    }
                  >
                    <Plus size={15} />
                    Add Flat
                  </button>
                </div>
              </div>

              {/* Flats Grid strictly matching PRD Section 4.H */}
              <div>
                <div className="section-header" style={{ marginBottom: '0.75rem' }}>
                  <div>
                    <h2 style={{ margin: 0 }}>Flats on {currentFloor.name}</h2>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: '1.25rem'
                  }}
                >
                  {(currentFloor.flats || [])
                    .filter((flat) => !flat.isHidden)
                    .map((flat) => (
                    <FlatCard
                      key={flat.number}
                      flat={flat}
                      onSelect={(f) => selectFlat(currentApartment, currentBlock, currentFloor, f)}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MAINTENANCE & FACILITIES */}
      {propertyActiveTab === 'maintenance' && (
        <MaintenanceList
          apartmentId={currentApartment.id}
          blockId={selectedBlockId}
          floorId={selectedFloorId}
        />
      )}

      {/* TAB 3: PROPERTY DOCUMENTS strictly matching PRD Section 4.D Section 5 */}
      {propertyActiveTab === 'documents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div
            className="glass-panel"
            style={{
              padding: '1.25rem 1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem'
            }}
          >
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--dark-navy)', margin: 0 }}>
                {currentApartment.name} — Document Archive
              </h2>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setPropertyDocumentsModal({ isOpen: true, propertyId: currentApartment.id })}
            >
              <Upload size={14} />
              Manage / Upload Documents
            </button>
          </div>

          {/* Documents Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
            {(currentApartment.documents || []).map((doc) => (
              <div
                key={doc.id}
                className="card"
                style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--light-blue)',
                      color: 'var(--primary-blue)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <FileText size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--dark-navy)' }}>
                      {doc.name}
                    </div>
                    <span className="badge badge-blue" style={{ fontSize: '0.6875rem', marginTop: '0.25rem' }}>
                      {doc.category}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-muted" style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div>File: <strong>{doc.fileName}</strong> ({doc.fileSize || '2.5 MB'})</div>
                  <div>Upload Date: {doc.uploadDate}</div>
                  {doc.description && <div style={{ color: 'var(--text-secondary)' }}>{doc.description}</div>}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 'auto',
                    paddingTop: '0.5rem',
                    borderTop: '1px solid var(--border-light)'
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const url = resolveFileUrl(doc.rawFileUrl || doc.fileUrl || '');
                      if (url) {
                        window.open(url, '_blank', 'noopener,noreferrer');
                      } else {
                        setPropertyDocumentsModal({ isOpen: true, propertyId: currentApartment.id });
                      }
                    }}
                  >
                    <Eye size={13} />
                    Preview
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const url = resolveFileUrl(doc.rawFileUrl || doc.fileUrl || '');
                      if (url) {
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = doc.fileName || doc.name || 'document';
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                        a.click();
                      } else {
                        addToast(`No downloadable file attached to "${doc.name}".`, 'info');
                      }
                    }}
                  >
                    <Download size={13} />
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
