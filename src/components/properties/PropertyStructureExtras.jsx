import React, { useState } from 'react';
import { Plus, Trash2, ArrowUpDown, Car, Bike, Users, Sparkles } from 'lucide-react';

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
  { key: 'Two-Wheeler Parking', capField: 'twoWheelerCapacity', prefix: '2W', icon: Bike },
  { key: 'Four-Wheeler Parking', capField: 'fourWheelerCapacity', prefix: '4W', icon: Car },
  { key: 'Visitor Parking', capField: 'visitorCapacity', prefix: 'V', icon: Users }
];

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
              value={totalLifts === 0 ? '0' : (totalLifts || '')}
              onChange={(e) => {
                const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0);
                onChangeTotalLifts(val);
              }}
              style={{ width: '80px', padding: '0.3rem 0.5rem', fontSize: '0.8125rem' }}
            />
          </div>
        )}
      </div>

      {/* Quick preset pills */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        <span className="text-xs text-muted">Quick fill:</span>
        {LIFT_PRESET_NAMES.map((preset) => (
          <button
            key={preset}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setDraftLift((prev) => ({ ...prev, name: preset, liftType: preset.includes('Service') ? 'Service Lift' : preset.includes('Emergency') ? 'Emergency Lift' : 'Passenger Lift' }))}
            style={{
              fontSize: '0.7rem',
              padding: '0.18rem 0.5rem',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card)'
            }}
          >
            + {preset}
          </button>
        ))}
      </div>

      {/* Add individual lift inputs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '0.625rem' }}>
        <div>
          <label className="text-xs font-semibold text-muted">Lift Name</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Main Lift"
            value={draftLift.name}
            onChange={(e) => {
              setDraftLift((p) => ({ ...p, name: e.target.value }));
              if (liftErr) setLiftErr('');
            }}
            style={{ fontSize: '0.8125rem', padding: '0.4rem 0.65rem' }}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-muted">Lift Type</label>
          <select
            className="form-select"
            value={draftLift.liftType}
            onChange={(e) => setDraftLift((p) => ({ ...p, liftType: e.target.value }))}
            style={{ fontSize: '0.8125rem', padding: '0.4rem 0.65rem' }}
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
            placeholder="Capacity, access floors, notes..."
            value={draftLift.description}
            onChange={(e) => setDraftLift((p) => ({ ...p, description: e.target.value }))}
            style={{ fontSize: '0.8125rem', padding: '0.4rem 0.65rem' }}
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

      {/* Configured Lifts Editable List */}
      {(lifts || []).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {(lifts || []).map((lf, idx) => (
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
                placeholder="Optional description"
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

export function ParkingManagementSection({ parkingLevels = [], onChangeParkingLevels }) {
  const [newLevelName, setNewLevelName] = useState('');
  const [newLevelCode, setNewLevelCode] = useState('');
  const [levelErr, setLevelErr] = useState('');
  const [slotDrafts, setSlotDrafts] = useState({});

  const addParkingLevel = (customName, customCode = '') => {
    const cleanName = (customName ?? newLevelName).trim();
    if (!cleanName) {
      setLevelErr('Please enter a parking level name (e.g. Ground Parking, Basement 1 (B1)).');
      return;
    }
    if ((parkingLevels || []).some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
      setLevelErr(`Parking level "${cleanName}" is already added.`);
      return;
    }
    setLevelErr('');
    const cleanCode =
      (customCode ?? newLevelCode).trim() ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase();

    const next = [
      ...(parkingLevels || []),
      {
        id: `pkg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: cleanName,
        levelCode: cleanCode,
        sortOrder: (parkingLevels || []).length + 1,
        twoWheelerCapacity: 0,
        fourWheelerCapacity: 0,
        visitorCapacity: 0,
        slots: []
      }
    ];
    onChangeParkingLevels(next);
    if (customName === undefined) {
      setNewLevelName('');
      setNewLevelCode('');
    }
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
    if (existingSlots.some((s) => s.slotNumber.toLowerCase() === rawSlot.toLowerCase())) {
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
        status: 'Available'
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

    const existingSlots = [...(lvl.slots || [])];
    const currentCatSlots = existingSlots.filter((s) => s.category === catMeta.key);
    const levelPrefix = (lvl.levelCode || 'P').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();

    let seq = 1;
    while (currentCatSlots.length < targetCap && seq <= targetCap + 200) {
      const candidateNum = `${levelPrefix}-${catMeta.prefix}-${String(seq).padStart(2, '0')}`;
      seq += 1;
      if (existingSlots.some((s) => s.slotNumber.toLowerCase() === candidateNum.toLowerCase())) {
        continue;
      }
      const nextSlot = {
        id: `slot-${Date.now()}-${Math.floor(Math.random() * 10000)}-${seq}`,
        category: catMeta.key,
        slotNumber: candidateNum,
        status: 'Available'
      };
      existingSlots.push(nextSlot);
      currentCatSlots.push(nextSlot);
    }

    updateLevel(levelIdx, { slots: existingSlots });
  };

  const handleRemoveSlot = (levelIdx, slotIdxToRemove) => {
    const lvl = parkingLevels[levelIdx];
    updateLevel(levelIdx, {
      slots: (lvl.slots || []).filter((_, sIdx) => sIdx !== slotIdxToRemove)
    });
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
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.9375rem', color: 'var(--dark-navy)' }}>
          <Car size={16} color="var(--primary-blue)" />
          <span>Parking Management (Optional — Separate from Residential Floors)</span>
        </div>
        <div className="text-xs text-muted" style={{ marginTop: '0.2rem' }}>
          Add ground or basement parking levels and configure Two-Wheeler, Four-Wheeler, and Visitor slots independently.
        </div>
      </div>

      {/* Presets */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span className="text-xs text-muted">Quick add level:</span>
        {PARKING_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => addParkingLevel(preset.name, preset.levelCode)}
            style={{ fontSize: '0.75rem' }}
          >
            <Plus size={12} />
            {preset.name}
          </button>
        ))}
      </div>

      {/* Custom Parking Level Form */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '0.625rem' }}>
        <div>
          <label className="text-xs font-semibold text-muted">Custom Parking Level Name</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Basement 4 (B4) or Podium 1"
            value={newLevelName}
            onChange={(e) => {
              setNewLevelName(e.target.value);
              if (levelErr) setLevelErr('');
            }}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted">Level Code</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. B4 or P1"
            value={newLevelCode}
            onChange={(e) => setNewLevelCode(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => addParkingLevel()}
            style={{ width: '100%' }}
          >
            <Plus size={14} />
            Add Parking Level
          </button>
        </div>
      </div>

      {levelErr && (
        <div className="text-xs" style={{ color: 'var(--error)', fontWeight: 600 }}>
          {levelErr}
        </div>
      )}

      {/* Configured Parking Levels */}
      {(parkingLevels || []).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          {parkingLevels.map((lvl, levelIdx) => (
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
                    style={{ flex: '1 1 180px', fontWeight: 700, fontSize: '0.875rem' }}
                  />
                  <input
                    type="text"
                    className="form-input"
                    value={lvl.levelCode || ''}
                    onChange={(e) => updateLevel(levelIdx, { levelCode: e.target.value })}
                    placeholder="Code"
                    style={{ width: '90px', fontSize: '0.8125rem' }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-cancel btn-sm"
                  onClick={() => removeLevel(levelIdx)}
                >
                  <Trash2 size={13} />
                  Remove Level
                </button>
              </div>

              {/* Categories */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '0.75rem' }}>
                {PARKING_CATEGORIES.map((catMeta) => {
                  const Icon = catMeta.icon;
                  const draftKey = `${levelIdx}-${catMeta.key}`;
                  const catSlots = (lvl.slots || []).filter((s) => s.category === catMeta.key);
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
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, fontSize: '0.78rem', color: 'var(--dark-navy)' }}>
                          <Icon size={14} color="var(--primary-blue)" />
                          {catMeta.key}
                        </span>
                        <span className="badge badge-blue" style={{ fontSize: '0.68rem' }}>
                          {catSlots.length} Slots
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
                          style={{ width: '76px', padding: '0.25rem 0.45rem', fontSize: '0.78rem' }}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleGenerateCategorySlots(levelIdx, catMeta)}
                          style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem' }}
                          title="Auto-generate slot numbers up to Total Capacity"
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
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxHeight: '110px', overflowY: 'auto' }}>
                          {(lvl.slots || []).map((slot, sIdx) => {
                            if (slot.category !== catMeta.key) return null;
                            return (
                              <span
                                key={slot.id || sIdx}
                                className="badge badge-slate"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem' }}
                              >
                                {slot.slotNumber}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSlot(levelIdx, sIdx)}
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error)', padding: 0, lineHeight: 1 }}
                                  aria-label={`Remove slot ${slot.slotNumber}`}
                                >
                                  ×
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
