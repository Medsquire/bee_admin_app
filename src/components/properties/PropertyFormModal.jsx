import React, { useState, useEffect, useRef, useMemo } from 'react';
import Modal from '../common/Modal';
import DraftConfirmDialog from '../common/DraftConfirmDialog';
import ImageUploadDropzone from '../common/ImageUploadDropzone';
import InteractiveLocationPicker from './InteractiveLocationPicker';
import { useApp } from '../../context/AppContext';
import adminApi, { resolveFileUrl, unresolveFileUrl } from '../../services/adminApi';
import {
  PROPERTY_TYPES,
  PROPERTY_STATUSES,
  PROPERTY_DOCUMENT_CATEGORIES,
  LAND_AREA_UNITS
} from '../../data/constants';
import {
  parseStartingFlatPattern,
  generateTowerFloors,
  mergeRegeneratedFloorsPreservingExisting,
  findDuplicateFlatNumbers
} from '../../utils/flatGenerator';
import {
  LiftConfigurator,
  ParkingManagementSection,
  CommonAreasSection
} from './PropertyStructureExtras';
import {
  Building2,
  MapPin,
  Image as ImageIcon,
  Layers,
  FileText,
  Shield,
  Plus,
  Trash2,
  CheckCircle2,
  Upload,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
  RefreshCw,
  Building,
  Eye,
  EyeOff
} from 'lucide-react';

const STEPS = [
  { id: 'basic', label: '1. Basic Info', icon: Building2 },
  { id: 'location', label: '2. Location', icon: MapPin },
  { id: 'images', label: '3. Images', icon: ImageIcon },
  { id: 'structure', label: '4. Structure', icon: Layers },
  { id: 'documents', label: '5. Documents', icon: FileText },
  { id: 'management', label: '6. Management', icon: Shield }
];

function createEmptyPropertyForm() {
  return {
    name: '',
    code: '',
    propertyType: '',
    status: '',
    registrationNumber: '',
    builtYear: '',
    landAreaValue: '',
    landAreaUnit: '',
    landArea: '',
    tagline: '',
    description: '',
    address: '',
    address2: '',
    city: '',
    state: '',
    zip: '',
    country: '',
    latitude: '',
    longitude: '',
    mapLink: '',
    image: '',
    additionalImages: [],
    hasMultipleApartments: null,
    apartments: [],
    blocks: [],
    parkingLevels: [],
    lifts: [],
    commonAreas: [],
    documents: [],
    propertyManager: '',
    propertyManagerContact: '',
    emergencyContact: ''
  };
}

function parseLegacyLandArea(landAreaStr) {
  if (!landAreaStr) return { value: '', unit: '' };
  const match = String(landAreaStr).trim().match(/^([\d.]+)\s+(.+)$/);
  if (!match) return { value: '', unit: '' };
  const numVal = match[1];
  const rawUnit = match[2].trim();
  const matchedUnit =
    LAND_AREA_UNITS.find((u) => u.toLowerCase() === rawUnit.toLowerCase()) ||
    LAND_AREA_UNITS.find((u) => u.toLowerCase().includes(rawUnit.toLowerCase())) ||
    '';
  return { value: numVal, unit: matchedUnit };
}

function hydrateFormFromProperty(apt) {
  const parsedArea =
    apt.landAreaValue !== null && apt.landAreaValue !== undefined && apt.landAreaValue !== ''
      ? { value: String(apt.landAreaValue), unit: apt.landAreaUnit || '' }
      : parseLegacyLandArea(apt.landArea);

  const apartmentsList = Array.isArray(apt.apartments)
    ? apt.apartments.map((ap, idx) => ({
        id: ap.id || `ap-${idx + 1}`,
        code: ap.code || '',
        name: ap.name || '',
        description: ap.description || ''
      }))
    : [];

  const blocksList = Array.isArray(apt.blocks)
    ? JSON.parse(JSON.stringify(apt.blocks))
    : [];

  let hasMultipleApartments = null;
  if (apt.hasMultipleApartments === true || apartmentsList.length > 0) {
    hasMultipleApartments = true;
  } else if (apt.hasMultipleApartments === false && blocksList.length > 0) {
    hasMultipleApartments = false;
  } else if (apt.status && apt.status !== 'Draft') {
    hasMultipleApartments = false;
  }

  return {
    name: apt.name || '',
    code: apt.code || '',
    propertyType: apt.propertyType || '',
    status: apt.status || '',
    registrationNumber: apt.registrationNumber || '',
    builtYear: apt.builtYear ? String(apt.builtYear) : '',
    landAreaValue: parsedArea.value,
    landAreaUnit: parsedArea.unit,
    landArea: apt.landArea || '',
    tagline: apt.tagline || '',
    description: apt.description || '',
    address: apt.address || '',
    address2: apt.address2 || '',
    city: apt.city || '',
    state: apt.state || '',
    zip: apt.zip || '',
    country: apt.country || '',
    latitude:
      apt.latitude !== null && apt.latitude !== undefined && apt.latitude !== ''
        ? String(apt.latitude)
        : '',
    longitude:
      apt.longitude !== null && apt.longitude !== undefined && apt.longitude !== ''
        ? String(apt.longitude)
        : '',
    mapLink: apt.mapLink || '',
    image: unresolveFileUrl(apt.image || ''),
    additionalImages: Array.isArray(apt.additionalImages)
      ? apt.additionalImages.filter(Boolean).map(unresolveFileUrl)
      : [],
    hasMultipleApartments,
    apartments: apartmentsList,
    blocks: blocksList,
    parkingLevels: Array.isArray(apt.parkingLevels)
      ? JSON.parse(JSON.stringify(apt.parkingLevels))
      : [],
    lifts: Array.isArray(apt.lifts) ? JSON.parse(JSON.stringify(apt.lifts)) : [],
    commonAreas: Array.isArray(apt.commonAreas)
      ? JSON.parse(JSON.stringify(apt.commonAreas))
      : [],
    documents: Array.isArray(apt.documents)
      ? apt.documents.map((d) => ({
          ...d,
          rawFileUrl: unresolveFileUrl(d.rawFileUrl || d.fileUrl || ''),
          fileUrl: resolveFileUrl(d.rawFileUrl || d.fileUrl || '')
        }))
      : [],
    propertyManager: apt.propertyManager || '',
    propertyManagerContact: apt.propertyManagerContact || '',
    emergencyContact: apt.emergencyContact || ''
  };
}

function hasAnyPropertyData(data) {
  const stringFields = [
    data.name,
    data.code,
    data.propertyType,
    data.status,
    data.registrationNumber,
    data.builtYear,
    data.landAreaValue,
    data.landAreaUnit,
    data.tagline,
    data.description,
    data.address,
    data.address2,
    data.city,
    data.state,
    data.zip,
    data.country,
    data.latitude,
    data.longitude,
    data.image,
    data.propertyManager,
    data.propertyManagerContact,
    data.emergencyContact
  ];
  if (stringFields.some((v) => String(v || '').trim() !== '')) return true;
  if (data.hasMultipleApartments !== null) return true;
  if ((data.additionalImages || []).length > 0) return true;
  if ((data.apartments || []).length > 0) return true;
  if ((data.blocks || []).length > 0) return true;
  if ((data.parkingLevels || []).length > 0) return true;
  if ((data.lifts || []).length > 0) return true;
  if ((data.commonAreas || []).length > 0) return true;
  if ((data.documents || []).length > 0) return true;
  return false;
}

