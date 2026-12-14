import React, { useState } from 'react';
import Modal from '../common/Modal';
import {
  Plus,
  Trash2,
  ArrowUpDown,
  Car,
  Bike,
  Users,
  Sparkles,
  CheckCircle2,
  MapPin,
  Edit2
} from 'lucide-react';

export const LIFT_PRESET_NAMES = [
  'Main Lift',
  'Side Lift',
  'Service Lift',
  'Passenger Lift',
  'Emergency Lift'
];

export const LIFT_TYPES = [
  'Passenger Lift',
  'Service Lift',
  'Emergency Lift',
  'Freight Lift',
  'Other'
];

export const PARKING_PRESETS = [
  { name: 'Ground Parking', levelCode: 'GP' },
  { name: 'Basement 1 (B1)', levelCode: 'B1' },
  { name: 'Basement 2 (B2)', levelCode: 'B2' },
  { name: 'Basement 3 (B3)', levelCode: 'B3' }
];

export const PARKING_CATEGORIES = [
  { key: 'Two-Wheeler Parking', capField: 'twoWheelerCapacity', prefix: '2W', icon: Bike, shortLabel: 'Two-Wheeler' },
  { key: 'Four-Wheeler Parking', capField: 'fourWheelerCapacity', prefix: '4W', icon: Car, shortLabel: 'Four-Wheeler' },
  { key: 'Visitor Parking', capField: 'visitorCapacity', prefix: 'V', icon: Users, shortLabel: 'Visitor Parking' }
];

export const COMMON_AREA_CATEGORIES = [
  'Parks',
  'Gardens',
  'Gym',
  'Swimming Pool',
  'Clubhouse',
  "Children's Play Area",
  'Walking Track',
  'Other Common Areas'
];

function buildCategorySlots(levelCode, catMeta, count, existingSlots = []) {
  const target = Math.max(0, Number(count) || 0);
  if (target === 0) return [...existingSlots];
  const nextSlots = [...existingSlots];
  const currentCat = nextSlots.filter((s) => s.category === catMeta.key);
  const levelPrefix = (levelCode || 'P')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();

  let seq = 1;
  while (currentCat.length < target && seq <= target + 500) {
    const candidate = `${levelPrefix}-${catMeta.prefix}-${String(seq).padStart(2, '0')}`;
    seq += 1;
    if (nextSlots.some((s) => String(s.slotNumber || '').toLowerCase() === candidate.toLowerCase())) {
      continue;
    }
    const created = {
      id: `slot-${Date.now()}-${Math.floor(Math.random() * 10000)}-${seq}`,
      category: catMeta.key,
      slotNumber: candidate,
      status: 'Available',
      assignmentScope: 'Unassigned',
      apartmentId: null,
      apartmentName: null,
      flatId: null,
      flatNumber: null,
      assignedTo: null
    };
    nextSlots.push(created);
    currentCat.push(created);
  }
  return nextSlots;
}