function TowerCreatorAndList({
  apartmentId = null,
  apartmentCode = null,
  blocks,
  onAddBlock,
  onUpdateBlock,
  onDeleteBlock,
  expandedBlockIds,
  onToggleExpand
}) {
  const [draftTower, setDraftTower] = useState({
    name: '',
    code: '',
    floorsCount: '',
    flatsPerFloor: '',
    startingFlatNumber: '',
    elevators: '',
    lifts: []
  });
  const [towerErr, setTowerErr] = useState('');

  const scopedBlocks = useMemo(() => {
    if (apartmentId) {
      return blocks.filter((b) => b.apartmentId === apartmentId);
    }
    return blocks.filter((b) => !b.apartmentId);
  }, [blocks, apartmentId]);

  const startCodePattern = useMemo(
    () => parseStartingFlatPattern(draftTower.startingFlatNumber),
    [draftTower.startingFlatNumber]
  );

  const previewFloors = useMemo(() => {
    const fCount = Number(draftTower.floorsCount);
    const pFloor = Number(draftTower.flatsPerFloor);
    const startCode = draftTower.startingFlatNumber.trim();
    if (!startCode || !startCodePattern.valid || !fCount || fCount < 1 || !pFloor || pFloor < 1) {
      return [];
    }
    return generateTowerFloors({
      blockId: 'preview',
      startingFlatNumber: startCode,
      floorsCount: Math.min(fCount, 4),
      flatsPerFloor: Math.min(pFloor, 8)
    });
  }, [draftTower.floorsCount, draftTower.flatsPerFloor, draftTower.startingFlatNumber, startCodePattern.valid]);

  const handleCreateTower = () => {
    setTowerErr('');
    const name = draftTower.name.trim();
    const floorsCount = parseInt(draftTower.floorsCount, 10);
    const flatsPerFloor = parseInt(draftTower.flatsPerFloor, 10);
    const startFlat = draftTower.startingFlatNumber.trim();

    if (!name) {
      setTowerErr('Please enter a tower or block name.');
      return;
    }
    if (!floorsCount || floorsCount < 1) {
      setTowerErr('Please enter a valid number of floors (at least 1).');
      return;
    }
    if (!flatsPerFloor || flatsPerFloor < 1) {
      setTowerErr('Please enter a valid number of flats per floor (at least 1).');
      return;
    }
    const pattern = parseStartingFlatPattern(startFlat);
    if (!pattern.valid) {
      setTowerErr(pattern.error || 'Please enter a valid starting flat number (e.g. D101 or A101).');
      return;
    }

    const blockId = `blk-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const code =
      draftTower.code.trim() ||
      `BLK-${name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || scopedBlocks.length + 1}`;
    const generatedFloors = generateTowerFloors({
      blockId,
      startingFlatNumber: startFlat,
      floorsCount,
      flatsPerFloor
    });
    const totalFlats = generatedFloors.reduce((s, fl) => s + fl.flats.length, 0);
    const liftsList = draftTower.lifts || [];
    const totalLiftsNum =
      draftTower.elevators !== '' && draftTower.elevators !== undefined
        ? Math.max(0, Number(draftTower.elevators) || 0)
        : liftsList.length;

    onAddBlock({
      id: blockId,
      apartmentId: apartmentId || null,
      apartmentCode: apartmentCode || null,
      code,
      name,
      wing: '',
      elevators: Math.max(totalLiftsNum, liftsList.length),
      lifts: liftsList,
      floorsCount,
      flatsPerFloor,
      startingFlatNumber: startFlat,
      flatsCount: totalFlats,
      occupiedFlats: 0,
      vacantFlats: totalFlats,
      activeMaintenance: 0,
      status: 'Operational',
      floors: generatedFloors
    });

    setDraftTower({
      name: '',
      code: '',
      floorsCount: '',
      flatsPerFloor: '',
      startingFlatNumber: '',
      elevators: '',
      lifts: []
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Add Tower Form Box */}
      <div
        className="card"
        style={{
          padding: '1rem',
          backgroundColor: 'var(--bg-subtle)',
          border: '1px solid var(--border-color)'
        }}
      >
        <div
          style={{
            fontSize: '0.8125rem',
            fontWeight: 700,
            color: 'var(--dark-navy)',
            marginBottom: '0.75rem'
          }}
        >
          {apartmentId ? 'Add Tower / Block to Apartment' : 'Add Tower / Block'}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '0.85rem'
          }}
        >
          <div>
            <label className="form-label">Tower / Block Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Enter tower name (e.g. Tower D)"
              value={draftTower.name}
              onChange={(e) => setDraftTower((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">Tower / Block Code</label>
            <input
              type="text"
              className="form-input"
              placeholder="Enter tower code (optional)"
              value={draftTower.code}
              onChange={(e) => setDraftTower((p) => ({ ...p, code: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">Starting Flat Number *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Enter starting flat (e.g. D101)"
              value={draftTower.startingFlatNumber}
              onChange={(e) =>
                setDraftTower((p) => ({ ...p, startingFlatNumber: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="form-label">Number of Floors *</label>
            <input
              type="number"
              min="1"
              max="100"
              className="form-input"
              placeholder="Enter floors count"
              value={draftTower.floorsCount}
              onChange={(e) => setDraftTower((p) => ({ ...p, floorsCount: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">Flats per Floor *</label>
            <input
              type="number"
              min="1"
              max="50"
              className="form-input"
              placeholder="Enter flats per floor"
              value={draftTower.flatsPerFloor}
              onChange={(e) => setDraftTower((p) => ({ ...p, flatsPerFloor: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={handleCreateTower}
            >
              <Plus size={15} />
              Generate &amp; Add Tower
            </button>
          </div>
        </div>

        {/* Optional Tower Lift Management before adding tower */}
        <div style={{ marginTop: '0.875rem' }}>
          <LiftConfigurator
            title="Tower Lift Management (Optional)"
            totalLifts={draftTower.elevators}
            onChangeTotalLifts={(val) => setDraftTower((p) => ({ ...p, elevators: val }))}
            lifts={draftTower.lifts || []}
            onChangeLifts={(nextLifts) => setDraftTower((p) => ({ ...p, lifts: nextLifts }))}
          />
        </div>

        {draftTower.startingFlatNumber.trim() && !startCodePattern.valid && !towerErr && (
          <div
            style={{
              marginTop: '0.625rem',
              fontSize: '0.75rem',
              color: 'var(--warning)',
              fontWeight: 600
            }}
          >
            {startCodePattern.error}
          </div>
        )}

        {towerErr && (
          <div
            style={{
              marginTop: '0.625rem',
              fontSize: '0.75rem',
              color: 'var(--error)',
              fontWeight: 600
            }}
          >
            {towerErr}
          </div>
        )}

        {/* Live Automatic Flat Number Preview */}
        {previewFloors.length > 0 && (
          <div
            style={{
              marginTop: '0.875rem',
              padding: '0.75rem',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-card)',
              border: '1px dashed var(--primary-blue-border)'
            }}
          >
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: 'var(--primary-blue)',
                marginBottom: '0.5rem'
              }}
            >
              Live Flat Numbering Preview (showing up to 4 floors):
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {previewFloors.map((fl) => (
                <div
                  key={fl.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    fontSize: '0.75rem'
                  }}
                >
                  <span style={{ fontWeight: 600, minWidth: '60px', color: 'var(--dark-navy)' }}>
                    Floor {fl.floorNumber}:
                  </span>
                  {fl.flats.map((f) => (
                    <span key={f.id} className="badge badge-blue">
                      {f.number}
                    </span>
                  ))}
                  {Number(draftTower.flatsPerFloor) > 8 && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      +{Number(draftTower.flatsPerFloor) - 8} more
                    </span>
                  )}
                </div>
              ))}
              {Number(draftTower.floorsCount) > 4 && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  ... and {Number(draftTower.floorsCount) - 4} more floors
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Added Towers List */}
      {scopedBlocks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {scopedBlocks.map((blk) => {
            const duplicates = findDuplicateFlatNumbers(blk.floors || []);
            const isExpanded = expandedBlockIds.has(blk.id);
            const totalFlats = (blk.floors || []).reduce(
              (sum, fl) => sum + (fl.flats?.length || 0),
              0
            );

            return (
              <div
                key={blk.id}
                className="card"
                style={{
                  padding: '0.875rem 1rem',
                  border:
                    duplicates.size > 0
                      ? '1.5px solid var(--error)'
                      : '1px solid var(--border-color)'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                    <Building size={16} style={{ color: 'var(--primary-blue)', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--dark-navy)' }}>
                        {blk.name} <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>({blk.code})</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {(blk.floors || []).length} Floors • {totalFlats} Flats
                      </div>
                    </div>
                    {duplicates.size > 0 && (
                      <span className="badge badge-red">
                        Duplicate flat number(s): {[...duplicates].join(', ')}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onToggleExpand(blk.id)}
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {isExpanded ? 'Hide Floors & Flats' : 'Edit Tower / Flats'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => onDeleteBlock(blk.id)}
                      title="Remove Tower"
                      style={{ color: 'var(--error)' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    style={{
                      marginTop: '0.875rem',
                      paddingTop: '0.875rem',
                      borderTop: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.875rem'
                    }}
                  >
                    {/* Inline Tower Metadata & Regenerator */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: '0.75rem'
                      }}
                    >
                      <div>
                        <label className="form-label">Tower Name</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Enter tower name"
                          value={blk.name || ''}
                          onChange={(e) => onUpdateBlock(blk.id, { name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="form-label">Tower Code</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Enter tower code"
                          value={blk.code || ''}
                          onChange={(e) => onUpdateBlock(blk.id, { code: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="form-label">Floors Count</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          className="form-input"
                          placeholder="Enter floors count"
                          value={blk.floorsCount ?? blk.floors?.length ?? ''}
                          onChange={(e) =>
                            onUpdateBlock(blk.id, { floorsCount: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="form-label">Flats per Floor</label>
                        <input
                          type="number"
                          min="1"
                          max="50"
                          className="form-input"
                          placeholder="Enter flats per floor"
                          value={blk.flatsPerFloor ?? blk.floors?.[0]?.flats?.length ?? ''}
                          onChange={(e) =>
                            onUpdateBlock(blk.id, { flatsPerFloor: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="form-label">Starting Flat</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. D101"
                          value={blk.startingFlatNumber || ''}
                          onChange={(e) =>
                            onUpdateBlock(blk.id, { startingFlatNumber: e.target.value })
                          }
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ width: '100%' }}
                          onClick={() => {
                            const fCount = blk.floorsCount || blk.floors?.length || 1;
                            const pFloor =
                              blk.flatsPerFloor || blk.floors?.[0]?.flats?.length || 1;
                            const pattern = parseStartingFlatPattern(blk.startingFlatNumber || '');
                            if (!pattern.valid) {
                              setTowerErr(pattern.error);
                              return;
                            }
                            setTowerErr('');
                            const regenerated = generateTowerFloors({
                              blockId: blk.id,
                              startingFlatNumber: blk.startingFlatNumber,
                              floorsCount: fCount,
                              flatsPerFloor: pFloor
                            });
                            const mergedFloors = mergeRegeneratedFloorsPreservingExisting(
                              blk.floors || [],
                              regenerated
                            );
                            const nextFlatsCount = mergedFloors.reduce(
                              (s, fl) => s + (fl.flats?.length || 0),
                              0
                            );
                            const nextOccupied = mergedFloors.reduce(
                              (s, fl) => s + (fl.occupiedFlats || 0),
                              0
                            );
                            onUpdateBlock(blk.id, {
                              floors: mergedFloors,
                              floorsCount: mergedFloors.length,
                              flatsCount: nextFlatsCount,
                              occupiedFlats: nextOccupied,
                              vacantFlats: nextFlatsCount - nextOccupied
                            });
                          }}
                        >
                          <RefreshCw size={13} />
                          Regenerate Flats
                        </button>
                      </div>
                    </div>

                    {/* Existing Tower Lift Management */}
                    <LiftConfigurator
                      title={`Lifts in ${blk.name} (Optional)`}
                      totalLifts={blk.elevators ?? (blk.lifts?.length || '')}
                      onChangeTotalLifts={(val) => onUpdateBlock(blk.id, { elevators: val })}
                      lifts={blk.lifts || []}
                      onChangeLifts={(nextLifts) =>
                        onUpdateBlock(blk.id, {
                          lifts: nextLifts,
                          elevators: Math.max(Number(blk.elevators) || 0, nextLifts.length)
                        })
                      }
                    />

                    {/* Compact Floors & Edit / Hide Flats Scroll Container (shows 4 floor cards at a time) */}
                    {(blk.floors || []).length > 0 && (
                      <div
                        style={{
                          maxHeight: '420px',
                          overflowY: 'auto',
                          paddingRight: '0.35rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.55rem'
                        }}
                      >
                        {(blk.floors || []).map((floor, flIdx) => {
                          const totalOnFloor = floor.flats?.length || 0;
                          const hiddenCount = (floor.flats || []).filter((f) => f.isHidden).length;
                          const visibleCount = totalOnFloor - hiddenCount;

                          return (
                            <div
                              key={floor.id || flIdx}
                              style={{
                                padding: '0.625rem 0.75rem',
                                borderRadius: 'var(--radius-sm)',
                                backgroundColor: 'var(--bg-subtle)',
                                border: '1px solid var(--border-color)',
                                flexShrink: 0
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.5rem',
                                  marginBottom: '0.45rem'
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    color: 'var(--dark-navy)'
                                  }}
                                >
                                  {floor.name || `Floor ${floor.floorNumber}`}
                                </span>
                                <span className="text-xs text-muted">
                                  {visibleCount} Visible{hiddenCount > 0 ? ` • ${hiddenCount} Hidden` : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                {(floor.flats || []).map((flat, flatIdx) => {
                                  const flatNorm = String(flat.number || '').trim().toUpperCase();
                                  const isDup = !flatNorm || duplicates.has(flatNorm);
                                  const isHidden = Boolean(flat.isHidden);
                                  return (
                                    <div
                                      key={flat.id || flatIdx}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.2rem',
                                        padding: '0.15rem 0.25rem',
                                        borderRadius: 'var(--radius-sm)',
                                        backgroundColor: isDup
                                          ? 'var(--error-bg)'
                                          : isHidden
                                          ? 'var(--bg-subtle)'
                                          : 'var(--bg-card)',
                                        border: `1px solid ${
                                          isDup
                                            ? 'var(--error)'
                                            : isHidden
                                            ? 'var(--border-color)'
                                            : 'var(--border-color)'
                                        }`,
                                        opacity: isHidden ? 0.62 : 1
                                      }}
                                    >
                                      <input
                                        type="text"
                                        className="form-input"
                                        value={flat.number}
                                        onChange={(e) => {
                                          const nextVal = e.target.value;
                                          const nextFloors = (blk.floors || []).map((fl, fI) => {
                                            if (fI !== flIdx) return fl;
                                            return {
                                              ...fl,
                                              flats: (fl.flats || []).map((u, uI) =>
                                                uI === flatIdx ? { ...u, number: nextVal } : u
                                              )
                                            };
                                          });
                                          onUpdateBlock(blk.id, { floors: nextFloors });
                                        }}
                                        style={{
                                          width: '68px',
                                          padding: '0.22rem 0.35rem',
                                          fontSize: '0.74rem',
                                          fontWeight: 600,
                                          border: 'none',
                                          backgroundColor: 'transparent',
                                          textDecoration: isHidden ? 'line-through' : 'none'
                                        }}
                                        aria-label={`Floor ${floor.floorNumber} flat ${flatIdx + 1}`}
                                      />
                                      <button
                                        type="button"
                                        className="btn btn-ghost btn-icon-sm"
                                        onClick={() => {
                                          const nextFloors = (blk.floors || []).map((fl, fI) => {
                                            if (fI !== flIdx) return fl;
                                            return {
                                              ...fl,
                                              flats: (fl.flats || []).map((u, uI) =>
                                                uI === flatIdx ? { ...u, isHidden: !isHidden } : u
                                              )
                                            };
                                          });
                                          onUpdateBlock(blk.id, { floors: nextFloors });
                                        }}
                                        title={isHidden ? 'Show flat' : 'Hide flat (keeps database record)'}
                                        aria-label={isHidden ? `Show flat ${flat.number}` : `Hide flat ${flat.number}`}
                                        style={{
                                          padding: '0.15rem',
                                          color: isHidden ? 'var(--text-muted)' : 'var(--primary-blue)'
                                        }}
                                      >
                                        {isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PropertyFormModal() {
  const {
    propertyFormModal,
    setPropertyFormModal,
    apartments,
    addProperty,
    updateProperty,
    propertyTypes: ctxPropertyTypes,
    propertyStatuses: ctxPropertyStatuses,
    propertyDocumentCategories: ctxPropertyDocCategories
  } = useApp();

  const availablePropertyTypes = useMemo(() => {
    const src =
      Array.isArray(ctxPropertyTypes) && ctxPropertyTypes.length > 0
        ? ctxPropertyTypes
        : PROPERTY_TYPES;
    const cleaned = src.filter(
      (t) => !['other', 'others', 'villa'].includes(String(t || '').trim().toLowerCase())
    );
    if (!cleaned.some((t) => t.toLowerCase() === 'villas')) {
      cleaned.push('Villas');
    }
    return cleaned;
  }, [ctxPropertyTypes]);

  const availablePropertyStatuses =
    Array.isArray(ctxPropertyStatuses) && ctxPropertyStatuses.length > 0
      ? ctxPropertyStatuses
      : PROPERTY_STATUSES;

  const availableDocCategories =
    Array.isArray(ctxPropertyDocCategories) && ctxPropertyDocCategories.length > 0
      ? ctxPropertyDocCategories
      : PROPERTY_DOCUMENT_CATEGORIES;

  const { isOpen, mode, propertyId } = propertyFormModal;
  const isEditMode = mode === 'edit';

  const [stepIndex, setStepIndex] = useState(0);
  const [formData, setFormData] = useState(createEmptyPropertyForm);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [isUploadingDocs, setIsUploadingDocs] = useState(false);
  const [docUploadCategory, setDocUploadCategory] = useState('');
  const [showDraftConfirm, setShowDraftConfirm] = useState(false);

  const [newApartment, setNewApartment] = useState({ name: '', code: '', description: '' });
  const [expandedBlockIds, setExpandedBlockIds] = useState(() => new Set());

  const initialSnapshotRef = useRef('');
  const hasUserEditedRef = useRef(false);
  const hydratedKeyRef = useRef('');
  const originalStatusRef = useRef('');

  useEffect(() => {
    if (!isOpen) {
      hydratedKeyRef.current = '';
      hasUserEditedRef.current = false;
      setShowDraftConfirm(false);
      setFormError('');
      return;
    }

    if (isEditMode && propertyId) {
      const apt = apartments.find((a) => a.id === propertyId);
      if (apt) {
        const key = `${apt.id}|${apt.apartments?.length || 0}|${apt.blocks?.length || 0}|${apt.parkingLevels?.length || 0}|${apt.lifts?.length || 0}|${apt.additionalImages?.length || 0}|${apt.documents?.length || 0}|${apt.description || ''}|${apt.latitude ?? ''}|${apt.longitude ?? ''}`;
        if (!hasUserEditedRef.current && hydratedKeyRef.current !== key) {
          const hydrated = hydrateFormFromProperty(apt);
          setFormData(hydrated);
          initialSnapshotRef.current = JSON.stringify(hydrated);
          originalStatusRef.current = apt.status || '';
          hydratedKeyRef.current = key;
          setStepIndex(0);
        }
      }
    } else if (hydratedKeyRef.current !== 'create-init') {
      const empty = createEmptyPropertyForm();
      setFormData(empty);
      initialSnapshotRef.current = JSON.stringify(empty);
      originalStatusRef.current = '';
      hydratedKeyRef.current = 'create-init';
      hasUserEditedRef.current = false;
      setStepIndex(0);
      setNewApartment({ name: '', code: '', description: '' });
      setDocUploadCategory('');
      setExpandedBlockIds(new Set());
    }
  }, [isOpen, isEditMode, propertyId, apartments]);

  const updateForm = (updater) => {
    hasUserEditedRef.current = true;
    setFormError('');
    setFormData((prev) => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }));
  };

  const closeImmediately = () => {
    setShowDraftConfirm(false);
    setFormError('');
    setPropertyFormModal({ isOpen: false, mode: 'create', propertyId: null });
  };

  const handleRequestClose = () => {
    if (isSaving || showDraftConfirm) return;
    if (isEditMode) {
      const changed = JSON.stringify(formData) !== initialSnapshotRef.current;
      if (!changed) {
        closeImmediately();
        return;
      }
      setShowDraftConfirm(true);
      return;
    }

    if (!hasAnyPropertyData(formData)) {
      closeImmediately();
    } else {
      setShowDraftConfirm(true);
    }
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    setFormError('');
    try {
      const draftPayload = {
        ...formData,
        status: 'Draft'
      };
      let ok = false;
      if (isEditMode && propertyId) {
        ok = await updateProperty(propertyId, draftPayload);
      } else {
        const createdId = await addProperty(draftPayload);
        ok = Boolean(createdId);
      }
      if (ok) {
        closeImmediately();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const validateForSubmit = () => {
    if (!formData.name.trim()) {
      return { step: 0, msg: 'Please enter the Property Name.' };
    }
    if (!formData.code.trim()) {
      return { step: 0, msg: 'Please enter the Property Code.' };
    }
    if (!formData.propertyType) {
      return { step: 0, msg: 'Please select a Property Type.' };
    }
    if (!formData.status || formData.status === 'Draft') {
      return { step: 0, msg: 'Please select an active Property Status before submitting.' };
    }
    if (formData.landAreaValue !== '' && !formData.landAreaUnit) {
      return { step: 0, msg: 'Please select a unit for Total Land Area.' };
    }

    if (!formData.address.trim()) {
      return { step: 1, msg: 'Please enter the Property Address.' };
    }
    if (!formData.city.trim()) {
      return { step: 1, msg: 'Please enter the City.' };
    }
    if (!formData.state.trim()) {
      return { step: 1, msg: 'Please enter the State.' };
    }
    if (!formData.zip.trim()) {
      return { step: 1, msg: 'Please enter the Postal Code.' };
    }
    if (!formData.country.trim()) {
      return { step: 1, msg: 'Please enter the Country.' };
    }

    for (const blk of formData.blocks || []) {
      const dups = findDuplicateFlatNumbers(blk.floors || []);
      if (dups.size > 0) {
        return {
          step: 3,
          msg: `Tower "${blk.name}" contains duplicate flat number(s): ${[...dups].join(', ')}. Please resolve before submitting.`
        };
      }
    }
    if (formData.hasMultipleApartments) {
      const unnamed = (formData.apartments || []).find((a) => !a.name.trim());
      if (unnamed) {
        return { step: 3, msg: 'Every apartment / community must have a name.' };
      }
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (stepIndex < STEPS.length - 1) return;
    const validationErr = validateForSubmit();
    if (validationErr) {
      setStepIndex(validationErr.step);
      setFormError(validationErr.msg);
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      let ok = false;
      if (isEditMode && propertyId) {
        ok = await updateProperty(propertyId, formData);
      } else {
        const createdId = await addProperty(formData);
        ok = Boolean(createdId);
      }
      if (ok) {
        closeImmediately();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const allUploadedImages = useMemo(() => {
    const combined = [formData.image, ...(formData.additionalImages || [])].filter(Boolean);
    return Array.from(new Set(combined));
  }, [formData.image, formData.additionalImages]);

  const handleRemoveImage = (urlToRemove) => {
    updateForm((prev) => {
      const remaining = [prev.image, ...(prev.additionalImages || [])]
        .filter(Boolean)
        .filter((u) => u !== urlToRemove);
      const nextCover = prev.image === urlToRemove ? remaining[0] || '' : prev.image;
      const nextExtras = remaining.filter((u) => u !== nextCover);
      return { ...prev, image: nextCover, additionalImages: nextExtras };
    });
  };

  const handleSetCoverImage = (coverUrl) => {
    updateForm((prev) => {
      const all = Array.from(new Set([prev.image, ...(prev.additionalImages || [])].filter(Boolean)));
      return {
        ...prev,
        image: coverUrl,
        additionalImages: all.filter((u) => u !== coverUrl)
      };
    });
  };

  const handleMultipleDocumentsUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploadingDocs(true);
    setFormError('');
    try {
      const uploadedDocs = [];
      for (const file of files) {
        const res = await adminApi.uploadFile(file);
        if (res?.url) {
          const rawUrl = unresolveFileUrl(res.url);
          uploadedDocs.push({
            id: `doc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            name: res.fileName || file.name,
            fileName: res.fileName || file.name,
            category: docUploadCategory || availableDocCategories[0] || 'Master Plan',
            rawFileUrl: rawUrl,
            fileUrl: resolveFileUrl(rawUrl),
            fileType: res.fileType || file.type || 'Document',
            fileSize: res.fileSizeFormatted || `${Math.max(1, Math.round(file.size / 1024))} KB`,
            fileSizeBytes: res.fileSizeBytes || file.size || 0,
            description: '',
            uploadDate: new Date().toISOString().split('T')[0]
          });
        }
      }
      if (uploadedDocs.length > 0) {
        updateForm((prev) => ({
          ...prev,
          documents: [...(prev.documents || []), ...uploadedDocs]
        }));
      }
    } catch (err) {
      setFormError(err.message || 'Document upload failed. Please try again.');
    } finally {
      setIsUploadingDocs(false);
    }
  };

  const handleAddApartment = () => {
    const name = newApartment.name.trim();
    if (!name) {
      setFormError('Please enter the apartment / community name.');
      return;
    }
    const code =
      newApartment.code.trim() ||
      `APT-${name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toUpperCase() || formData.apartments.length + 1}`;
    const apObj = {
      id: `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code,
      name,
      description: newApartment.description.trim()
    };
    updateForm((prev) => ({
      ...prev,
      apartments: [...(prev.apartments || []), apObj]
    }));
    setNewApartment({ name: '', code: '', description: '' });
  };

  const handleRemoveApartment = (apId) => {
    updateForm((prev) => ({
      ...prev,
      apartments: (prev.apartments || []).filter((a) => a.id !== apId),
      blocks: (prev.blocks || []).filter((b) => b.apartmentId !== apId),
      parkingLevels: (prev.parkingLevels || []).filter((pl) => String(pl.apartmentId) !== String(apId))
    }));
  };

  const handleToggleMultipleApartments = (val) => {
    updateForm((prev) => {
      if (val === false) {
        return {
          ...prev,
          hasMultipleApartments: false,
          blocks: (prev.blocks || []).map((b) => ({
            ...b,
            apartmentId: null,
            apartmentCode: null
          })),
          parkingLevels: (prev.parkingLevels || []).map((pl) => ({
            ...pl,
            apartmentId: null,
            apartmentCode: null
          }))
        };
      }
      return {
        ...prev,
        hasMultipleApartments: true
      };
    });
  };

  const currentStep = STEPS[stepIndex] || STEPS[0];
  const isFinalStep = stepIndex === STEPS.length - 1;
  const submitLabel = isSaving
    ? 'Saving...'
    : isEditMode && originalStatusRef.current !== 'Draft'
    ? 'Update Property'
    : 'Submit Property';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleRequestClose}
        title={isEditMode ? 'Edit Property' : 'Add Property'}
        size="xl"
      >
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}
        >
          {/* Step Indicator Header matching Add Agency wizard */}
          <div
            style={{
              display: 'flex',
              borderBottom: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-subtle)',
              overflowX: 'auto',
              padding: '0.35rem 0.75rem',
              gap: '0.35rem',
              flexShrink: 0
            }}
          >
            {STEPS.map((st, idx) => {
              const Icon = st.icon;
              const isActive = idx === stepIndex;
              return (
                <button
                  key={st.id}
                  type="button"
                  className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setFormError('');
                    setStepIndex(idx);
                  }}
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    padding: '0.4rem 0.75rem',
                    flexShrink: 0
                  }}
                >
                  <Icon size={14} />
                  {st.label}
                </button>
              );
            })}
          </div>

          {/* Modal Scrollable Body */}
          <div
            className="modal-body"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '1.5rem 1.5rem 2.25rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem'
            }}
          >
            {formError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--error-bg)',
                  border: '1px solid var(--error-border)',
                  color: 'var(--error)',
                  fontSize: '0.8125rem',
                  fontWeight: 600
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}

            {/* SECTION 1: BASIC INFO */}
            {currentStep.id === 'basic' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Section 1: Basic Property Information
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem'
                  }}
                >
                  <div>
                    <label className="form-label">Property Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter property name"
                      value={formData.name}
                      onChange={(e) => updateForm({ name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Property Code *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter property code"
                      value={formData.code}
                      onChange={(e) => updateForm({ code: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Property Type *</label>
                    <select
                      className="form-select"
                      value={formData.propertyType}
                      onChange={(e) => updateForm({ propertyType: e.target.value })}
                    >
                      <option value="">Select Property Type</option>
                      {availablePropertyTypes.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Property Status *</label>
                    <select
                      className="form-select"
                      value={formData.status === 'Draft' ? '' : formData.status}
                      onChange={(e) => updateForm({ status: e.target.value })}
                    >
                      <option value="">Select Property Status</option>
                      {availablePropertyStatuses
                        .filter((s) => s.toLowerCase() !== 'draft')
                        .map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Registration / RERA Number</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter registration number"
                      value={formData.registrationNumber}
                      onChange={(e) => updateForm({ registrationNumber: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Built Year</label>
                    <input
                      type="number"
                      min="1900"
                      max="2100"
                      className="form-input"
                      placeholder="Enter built year"
                      value={formData.builtYear}
                      onChange={(e) => updateForm({ builtYear: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Total Land Area</label>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        className="form-input"
                        style={{ flex: '1 1 120px', minWidth: 0 }}
                        placeholder="Enter area"
                        value={formData.landAreaValue}
                        onChange={(e) => updateForm({ landAreaValue: e.target.value })}
                      />
                      <select
                        className="form-select"
                        style={{ flex: '1 1 170px', minWidth: 0 }}
                        value={formData.landAreaUnit}
                        onChange={(e) => updateForm({ landAreaUnit: e.target.value })}
                        aria-label="Land area unit"
                      >
                        <option value="">Select Unit</option>
                        {LAND_AREA_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label">Tagline</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter property tagline"
                      value={formData.tagline}
                      onChange={(e) => updateForm({ tagline: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label">Property Description</label>
                  <textarea
                    rows={3}
                    className="form-textarea"
                    placeholder="Enter property overview and key highlights"
                    value={formData.description}
                    onChange={(e) => updateForm({ description: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* SECTION 2: LOCATION */}
            {currentStep.id === 'location' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Section 2: Location &amp; Map Coordinates
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem'
                  }}
                >
                  <div>
                    <label className="form-label">Address Line 1 *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter street address / locality"
                      value={formData.address}
                      onChange={(e) => updateForm({ address: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Address Line 2 / Landmark</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter landmark or phase"
                      value={formData.address2}
                      onChange={(e) => updateForm({ address2: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">City *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter city"
                      value={formData.city}
                      onChange={(e) => updateForm({ city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">State *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter state"
                      value={formData.state}
                      onChange={(e) => updateForm({ state: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Postal / ZIP Code *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter postal code"
                      value={formData.zip}
                      onChange={(e) => updateForm({ zip: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Country *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter country"
                      value={formData.country}
                      onChange={(e) => updateForm({ country: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      className="form-input"
                      placeholder="Enter latitude (auto-filled from map)"
                      value={formData.latitude}
                      onChange={(e) => updateForm({ latitude: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      className="form-input"
                      placeholder="Enter longitude (auto-filled from map)"
                      value={formData.longitude}
                      onChange={(e) => updateForm({ longitude: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label">Search &amp; Pin Exact Location on Map</label>
                  <InteractiveLocationPicker
                    latitude={formData.latitude}
                    longitude={formData.longitude}
                    onLocationSelect={(loc) => {
                      const fromSearch = loc.source === 'search';
                      updateForm((prev) => ({
                        ...prev,
                        latitude:
                          loc.latitude !== undefined && loc.latitude !== null
                            ? String(loc.latitude)
                            : prev.latitude,
                        longitude:
                          loc.longitude !== undefined && loc.longitude !== null
                            ? String(loc.longitude)
                            : prev.longitude,
                        mapLink: loc.mapLink || prev.mapLink,
                        address: fromSearch ? (loc.address || prev.address) : (prev.address || loc.address || ''),
                        city: fromSearch ? (loc.city || prev.city) : (prev.city || loc.city || ''),
                        state: fromSearch ? (loc.state || prev.state) : (prev.state || loc.state || ''),
                        zip: fromSearch ? (loc.zip || prev.zip) : (prev.zip || loc.zip || ''),
                        country: fromSearch ? (loc.country || prev.country) : (prev.country || loc.country || '')
                      }));
                    }}
                  />
                </div>
              </div>
            )}

            {/* SECTION 3: IMAGES (UNIFIED MULTI-IMAGE UPLOAD) */}
            {currentStep.id === 'images' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Property Images
                </h3>

                <ImageUploadDropzone
                  label="Attach Photos"
                  images={allUploadedImages}
                  onAddImages={(uploadedItems) => {
                    const urls = uploadedItems.map((it) => unresolveFileUrl(it.url)).filter(Boolean);
                    if (urls.length === 0) return;
                    updateForm((prev) => {
                      const existing = [prev.image, ...(prev.additionalImages || [])].filter(Boolean);
                      const merged = Array.from(new Set([...existing, ...urls]));
                      const cover = prev.image || merged[0] || '';
                      const extras = merged.filter((u) => u !== cover);
                      return { ...prev, image: cover, additionalImages: extras };
                    });
                  }}
                  onRemoveImage={(item) => {
                    const url = typeof item === 'string' ? item : item?.url;
                    if (url) handleRemoveImage(url);
                  }}
                  coverUrl={formData.image}
                  onSetCover={handleSetCoverImage}
                  showCoverControl={true}
                  onUploadingChange={setIsUploadingImages}
                  disabled={isSaving}
                />
              </div>
            )}

            {/* SECTION 4: STRUCTURE (APARTMENTS / TOWERS / FLOORS / FLATS) */}
            {currentStep.id === 'structure' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Section 4: Property Structure (Apartments, Towers, Floors &amp; Flats)
                </h3>

                {/* Apartment Level Question */}
                <div
                  className="card"
                  style={{
                    padding: '1rem',
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)'
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.875rem',
                      color: 'var(--dark-navy)',
                      marginBottom: '0.625rem'
                    }}
                  >
                    Does this property contain multiple apartments/communities?
                  </div>
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={
                        formData.hasMultipleApartments === true
                          ? 'btn btn-primary'
                          : 'btn btn-secondary'
                      }
                      onClick={() => handleToggleMultipleApartments(true)}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      className={
                        formData.hasMultipleApartments === false
                          ? 'btn btn-primary'
                          : 'btn btn-secondary'
                      }
                      onClick={() => handleToggleMultipleApartments(false)}
                    >
                      No
                    </button>
                  </div>
                </div>

                {/* YES: MULTIPLE APARTMENTS / COMMUNITIES */}
                {formData.hasMultipleApartments === true && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div
                      className="card"
                      style={{ padding: '1rem', border: '1px solid var(--border-color)' }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.875rem',
                          color: 'var(--dark-navy)',
                          marginBottom: '0.75rem'
                        }}
                      >
                        Add Apartment / Community
                      </div>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                          gap: '0.85rem'
                        }}
                      >
                        <div>
                          <label className="form-label">Apartment / Community Name *</label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Enter apartment name"
                            value={newApartment.name}
                            onChange={(e) =>
                              setNewApartment((p) => ({ ...p, name: e.target.value }))
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label">Code</label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Enter apartment code"
                            value={newApartment.code}
                            onChange={(e) =>
                              setNewApartment((p) => ({ ...p, code: e.target.value }))
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label">Details / Description</label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Enter short description"
                            value={newApartment.description}
                            onChange={(e) =>
                              setNewApartment((p) => ({ ...p, description: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                      <div style={{ marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleAddApartment}
                        >
                          <Plus size={15} />
                          Add Apartment
                        </button>
                      </div>
                    </div>

                    {(formData.apartments || []).length === 0 ? (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        Add one or more apartments above to start adding towers and flats inside each apartment.
                      </div>
                    ) : (
                      (formData.apartments || []).map((ap, apIdx) => (
                        <div
                          key={ap.id || apIdx}
                          className="card"
                          style={{
                            padding: '1rem',
                            border: '1.5px solid var(--primary-blue-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '1rem'
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '0.75rem',
                              flexWrap: 'wrap'
                            }}
                          >
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                gap: '0.75rem',
                                flex: 1
                              }}
                            >
                              <div>
                                <label className="form-label">Apartment Name *</label>
                                <input
                                  type="text"
                                  className="form-input"
                                  placeholder="Enter apartment name"
                                  value={ap.name}
                                  onChange={(e) =>
                                    updateForm((prev) => ({
                                      ...prev,
                                      apartments: prev.apartments.map((item) =>
                                        item.id === ap.id ? { ...item, name: e.target.value } : item
                                      )
                                    }))
                                  }
                                />
                              </div>
                              <div>
                                <label className="form-label">Apartment Code</label>
                                <input
                                  type="text"
                                  className="form-input"
                                  placeholder="Enter apartment code"
                                  value={ap.code}
                                  onChange={(e) =>
                                    updateForm((prev) => ({
                                      ...prev,
                                      apartments: prev.apartments.map((item) =>
                                        item.id === ap.id ? { ...item, code: e.target.value } : item
                                      )
                                    }))
                                  }
                                />
                              </div>
                              <div>
                                <label className="form-label">Details</label>
                                <input
                                  type="text"
                                  className="form-input"
                                  placeholder="Enter details"
                                  value={ap.description}
                                  onChange={(e) =>
                                    updateForm((prev) => ({
                                      ...prev,
                                      apartments: prev.apartments.map((item) =>
                                        item.id === ap.id
                                          ? { ...item, description: e.target.value }
                                          : item
                                      )
                                    }))
                                  }
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              className="btn btn-cancel btn-sm"
                              onClick={() => handleRemoveApartment(ap.id)}
                              style={{ marginTop: '1.35rem' }}
                            >
                              <Trash2 size={14} />
                              Remove Apartment
                            </button>
                          </div>

                          <TowerCreatorAndList
                            apartmentId={ap.id}
                            apartmentCode={ap.code}
                            blocks={formData.blocks || []}
                            onAddBlock={(blk) =>
                              updateForm((prev) => ({
                                ...prev,
                                blocks: [...(prev.blocks || []), blk]
                              }))
                            }
                            onUpdateBlock={(blkId, patch) =>
                              updateForm((prev) => ({
                                ...prev,
                                blocks: (prev.blocks || []).map((b) =>
                                  b.id === blkId ? { ...b, ...patch } : b
                                )
                              }))
                            }
                            onDeleteBlock={(blkId) =>
                              updateForm((prev) => ({
                                ...prev,
                                blocks: (prev.blocks || []).filter((b) => b.id !== blkId)
                              }))
                            }
                            expandedBlockIds={expandedBlockIds}
                            onToggleExpand={(blkId) =>
                              setExpandedBlockIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(blkId)) next.delete(blkId);
                                else next.add(blkId);
                                return next;
                              })
                            }
                          />

                          <ParkingManagementSection
                            apartmentId={ap.id}
                            apartmentCode={ap.code}
                            apartmentName={ap.name}
                            apartments={formData.apartments || []}
                            blocks={formData.blocks || []}
                            parkingLevels={(formData.parkingLevels || []).filter(
                              (pl) => String(pl.apartmentId) === String(ap.id)
                            )}
                            onChangeParkingLevels={(nextAptParking) =>
                              updateForm((prev) => ({
                                ...prev,
                                parkingLevels: [
                                  ...(prev.parkingLevels || []).filter(
                                    (pl) => String(pl.apartmentId) !== String(ap.id)
                                  ),
                                  ...nextAptParking.map((pl) => ({
                                    ...pl,
                                    apartmentId: ap.id,
                                    apartmentCode: ap.code
                                  }))
                                ]
                              }))
                            }
                          />
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* NO: DIRECT TOWERS / BLOCKS + PARKING */}
                {formData.hasMultipleApartments === false && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <TowerCreatorAndList
                      apartmentId={null}
                      apartmentCode={null}
                      blocks={formData.blocks || []}
                      onAddBlock={(blk) =>
                        updateForm((prev) => ({
                          ...prev,
                          blocks: [...(prev.blocks || []), blk]
                        }))
                      }
                      onUpdateBlock={(blkId, patch) =>
                        updateForm((prev) => ({
                          ...prev,
                          blocks: (prev.blocks || []).map((b) =>
                            b.id === blkId ? { ...b, ...patch } : b
                          )
                        }))
                      }
                      onDeleteBlock={(blkId) =>
                        updateForm((prev) => ({
                          ...prev,
                          blocks: (prev.blocks || []).filter((b) => b.id !== blkId)
                        }))
                      }
                      expandedBlockIds={expandedBlockIds}
                      onToggleExpand={(blkId) =>
                        setExpandedBlockIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(blkId)) next.delete(blkId);
                          else next.add(blkId);
                          return next;
                        })
                      }
                    />

                    <ParkingManagementSection
                      apartments={formData.apartments || []}
                      blocks={formData.blocks || []}
                      parkingLevels={(formData.parkingLevels || []).filter((pl) => !pl.apartmentId)}
                      onChangeParkingLevels={(nextPropParking) =>
                        updateForm((prev) => ({
                          ...prev,
                          parkingLevels: [
                            ...(prev.parkingLevels || []).filter((pl) => Boolean(pl.apartmentId)),
                            ...nextPropParking.map((pl) => ({
                              ...pl,
                              apartmentId: null,
                              apartmentCode: null
                            }))
                          ]
                        }))
                      }
                    />
                  </div>
                )}

                {/* CARD 2: Property Common Areas (Optional) */}
                <CommonAreasSection
                  commonAreas={formData.commonAreas || []}
                  onChangeCommonAreas={(nextAreas) =>
                    updateForm((prev) => ({ ...prev, commonAreas: nextAreas }))
                  }
                />
              </div>
            )}

            {/* SECTION 5: DOCUMENTS (MULTI-FILE UPLOAD) */}
            {currentStep.id === 'documents' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Section 5: Property Documents
                </h3>

                <div
                  className="card"
                  style={{
                    padding: '1rem',
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: '0.75rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <label className="form-label">Document Category for Uploaded Files</label>
                    <select
                      className="form-select"
                      value={docUploadCategory}
                      onChange={(e) => setDocUploadCategory(e.target.value)}
                    >
                      <option value="">Select Document Category</option>
                      {availableDocCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label
                    className="btn btn-primary"
                    style={{
                      cursor: isUploadingDocs ? 'wait' : 'pointer',
                      opacity: isUploadingDocs ? 0.7 : 1
                    }}
                  >
                    {isUploadingDocs ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                    {isUploadingDocs ? 'Uploading Documents...' : 'Upload Documents'}
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.csv,.txt"
                      disabled={isUploadingDocs}
                      onChange={handleMultipleDocumentsUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {(formData.documents || []).length === 0 ? (
                  <div
                    style={{
                      border: '2px dashed var(--border-color)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '2rem 1.5rem',
                      textAlign: 'center',
                      backgroundColor: 'var(--bg-subtle)'
                    }}
                  >
                    <FileText size={30} style={{ color: 'var(--text-muted)', margin: '0 auto 0.5rem' }} />
                    <div style={{ fontWeight: 600, color: 'var(--dark-navy)' }}>
                      No documents uploaded
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Select one or multiple PDF, Word, or image documents to attach to this property.
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    {(formData.documents || []).map((doc, idx) => (
                      <div
                        key={doc.id || idx}
                        className="card"
                        style={{
                          padding: '0.75rem 1rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                          flexWrap: 'wrap'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
                          <FileText size={18} style={{ color: 'var(--primary-blue)', flexShrink: 0 }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--dark-navy)', wordBreak: 'break-word' }}>
                              {doc.fileName || doc.name}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              {doc.fileType || 'Document'} • {doc.fileSize || '—'} • {doc.uploadDate || ''}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <select
                            className="form-select"
                            style={{ width: '175px', padding: '0.35rem 0.5rem', fontSize: '0.8125rem' }}
                            value={doc.category || ''}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              updateForm((prev) => ({
                                ...prev,
                                documents: (prev.documents || []).map((d, dIdx) =>
                                  dIdx === idx ? { ...d, category: nextCat } : d
                                )
                              }));
                            }}
                          >
                            <option value="">Select Category</option>
                            {availableDocCategories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            className="btn btn-ghost btn-icon-sm"
                            onClick={() =>
                              updateForm((prev) => ({
                                ...prev,
                                documents: (prev.documents || []).filter((_, dIdx) => dIdx !== idx)
                              }))
                            }
                            style={{ color: 'var(--error)' }}
                            title="Remove Document"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 6: PROPERTY MANAGEMENT */}
            {currentStep.id === 'management' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                  Section 6: Property Management
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem'
                  }}
                >
                  <div>
                    <label className="form-label">Property Manager Name</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter property manager name"
                      value={formData.propertyManager}
                      onChange={(e) => updateForm({ propertyManager: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Property Manager Contact</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter manager mobile number"
                      value={formData.propertyManagerContact}
                      onChange={(e) => updateForm({ propertyManagerContact: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Emergency Contact Number</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter emergency contact number"
                      value={formData.emergencyContact}
                      onChange={(e) => updateForm({ emergencyContact: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer Actions matching Add Agency wizard */}
          <div
            className="modal-footer"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '1rem 1.5rem',
              borderTop: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card)',
              flexShrink: 0
            }}
          >
            <button
              type="button"
              className="btn btn-cancel"
              onClick={handleRequestClose}
              disabled={isSaving}
            >
              Cancel
            </button>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              {stepIndex > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFormError('');
                    setStepIndex((i) => Math.max(0, i - 1));
                  }}
                  disabled={isSaving}
                >
                  Previous Step
                </button>
              )}

              {!isFinalStep ? (
                <button
                  key="btn-next-step"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFormError('');
                    setStepIndex((i) => Math.min(STEPS.length - 1, i + 1));
                  }}
                  disabled={isSaving}
                >
                  Next Step &rarr;
                </button>
              ) : (
                <button
                  key="btn-submit-property"
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSaving || isUploadingImages || isUploadingDocs}
                >
                  <CheckCircle2 size={16} />
                  {submitLabel}
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>

      <DraftConfirmDialog
        isOpen={showDraftConfirm}
        entityLabel="property"
        isSaving={isSaving}
        onSaveDraft={handleSaveDraft}
        onDiscard={closeImmediately}
        onContinue={() => setShowDraftConfirm(false)}
      />
    </>
  );
}