export function LiftConfigurator({
  totalLifts = '',
  onChangeTotalLifts,
  lifts = [],
  onChangeLifts,
  title = 'Lift Configuration (Optional)'
}) {
  const [draftLift, setDraftLift] = useState({
    name: '',
    liftType: 'Passenger Lift',
    description: ''
  });
  const [liftErr, setLiftErr] = useState('');

  const handleAddLift = () => {
    const cleanName = (draftLift.name || '').trim();
    if (!cleanName) {
      setLiftErr('Please enter a lift name (e.g. Main Lift, Service Lift).');
      return;
    }
    setLiftErr('');
    const nextLifts = [
      ...(lifts || []),
      {
        id: `lft-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: cleanName,
        liftType: draftLift.liftType || 'Passenger Lift',
        description: (draftLift.description || '').trim(),
        status: 'Operational'
      }
    ];
    onChangeLifts(nextLifts);
    if (onChangeTotalLifts) {
      const currentTotal = Number(totalLifts) || 0;
      if (nextLifts.length > currentTotal) {
        onChangeTotalLifts(nextLifts.length);
      }
    }
    setDraftLift({ name: '', liftType: 'Passenger Lift', description: '' });
  };

  return (
    <div
      style={{
        padding: '0.875rem',
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--bg-subtle)',
        border: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
          <ArrowUpDown size={15} color="var(--primary-blue)" />
          <span>{title}</span>
        </div>

        {onChangeTotalLifts && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label className="text-xs font-semibold text-muted" style={{ whiteSpace: 'nowrap' }}>
              Total Lifts:
            </label>
            <input
              type="number"
              min="0"
              max="50"
              className="form-input"
              placeholder="0"
              value={totalLifts}
              onChange={(e) => onChangeTotalLifts(e.target.value)}
              style={{ width: '80px', padding: '0.3rem 0.5rem', fontSize: '0.8125rem' }}
            />
          </div>
        )}
      </div>

      {/* Preset Lift Chips */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        <span className="text-xs text-muted">Quick select:</span>
        {LIFT_PRESET_NAMES.map((preset) => (
          <button
            key={preset}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              setDraftLift((p) => ({
                ...p,
                name: preset,
                liftType:
                  preset === 'Service Lift'
                    ? 'Service Lift'
                    : preset === 'Emergency Lift'
                    ? 'Emergency Lift'
                    : 'Passenger Lift'
              }))
            }
            style={{
              fontSize: '0.7rem',
              padding: '0.2rem 0.55rem',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card)'
            }}
          >
            + {preset}
          </button>
        ))}
      </div>

      {/* Add Individual Lift Inputs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '0.625rem' }}>
        <div>
          <label className="text-xs font-semibold text-muted">Lift Name *</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Main Lift, Service Lift"
            value={draftLift.name}
            onChange={(e) => {
              setDraftLift((p) => ({ ...p, name: e.target.value }));
              if (liftErr) setLiftErr('');
            }}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Lift Type</label>
          <select
            className="form-select"
            value={draftLift.liftType}
            onChange={(e) => setDraftLift((p) => ({ ...p, liftType: e.target.value }))}
          >
            {LIFT_TYPES.map((lt) => (
              <option key={lt} value={lt}>{lt}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Description</label>
          <input
            type="text"
            className="form-input"
            placeholder="Capacity or wings served"
            value={draftLift.description}
            onChange={(e) => setDraftLift((p) => ({ ...p, description: e.target.value }))}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleAddLift}
            style={{ width: '100%' }}
          >
            <Plus size={14} />
            Add Lift
          </button>
        </div>
      </div>

      {liftErr && (
        <div className="text-xs" style={{ color: 'var(--error)', fontWeight: 600 }}>
          {liftErr}
        </div>
      )}

      {(lifts || []).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {lifts.map((lf, idx) => (
            <div
              key={lf.id || idx}
              style={{
                padding: '0.625rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                gap: '0.5rem',
                alignItems: 'center'
              }}
            >
              <input
                type="text"
                className="form-input"
                placeholder="Lift Name"
                value={lf.name || ''}
                onChange={(e) =>
                  onChangeLifts(
                    lifts.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                  )
                }
                style={{ fontSize: '0.78rem', padding: '0.32rem 0.55rem', fontWeight: 600 }}
              />
              <select
                className="form-select"
                value={lf.liftType || 'Passenger Lift'}
                onChange={(e) =>
                  onChangeLifts(
                    lifts.map((item, i) => (i === idx ? { ...item, liftType: e.target.value } : item))
                  )
                }
                style={{ fontSize: '0.78rem', padding: '0.32rem 0.55rem' }}
              >
                {LIFT_TYPES.map((lt) => (
                  <option key={lt} value={lt}>{lt}</option>
                ))}
              </select>
              <input
                type="text"
                className="form-input"
                placeholder="Description"
                value={lf.description || ''}
                onChange={(e) =>
                  onChangeLifts(
                    lifts.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item))
                  )
                }
                style={{ fontSize: '0.78rem', padding: '0.32rem 0.55rem' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => onChangeLifts(lifts.filter((_, i) => i !== idx))}
                  style={{ color: 'var(--error)' }}
                  title="Remove Lift"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CommonAreasSection({ commonAreas = [], onChangeCommonAreas }) {
  const [draft, setDraft] = useState({
    name: '',
    category: 'Parks',
    location: '',
    details: ''
  });
  const [editingIdx, setEditingIdx] = useState(null);
  const [err, setErr] = useState('');

  const handleSaveCommonArea = () => {
    const cleanName = (draft.name || '').trim();
    if (!cleanName) {
      setErr('Please enter a common area name (e.g. Central Park, Clubhouse).');
      return;
    }
    setErr('');
    if (editingIdx !== null) {
      const updated = (commonAreas || []).map((item, idx) =>
        idx === editingIdx
          ? {
              ...item,
              name: cleanName,
              category: draft.category || 'Other Common Areas',
              location: (draft.location || '').trim(),
              details: (draft.details || '').trim()
            }
          : item
      );
      onChangeCommonAreas(updated);
      setEditingIdx(null);
    } else {
      onChangeCommonAreas([
        ...(commonAreas || []),
        {
          id: `ca-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: cleanName,
          category: draft.category || 'Other Common Areas',
          location: (draft.location || '').trim(),
          details: (draft.details || '').trim(),
          status: 'Operational'
        }
      ]);
    }
    setDraft({ name: '', category: 'Parks', location: '', details: '' });
  };

  return (
    <div
      className="card"
      style={{
        padding: '1rem',
        border: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.875rem'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.9375rem', color: 'var(--dark-navy)' }}>
          <MapPin size={16} color="var(--primary-blue)" />
          <span>Property Common Areas (Optional)</span>
        </div>
        {(commonAreas || []).length > 0 && (
          <span className="badge badge-blue">{commonAreas.length} Configured</span>
        )}
      </div>

      {/* Category Quick Chips */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        {COMMON_AREA_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                category: cat,
                name: p.name.trim() ? p.name : cat
              }))
            }
            style={{
              fontSize: '0.72rem',
              padding: '0.22rem 0.55rem',
              border: '1px solid var(--border-color)',
              backgroundColor: draft.category === cat ? 'var(--primary-blue-subtle)' : 'var(--bg-subtle)'
            }}
          >
            + {cat}
          </button>
        ))}
      </div>

      {/* Inputs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 195px), 1fr))', gap: '0.625rem', alignItems: 'end' }}>
        <div>
          <label className="text-xs font-semibold text-muted">Facility Category *</label>
          <select
            className="form-select"
            value={draft.category}
            onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))}
          >
            {COMMON_AREA_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Facility / Area Name *</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Main Swimming Pool, Central Park"
            value={draft.name}
            onChange={(e) => {
              setDraft((p) => ({ ...p, name: e.target.value }));
              if (err) setErr('');
            }}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Location / Zone</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. East Wing Courtyard"
            value={draft.location}
            onChange={(e) => setDraft((p) => ({ ...p, location: e.target.value }))}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Details</label>
          <input
            type="text"
            className="form-input"
            placeholder="Hours, size, or capacity"
            value={draft.details}
            onChange={(e) => setDraft((p) => ({ ...p, details: e.target.value }))}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.4rem' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSaveCommonArea}
            style={{ width: '100%' }}
          >
            <Plus size={14} />
            {editingIdx !== null ? 'Update Area' : 'Add Common Area'}
          </button>
          {editingIdx !== null && (
            <button
              type="button"
              className="btn btn-cancel btn-sm"
              onClick={() => {
                setEditingIdx(null);
                setDraft({ name: '', category: 'Parks', location: '', details: '' });
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {err && (
        <div className="text-xs" style={{ color: 'var(--error)', fontWeight: 600 }}>
          {err}
        </div>
      )}

      {(commonAreas || []).length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '0.625rem' }}>
          {commonAreas.map((ca, idx) => (
            <div
              key={ca.id || idx}
              style={{
                padding: '0.75rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '0.5rem'
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <span className="badge badge-blue" style={{ fontSize: '0.68rem', marginBottom: '0.3rem' }}>
                  {ca.category}
                </span>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--dark-navy)' }}>
                  {ca.name}
                </div>
                {ca.location && (
                  <div className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                    Location: {ca.location}
                  </div>
                )}
                {ca.details && (
                  <div className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                    {ca.details}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => {
                    setEditingIdx(idx);
                    setDraft({
                      name: ca.name || '',
                      category: ca.category || 'Parks',
                      location: ca.location || '',
                      details: ca.details || ''
                    });
                  }}
                  title="Edit Common Area"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => {
                    if (editingIdx === idx) setEditingIdx(null);
                    onChangeCommonAreas(commonAreas.filter((_, i) => i !== idx));
                  }}
                  style={{ color: 'var(--error)' }}
                  title="Remove Common Area"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ParkingManagementSection({
  parkingLevels = [],
  onChangeParkingLevels,
  apartmentId = null,
  apartmentCode = null,
  apartmentName = '',
  apartments = [],
  blocks = []
}) {
  const [levelErr, setLevelErr] = useState('');
  const [slotDrafts, setSlotDrafts] = useState({});

  // + Add Parking Popup State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [popupErr, setPopupErr] = useState('');
  const [popupForm, setPopupForm] = useState({
    name: '',
    levelCode: '',
    twoWheelerSlots: '0',
    fourWheelerSlots: '0',
    visitorSlots: '0'
  });

  // Slot Assignment Popup State
  const [assignModal, setAssignModal] = useState(null); // { levelIdx, slotIdx, slot }
  const [assignForm, setAssignForm] = useState({
    assignmentScope: 'Flat',
    apartmentId: '',
    blockId: '',
    flatId: '',
    flatNumber: '',
    assignedTo: ''
  });
  const [assignErr, setAssignErr] = useState('');

  const addParkingLevel = (
    customName,
    customCode = '',
    { twoWheelerSlots = 0, fourWheelerSlots = 0, visitorSlots = 0 } = {}
  ) => {
    const cleanName = String(customName || '').trim();
    if (!cleanName) {
      return { error: 'Please enter a parking level name.' };
    }
    if ((parkingLevels || []).some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
      return { error: `Parking level "${cleanName}" is already added.` };
    }

    const cleanCode =
      String(customCode || '').trim() ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase();

    const n2w = Math.max(0, parseInt(twoWheelerSlots, 10) || 0);
    const n4w = Math.max(0, parseInt(fourWheelerSlots, 10) || 0);
    const nVis = Math.max(0, parseInt(visitorSlots, 10) || 0);

    let initialSlots = [];
    initialSlots = buildCategorySlots(cleanCode, PARKING_CATEGORIES[0], n2w, initialSlots);
    initialSlots = buildCategorySlots(cleanCode, PARKING_CATEGORIES[1], n4w, initialSlots);
    initialSlots = buildCategorySlots(cleanCode, PARKING_CATEGORIES[2], nVis, initialSlots);

    const next = [
      ...(parkingLevels || []),
      {
        id: `pkg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        apartmentId: apartmentId || null,
        apartmentCode: apartmentCode || null,
        name: cleanName,
        levelCode: cleanCode,
        sortOrder: (parkingLevels || []).length + 1,
        twoWheelerCapacity: n2w,
        fourWheelerCapacity: n4w,
        visitorCapacity: nVis,
        slots: initialSlots
      }
    ];
    onChangeParkingLevels(next);
    setLevelErr('');
    return { ok: true };
  };

  const handleQuickPreset = (preset) => {
    const res = addParkingLevel(preset.name, preset.levelCode);
    if (res?.error) setLevelErr(res.error);
  };

  const openAddPopup = () => {
    setPopupErr('');
    setPopupForm({
      name: '',
      levelCode: '',
      twoWheelerSlots: '0',
      fourWheelerSlots: '0',
      visitorSlots: '0'
    });
    setIsAddModalOpen(true);
  };

  const handleSavePopup = () => {
    const cleanName = popupForm.name.trim();
    const cleanCode = popupForm.levelCode.trim();
    if (!cleanName) {
      setPopupErr('Parking Level Name is required.');
      return;
    }
    if (!cleanCode) {
      setPopupErr('Level Code is required.');
      return;
    }
    const n2w = Number(popupForm.twoWheelerSlots);
    const n4w = Number(popupForm.fourWheelerSlots);
    const nVis = Number(popupForm.visitorSlots);
    if (Number.isNaN(n2w) || n2w < 0 || Number.isNaN(n4w) || n4w < 0 || Number.isNaN(nVis) || nVis < 0) {
      setPopupErr('Slot counts must be 0 or greater.');
      return;
    }

    const res = addParkingLevel(cleanName, cleanCode, {
      twoWheelerSlots: n2w,
      fourWheelerSlots: n4w,
      visitorSlots: nVis
    });
    if (res?.error) {
      setPopupErr(res.error);
      return;
    }
    setIsAddModalOpen(false);
  };

  const updateLevel = (levelIdx, patch) => {
    onChangeParkingLevels(
      parkingLevels.map((lvl, idx) => (idx === levelIdx ? { ...lvl, ...patch } : lvl))
    );
  };

  const removeLevel = (levelIdx) => {
    onChangeParkingLevels(parkingLevels.filter((_, idx) => idx !== levelIdx));
  };

  const handleAddSlot = (levelIdx, catMeta) => {
    const lvl = parkingLevels[levelIdx];
    const draftKey = `${levelIdx}-${catMeta.key}`;
    const rawSlot = (slotDrafts[draftKey] || '').trim();
    if (!rawSlot) return;

    const existingSlots = lvl.slots || [];
    if (existingSlots.some((s) => String(s.slotNumber || '').toLowerCase() === rawSlot.toLowerCase())) {
      setLevelErr(`Slot "${rawSlot}" already exists in ${lvl.name}.`);
      return;
    }
    setLevelErr('');

    const nextSlots = [
      ...existingSlots,
      {
        id: `slot-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        category: catMeta.key,
        slotNumber: rawSlot,
        status: 'Available',
        assignmentScope: 'Unassigned',
        apartmentId: null,
        apartmentName: null,
        flatId: null,
        flatNumber: null,
        assignedTo: null
      }
    ];
    const catCount = nextSlots.filter((s) => s.category === catMeta.key).length;
    updateLevel(levelIdx, {
      slots: nextSlots,
      [catMeta.capField]: Math.max(Number(lvl[catMeta.capField]) || 0, catCount)
    });
    setSlotDrafts((prev) => ({ ...prev, [draftKey]: '' }));
  };

  const handleGenerateCategorySlots = (levelIdx, catMeta) => {
    const lvl = parkingLevels[levelIdx];
    const targetCap = Math.max(0, Number(lvl[catMeta.capField]) || 0);
    if (targetCap <= 0) return;

    const nextSlots = buildCategorySlots(lvl.levelCode, catMeta, targetCap, lvl.slots || []);
    updateLevel(levelIdx, { slots: nextSlots });
  };

  const handleRemoveSlot = (levelIdx, slotIdxToRemove) => {
    const lvl = parkingLevels[levelIdx];
    updateLevel(levelIdx, {
      slots: (lvl.slots || []).filter((_, sIdx) => sIdx !== slotIdxToRemove)
    });
  };

  const scopedBlocks = (blocks || []).filter((b) =>
    apartmentId ? String(b.apartmentId) === String(apartmentId) : !b.apartmentId
  );

  const openAssignSlot = (levelIdx, slotIdx, slot) => {
    const isOccupied =
      String(slot.status || '').toLowerCase() === 'assigned' ||
      (slot.assignmentScope && slot.assignmentScope !== 'Unassigned');
    if (isOccupied) {
      setLevelErr(`Slot "${slot.slotNumber}" is already assigned (${slot.assignedTo || slot.assignmentScope}). Unassign it first to reassign.`);
      return;
    }
    setLevelErr('');
    setAssignErr('');
    const defaultScope =
      slot.category === 'Visitor Parking'
        ? 'Visitor'
        : scopedBlocks.length > 0
        ? 'Flat'
        : 'Apartment';
    const firstBlk = scopedBlocks[0] || blocks[0] || null;
    setAssignForm({
      assignmentScope: defaultScope,
      apartmentId: apartmentId ? String(apartmentId) : apartments[0]?.id ? String(apartments[0].id) : '',
      blockId: firstBlk ? String(firstBlk.id) : '',
      flatId: '',
      flatNumber: '',
      assignedTo: ''
    });
    setAssignModal({ levelIdx, slotIdx, slot });
  };

  const handleConfirmAssignSlot = () => {
    if (!assignModal) return;
    const { levelIdx, slotIdx, slot } = assignModal;
    const currentSlot = parkingLevels[levelIdx]?.slots?.[slotIdx];
    if (
      currentSlot &&
      (String(currentSlot.status || '').toLowerCase() === 'assigned' ||
        (currentSlot.assignmentScope && currentSlot.assignmentScope !== 'Unassigned'))
    ) {
      setAssignErr('This slot is already occupied. Unassign it before assigning again.');
      return;
    }

    const scope = assignForm.assignmentScope;
    let nextPatch = {
      status: 'Assigned',
      assignmentScope: scope,
      apartmentId: apartmentId || assignForm.apartmentId || null,
      apartmentName: apartmentName || null,
      flatId: null,
      flatNumber: null,
      assignedTo: ''
    };

    if (scope === 'Flat') {
      const targetBlk = (scopedBlocks.length > 0 ? scopedBlocks : blocks).find(
        (b) => String(b.id) === String(assignForm.blockId)
      );
      const allFlats = (targetBlk?.floors || []).flatMap((fl) => fl.flats || []);
      const targetFlat = allFlats.find(
        (f) => String(f.id) === String(assignForm.flatId) || String(f.number) === String(assignForm.flatNumber)
      );
      if (!targetFlat) {
        setAssignErr('Please select a flat to assign this parking slot.');
        return;
      }
      nextPatch.flatId = targetFlat.id ? String(targetFlat.id) : null;
      nextPatch.flatNumber = String(targetFlat.number);
      nextPatch.assignedTo = targetBlk
        ? `${targetBlk.name} • Flat ${targetFlat.number}`
        : `Flat ${targetFlat.number}`;
    } else if (scope === 'Apartment') {
      const matchedApt =
        apartments.find((a) => String(a.id) === String(assignForm.apartmentId)) || null;
      const targetAptName = apartmentName || matchedApt?.name || 'Property Community';
      nextPatch.apartmentId = apartmentId || matchedApt?.id || null;
      nextPatch.apartmentName = targetAptName;
      nextPatch.assignedTo = targetAptName;
    } else if (scope === 'Visitor') {
      nextPatch.assignedTo = (assignForm.assignedTo || '').trim() || 'Visitor Parking';
    } else {
      setAssignErr('Select a valid assignment type.');
      return;
    }

    const lvl = parkingLevels[levelIdx];
    const nextSlots = (lvl.slots || []).map((s, idx) =>
      idx === slotIdx ? { ...s, ...nextPatch } : s
    );
    updateLevel(levelIdx, { slots: nextSlots });
    setAssignModal(null);
  };

  const handleUnassignSlot = (levelIdx, slotIdx) => {
    const lvl = parkingLevels[levelIdx];
    const nextSlots = (lvl.slots || []).map((s, idx) =>
      idx === slotIdx
        ? {
            ...s,
            status: 'Available',
            assignmentScope: 'Unassigned',
            apartmentId: null,
            apartmentName: null,
            flatId: null,
            flatNumber: null,
            assignedTo: null
          }
        : s
    );
    updateLevel(levelIdx, { slots: nextSlots });
    setLevelErr('');
  };

  const allSlots = (parkingLevels || []).flatMap((l) => l.slots || []);
  const overallTotal = allSlots.length;
  const overallAssigned = allSlots.filter(
    (s) =>
      String(s.status || '').toLowerCase() === 'assigned' ||
      (s.assignmentScope && s.assignmentScope !== 'Unassigned')
  ).length;
  const overallAvailable = Math.max(0, overallTotal - overallAssigned);

  const selectedAssignBlock = (scopedBlocks.length > 0 ? scopedBlocks : blocks).find(
    (b) => String(b.id) === String(assignForm.blockId)
  );
  const selectableFlats = (selectedAssignBlock?.floors || [])
    .flatMap((fl) => fl.flats || [])
    .filter((f) => !f.isHidden);

  return (
    <>
      <div
        className="card"
        style={{
          padding: '1rem',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.875rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.9375rem', color: 'var(--dark-navy)' }}>
            <Car size={16} color="var(--primary-blue)" />
            <span>
              {apartmentName ? `Parking Management — ${apartmentName}` : 'Parking Management (Optional)'}
            </span>
          </div>

          {overallTotal > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span className="badge badge-slate">Total: {overallTotal}</span>
              <span className="badge badge-blue">Assigned: {overallAssigned}</span>
              <span className="badge badge-green">Available: {overallAvailable}</span>
            </div>
          )}
        </div>

        {/* Quick-Add Presets + Add Parking Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <span className="text-xs text-muted">Quick add level:</span>
          {PARKING_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleQuickPreset(preset)}
              style={{ fontSize: '0.75rem' }}
            >
              <Plus size={12} />
              {preset.name}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openAddPopup}
            style={{ fontSize: '0.75rem' }}
          >
            <Plus size={13} />
            Add Parking
          </button>
        </div>

        {levelErr && (
          <div className="text-xs" style={{ color: 'var(--error)', fontWeight: 600 }}>
            {levelErr}
          </div>
        )}

        {/* Configured Parking Levels */}
        {(parkingLevels || []).length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            {parkingLevels.map((lvl, levelIdx) => {
              const lvlSlots = lvl.slots || [];
              const lvlTotal = lvlSlots.length;
              const lvlAssigned = lvlSlots.filter(
                (s) =>
                  String(s.status || '').toLowerCase() === 'assigned' ||
                  (s.assignmentScope && s.assignmentScope !== 'Unassigned')
              ).length;
              const lvlAvailable = Math.max(0, lvlTotal - lvlAssigned);

              return (
                <div
                  key={lvl.id || levelIdx}
                  style={{
                    padding: '0.875rem',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1px solid var(--primary-blue-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.625rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 240px', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        className="form-input"
                        value={lvl.name}
                        onChange={(e) => updateLevel(levelIdx, { name: e.target.value })}
                        placeholder="Parking level name"
                        style={{ flex: '1 1 170px', fontWeight: 700, fontSize: '0.875rem' }}
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={lvl.levelCode || ''}
                        onChange={(e) => updateLevel(levelIdx, { levelCode: e.target.value })}
                        placeholder="Code"
                        style={{ width: '84px', fontSize: '0.8125rem' }}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-slate" style={{ fontSize: '0.7rem' }}>Total: {lvlTotal}</span>
                      <span className="badge badge-blue" style={{ fontSize: '0.7rem' }}>Assigned: {lvlAssigned}</span>
                      <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>Available: {lvlAvailable}</span>
                      <button
                        type="button"
                        className="btn btn-cancel btn-sm"
                        onClick={() => removeLevel(levelIdx)}
                      >
                        <Trash2 size={13} />
                        Remove Level
                      </button>
                    </div>
                  </div>

                  {/* Categories */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '0.75rem' }}>
                    {PARKING_CATEGORIES.map((catMeta) => {
                      const Icon = catMeta.icon;
                      const draftKey = `${levelIdx}-${catMeta.key}`;
                      const catSlots = (lvl.slots || []).filter((s) => s.category === catMeta.key);
                      const catAssigned = catSlots.filter(
                        (s) =>
                          String(s.status || '').toLowerCase() === 'assigned' ||
                          (s.assignmentScope && s.assignmentScope !== 'Unassigned')
                      ).length;

                      return (
                        <div
                          key={catMeta.key}
                          style={{
                            padding: '0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-color)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.78rem', color: 'var(--dark-navy)' }}>
                              <Icon size={14} color="var(--primary-blue)" />
                              {catMeta.shortLabel}
                            </span>
                            <span className="badge badge-blue" style={{ fontSize: '0.68rem' }}>
                              {catAssigned}/{catSlots.length} Assigned
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <label className="text-xs text-muted" style={{ whiteSpace: 'nowrap' }}>Capacity:</label>
                            <input
                              type="number"
                              min="0"
                              max="1000"
                              className="form-input"
                              value={lvl[catMeta.capField] ?? 0}
                              onChange={(e) =>
                                updateLevel(levelIdx, {
                                  [catMeta.capField]: Math.max(0, parseInt(e.target.value, 10) || 0)
                                })
                              }
                              style={{ width: '72px', padding: '0.25rem 0.45rem', fontSize: '0.78rem' }}
                            />
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleGenerateCategorySlots(levelIdx, catMeta)}
                              style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem' }}
                            >
                              <Sparkles size={12} />
                              Auto Slots
                            </button>
                          </div>

                          <div style={{ display: 'flex', gap: '0.35rem' }}>
                            <input
                              type="text"
                              className="form-input"
                              placeholder={`Add slot (e.g. ${lvl.levelCode || 'B1'}-${catMeta.prefix}-01)`}
                              value={slotDrafts[draftKey] || ''}
                              onChange={(e) =>
                                setSlotDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddSlot(levelIdx, catMeta);
                                }
                              }}
                              style={{ flex: 1, padding: '0.28rem 0.5rem', fontSize: '0.75rem' }}
                            />
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleAddSlot(levelIdx, catMeta)}
                              style={{ padding: '0.28rem 0.55rem' }}
                            >
                              <Plus size={13} />
                            </button>
                          </div>

                          {catSlots.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '150px', overflowY: 'auto' }}>
                              {(lvl.slots || []).map((slot, sIdx) => {
                                if (slot.category !== catMeta.key) return null;
                                const isAssigned =
                                  String(slot.status || '').toLowerCase() === 'assigned' ||
                                  (slot.assignmentScope && slot.assignmentScope !== 'Unassigned');

                                return (
                                  <div
                                    key={slot.id || sIdx}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '0.35rem',
                                      padding: '0.3rem 0.45rem',
                                      borderRadius: 'var(--radius-sm)',
                                      backgroundColor: isAssigned ? 'var(--primary-blue-subtle)' : 'var(--bg-subtle)',
                                      border: `1px solid ${isAssigned ? 'var(--primary-blue-border)' : 'var(--border-color)'}`,
                                      fontSize: '0.72rem'
                                    }}
                                  >
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <span style={{ fontWeight: 700, color: 'var(--dark-navy)' }}>
                                        {slot.slotNumber}
                                      </span>
                                      <span className="text-xs text-muted" style={{ marginLeft: '0.35rem' }}>
                                        {isAssigned
                                          ? `• ${slot.assignedTo || slot.flatNumber || slot.assignmentScope}`
                                          : '• Available'}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                                      {isAssigned ? (
                                        <button
                                          type="button"
                                          className="btn btn-ghost btn-sm"
                                          onClick={() => handleUnassignSlot(levelIdx, sIdx)}
                                          style={{ fontSize: '0.68rem', padding: '0.12rem 0.35rem', color: 'var(--warning)' }}
                                          title="Unassign occupied slot"
                                        >
                                          Unassign
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => openAssignSlot(levelIdx, sIdx, slot)}
                                          style={{ fontSize: '0.68rem', padding: '0.12rem 0.4rem' }}
                                        >
                                          Assign
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveSlot(levelIdx, sIdx)}
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error)', padding: '0 0.15rem', lineHeight: 1 }}
                                        aria-label={`Remove slot ${slot.slotNumber}`}
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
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

      {/* Add Parking Level Popup (Requirement 11) */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Parking Level"
        size="md"
      >
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.25rem' }}
        >
          {popupErr && (
            <div
              style={{
                padding: '0.6rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--error-bg)',
                border: '1px solid var(--error-border)',
                color: 'var(--error)',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
            >
              {popupErr}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label className="form-label">Parking Level Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Basement 1 (B1), Podium 1"
                value={popupForm.name}
                onChange={(e) => {
                  setPopupForm((p) => ({ ...p, name: e.target.value }));
                  if (popupErr) setPopupErr('');
                }}
              />
            </div>
            <div>
              <label className="form-label">Level Code *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. B1, GP, P1"
                value={popupForm.levelCode}
                onChange={(e) => {
                  setPopupForm((p) => ({ ...p, levelCode: e.target.value }));
                  if (popupErr) setPopupErr('');
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label className="form-label">Two-Wheeler Slots</label>
              <input
                type="number"
                min="0"
                max="1000"
                className="form-input"
                placeholder="0"
                value={popupForm.twoWheelerSlots}
                onChange={(e) => setPopupForm((p) => ({ ...p, twoWheelerSlots: e.target.value }))}
              />
            </div>
            <div>
              <label className="form-label">Four-Wheeler Slots</label>
              <input
                type="number"
                min="0"
                max="1000"
                className="form-input"
                placeholder="0"
                value={popupForm.fourWheelerSlots}
                onChange={(e) => setPopupForm((p) => ({ ...p, fourWheelerSlots: e.target.value }))}
              />
            </div>
            <div>
              <label className="form-label">Visitor Parking Slots</label>
              <input
                type="number"
                min="0"
                max="1000"
                className="form-input"
                placeholder="0"
                value={popupForm.visitorSlots}
                onChange={(e) => setPopupForm((p) => ({ ...p, visitorSlots: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-cancel"
            onClick={() => setIsAddModalOpen(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSavePopup}
          >
            <CheckCircle2 size={15} />
            Save Parking
          </button>
        </div>
      </Modal>

      {/* Slot Assignment Popup */}
      <Modal
        isOpen={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={`Assign Parking Slot — ${assignModal?.slot?.slotNumber || ''}`}
        size="md"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1.25rem' }}>
          {assignErr && (
            <div
              style={{
                padding: '0.6rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--error-bg)',
                border: '1px solid var(--error-border)',
                color: 'var(--error)',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
            >
              {assignErr}
            </div>
          )}

          <div>
            <label className="form-label">Assignment Target *</label>
            <select
              className="form-select"
              value={assignForm.assignmentScope}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, assignmentScope: e.target.value }));
                setAssignErr('');
              }}
            >
              <option value="Flat">Individual Flat</option>
              <option value="Apartment">Apartment / Community</option>
              <option value="Visitor">Visitor Parking</option>
            </select>
          </div>

          {assignForm.assignmentScope === 'Flat' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label className="form-label">Tower / Block *</label>
                <select
                  className="form-select"
                  value={assignForm.blockId}
                  onChange={(e) =>
                    setAssignForm((p) => ({ ...p, blockId: e.target.value, flatId: '', flatNumber: '' }))
                  }
                >
                  <option value="">Select Tower / Block</option>
                  {(scopedBlocks.length > 0 ? scopedBlocks : blocks).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Flat Number *</label>
                <select
                  className="form-select"
                  value={assignForm.flatNumber}
                  onChange={(e) => {
                    const f = selectableFlats.find((item) => String(item.number) === String(e.target.value));
                    setAssignForm((p) => ({
                      ...p,
                      flatNumber: e.target.value,
                      flatId: f?.id ? String(f.id) : ''
                    }));
                    setAssignErr('');
                  }}
                >
                  <option value="">Select Flat</option>
                  {selectableFlats.map((fl) => (
                    <option key={fl.id || fl.number} value={fl.number}>
                      {fl.number} ({fl.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {assignForm.assignmentScope === 'Apartment' && !apartmentName && apartments.length > 0 && (
            <div>
              <label className="form-label">Select Apartment</label>
              <select
                className="form-select"
                value={assignForm.apartmentId}
                onChange={(e) => setAssignForm((p) => ({ ...p, apartmentId: e.target.value }))}
              >
                {apartments.map((ap) => (
                  <option key={ap.id} value={ap.id}>
                    {ap.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {assignForm.assignmentScope === 'Visitor' && (
            <div>
              <label className="form-label">Visitor Bay / Label</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Visitor Bay - Gate 1"
                value={assignForm.assignedTo}
                onChange={(e) => setAssignForm((p) => ({ ...p, assignedTo: e.target.value }))}
              />
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-cancel" onClick={() => setAssignModal(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleConfirmAssignSlot}>
            <CheckCircle2 size={15} />
            Assign Slot
          </button>
        </div>
      </Modal>
    </>
  );
}
