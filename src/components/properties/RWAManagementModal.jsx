import React, { useState, useEffect, useMemo, useRef } from 'react';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import { useApp } from '../../context/AppContext';
import {
  Plus,
  Edit2,
  Check,
  X,
  Calendar
} from 'lucide-react';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyMemberForm(defaultPropertyId = '', defaultPropertyName = '') {
  return {
    id: '',
    name: '',
    email: '',
    phone: '',
    role: '',
    propertyId: defaultPropertyId ? String(defaultPropertyId) : '',
    propertyName: defaultPropertyName || '',
    blockId: '',
    blockName: '',
    flat: '',
    status: 'Active',
    membershipStartDate: getTodayIso(),
    membershipEndDate: '',
    hasCustomPassword: false
  };
}

export default function RWAManagementModal() {
  const {
    rwaModalApartmentId,
    setRwaModalApartmentId,
    apartments,
    updateRWA,
    rwaRoles,
    addRwaRole,
    addToast
  } = useApp();

  const apartment = useMemo(
    () => apartments.find((a) => String(a.id) === String(rwaModalApartmentId)) || null,
    [apartments, rwaModalApartmentId]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [isMemberFormOpen, setIsMemberFormOpen] = useState(false);
  const [editingMemberIndex, setEditingMemberIndex] = useState(null);
  const [isSavingRwa, setIsSavingRwa] = useState(false);

  // Add Role inline modal/box state
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [newRoleInput, setNewRoleInput] = useState('');
  const [roleError, setRoleError] = useState('');
  const [isSavingRole, setIsSavingRole] = useState(false);

  const [formData, setFormData] = useState({
    status: 'Active',
    name: '',
    regNumber: '',
    regDate: '',
    president: '',
    secretary: '',
    treasurer: '',
    committee: []
  });

  const [memberForm, setMemberForm] = useState(() => createEmptyMemberForm());
  const [memberError, setMemberError] = useState('');

  const lastResetAptIdRef = useRef(null);

  // Reset UI form modes only when the opened modal apartment actually changes
  useEffect(() => {
    const currentId = rwaModalApartmentId ? String(rwaModalApartmentId) : null;
    if (lastResetAptIdRef.current !== currentId) {
      lastResetAptIdRef.current = currentId;
      setIsEditing(apartment && !apartment.rwa ? true : false);
      setIsMemberFormOpen(false);
      setEditingMemberIndex(null);
      setIsAddingRole(false);
      setNewRoleInput('');
      setRoleError('');
      setMemberError('');
      if (apartment) {
        setMemberForm(createEmptyMemberForm(apartment.id, apartment.name));
      } else {
        setMemberForm(createEmptyMemberForm());
      }
    }
  }, [rwaModalApartmentId, apartment]);

  // Sync RWA payload from store without wiping active sub-forms on background refresh
  useEffect(() => {
    if (!apartment) return;

    if (apartment.rwa) {
      setFormData({
        status: apartment.rwa.status || 'Active',
        name: apartment.rwa.name || `${apartment.name} Residents' Welfare Association`,
        regNumber: apartment.rwa.regNumber || '',
        regDate: apartment.rwa.regDate || '',
        president: apartment.rwa.president || '',
        secretary: apartment.rwa.secretary || '',
        treasurer: apartment.rwa.treasurer || '',
        committee: Array.isArray(apartment.rwa.committee)
          ? apartment.rwa.committee.map((m) => ({
              ...m,
              propertyId: m.propertyId ? String(m.propertyId) : String(apartment.id),
              propertyName: m.propertyName || apartment.name,
              blockId: m.blockId ? String(m.blockId) : '',
              blockName: m.blockName || '',
              status: m.status === 'Inactive' ? 'Inactive' : 'Active',
              membershipStartDate: m.membershipStartDate || '',
              membershipEndDate: m.membershipEndDate || '',
              hasCustomPassword: Boolean(m.hasCustomPassword)
            }))
          : []
      });
    } else {
      setFormData({
        status: 'Active',
        name: `${apartment.name} Residents' Welfare Association`,
        regNumber: '',
        regDate: getTodayIso(),
        president: '',
        secretary: '',
        treasurer: '',
        committee: []
      });
    }
  }, [apartment]);

  const selectedMemberProperty = useMemo(
    () => apartments.find((a) => String(a.id) === String(memberForm.propertyId)) || null,
    [apartments, memberForm.propertyId]
  );

  const availableBlocksForMember = useMemo(
    () => selectedMemberProperty?.blocks || [],
    [selectedMemberProperty]
  );

  if (!apartment) return null;

  const handleCloseModal = (e) => {
    if (e) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
    }
    setRwaModalApartmentId(null);
    setIsEditing(false);
    setIsMemberFormOpen(false);
    setEditingMemberIndex(null);
    setIsAddingRole(false);
  };

  const handleSaveRWA = async (e) => {
    e.preventDefault();
    setIsSavingRwa(true);
    try {
      const ok = await updateRWA(apartment.id, formData);
      if (ok) {
        setIsEditing(false);
      }
    } finally {
      setIsSavingRwa(false);
    }
  };

  const openAddMemberForm = () => {
    setEditingMemberIndex(null);
    setMemberError('');
    setIsAddingRole(false);
    setNewRoleInput('');
    setRoleError('');
    setMemberForm(createEmptyMemberForm(apartment.id, apartment.name));
    setIsMemberFormOpen(true);
  };

  const openEditMemberForm = (member, index) => {
    const resolvedPropId = member.propertyId ? String(member.propertyId) : String(apartment.id);
    const matchedProp = apartments.find((a) => String(a.id) === resolvedPropId);
    setEditingMemberIndex(index);
    setMemberError('');
    setIsAddingRole(false);
    setNewRoleInput('');
    setRoleError('');
    setMemberForm({
      id: member.id || '',
      name: member.name || '',
      email: member.email || '',
      phone: member.phone || '',
      role: member.role || '',
      propertyId: resolvedPropId,
      propertyName: member.propertyName || matchedProp?.name || apartment.name,
      blockId: member.blockId ? String(member.blockId) : '',
      blockName: member.blockName || '',
      flat: member.flat || '',
      status: member.status === 'Inactive' ? 'Inactive' : 'Active',
      membershipStartDate: member.membershipStartDate || '',
      membershipEndDate: member.membershipEndDate || '',
      hasCustomPassword: Boolean(member.hasCustomPassword)
    });
    setIsMemberFormOpen(true);
  };

  const handleSaveNewRole = async () => {
    const trimmed = newRoleInput.trim();
    if (!trimmed) {
      setRoleError('Please enter a role name.');
      return;
    }
    if ((rwaRoles || []).some((r) => r.toLowerCase() === trimmed.toLowerCase())) {
      setRoleError(`Role "${trimmed}" already exists.`);
      return;
    }

    setIsSavingRole(true);
    setRoleError('');
    try {
      const saved = await addRwaRole(trimmed);
      if (saved) {
        setMemberForm((prev) => ({ ...prev, role: trimmed }));
        setNewRoleInput('');
        setIsAddingRole(false);
      }
    } finally {
      setIsSavingRole(false);
    }
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    setMemberError('');

    if (!memberForm.name.trim()) {
      setMemberError('Full Name is required.');
      return;
    }
    if (!memberForm.role) {
      setMemberError('Please select a Role.');
      return;
    }
    if (!memberForm.email.trim()) {
      setMemberError('Email address is required for member login and committee directory.');
      return;
    }
    if (!memberForm.propertyId) {
      setMemberError('Please select a Property / Apartment.');
      return;
    }
    if (
      memberForm.membershipStartDate &&
      memberForm.membershipEndDate &&
      memberForm.membershipEndDate < memberForm.membershipStartDate
    ) {
      setMemberError('Membership End Date cannot be earlier than Start Date.');
      return;
    }

    const matchedProp = apartments.find((a) => String(a.id) === String(memberForm.propertyId));
    const matchedBlock = (matchedProp?.blocks || []).find(
      (b) => String(b.id) === String(memberForm.blockId)
    );

    const nextMember = {
      id: memberForm.id || '',
      name: memberForm.name.trim(),
      email: memberForm.email.trim(),
      phone: memberForm.phone.trim(),
      role: memberForm.role,
      propertyId: String(memberForm.propertyId),
      propertyName: matchedProp?.name || memberForm.propertyName || apartment.name,
      blockId: memberForm.blockId ? String(memberForm.blockId) : '',
      blockName: matchedBlock?.name || (memberForm.blockId ? memberForm.blockName : ''),
      flat: memberForm.flat.trim(),
      status: memberForm.status === 'Inactive' ? 'Inactive' : 'Active',
      membershipStartDate: memberForm.membershipStartDate || '',
      membershipEndDate: memberForm.membershipEndDate || '',
      hasCustomPassword: Boolean(memberForm.hasCustomPassword)
    };

    const updatedCommittee =
      editingMemberIndex !== null
        ? formData.committee.map((m, i) => (i === editingMemberIndex ? nextMember : m))
        : [...formData.committee, nextMember];

    const updatedPayload = { ...formData, committee: updatedCommittee };
    setIsSavingRwa(true);
    try {
      const ok = await updateRWA(apartment.id, updatedPayload);
      if (ok) {
        setMemberForm(createEmptyMemberForm(apartment.id, apartment.name));
        setEditingMemberIndex(null);
        setIsMemberFormOpen(false);
      }
    } finally {
      setIsSavingRwa(false);
    }
  };

  const handleToggleMemberStatus = async (index) => {
    const target = formData.committee[index];
    if (!target) return;
    const nextStatus = target.status === 'Inactive' ? 'Active' : 'Inactive';
    const nextEndDate =
      nextStatus === 'Inactive' && !target.membershipEndDate
        ? getTodayIso()
        : target.membershipEndDate || '';

    const updatedCommittee = formData.committee.map((m, i) =>
      i === index ? { ...m, status: nextStatus, membershipEndDate: nextEndDate } : m
    );
    const updatedPayload = { ...formData, committee: updatedCommittee };
    const ok = await updateRWA(apartment.id, updatedPayload);
    if (ok && addToast) {
      addToast(`${target.name} marked as ${nextStatus}. Membership history preserved.`, 'info');
    }
  };

  const allRoleOptions = Array.from(
    new Set([
      ...(rwaRoles || []),
      ...(memberForm.role ? [memberForm.role] : [])
    ])
  );

  return (
    <Modal
      isOpen={Boolean(rwaModalApartmentId)}
      onClose={handleCloseModal}
      title={`RWA Administration — ${apartment.name}`}
      size="xl"
    >
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* 1. Top Section: Only Status Badge & Edit Button (No Summary Cards) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid var(--border-color)'
          }}
        >
          <StatusBadge status={formData.status || 'Active'} />
          {!isEditing && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setIsEditing(true)}
            >
              <Edit2 size={13} />
              Edit
            </button>
          )}
        </div>

        {/* 2. Principal Executive Section (Clean & Simple, No Cards, No Phone/Email/Office Hours) */}
        {isEditing ? (
          <form
            onSubmit={handleSaveRWA}
            style={{
              padding: '1rem 1.25rem',
              backgroundColor: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.875rem'
            }}
          >
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
              Principal Executive
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Association Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter association name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="form-label">Status</label>
                <select
                  className="form-select"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                >
                  <option value="Active">Active</option>
                  <option value="Not Registered">Not Registered</option>
                </select>
              </div>
              <div>
                <label className="form-label">Registration Number</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter registration number"
                  value={formData.regNumber}
                  onChange={(e) => setFormData({ ...formData, regNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Date of Registration</label>
                <input
                  type="date"
                  className="form-input"
                  value={formData.regDate}
                  onChange={(e) => setFormData({ ...formData, regDate: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.875rem' }}>
              <div>
                <label className="form-label">President</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter president name"
                  value={formData.president}
                  onChange={(e) => setFormData({ ...formData, president: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">General Secretary</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter general secretary name"
                  value={formData.secretary}
                  onChange={(e) => setFormData({ ...formData, secretary: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Treasurer</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter treasurer name"
                  value={formData.treasurer}
                  onChange={(e) => setFormData({ ...formData, treasurer: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="btn btn-cancel btn-sm"
                onClick={() => setIsEditing(false)}
                disabled={isSavingRwa}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={isSavingRwa}>
                {isSavingRwa ? 'Saving...' : 'Save RWA Details'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)', margin: '0 0 0.5rem 0' }}>
              Principal Executive
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', fontSize: '0.84375rem' }}>
              <div>
                <span className="text-xs text-muted">President: </span>
                <strong style={{ color: 'var(--dark-navy)' }}>{formData.president || 'Not appointed'}</strong>
              </div>
              <div>
                <span className="text-xs text-muted">General Secretary: </span>
                <strong style={{ color: 'var(--dark-navy)' }}>{formData.secretary || 'Not appointed'}</strong>
              </div>
              <div>
                <span className="text-xs text-muted">Treasurer: </span>
                <strong style={{ color: 'var(--dark-navy)' }}>{formData.treasurer || 'Not appointed'}</strong>
              </div>
            </div>
          </div>
        )}

        {/* 3. Unified Committee Members Section */}
        <div>
          <div className="flex-between" style={{ marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
              Committee Members ({formData.committee ? formData.committee.length : 0})
            </h3>
            {!isMemberFormOpen && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openAddMemberForm}
              >
                <Plus size={14} />
                Add Committee Member
              </button>
            )}
          </div>

          {/* Add / Edit Committee Member Inline Form */}
          {isMemberFormOpen && (
            <form
              onSubmit={handleSaveMember}
              style={{
                padding: '1.125rem',
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--primary-blue-border)',
                marginBottom: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.875rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div className="text-xs font-semibold" style={{ color: 'var(--primary-blue)' }}>
                  {editingMemberIndex !== null ? 'EDIT COMMITTEE MEMBER' : 'ADD COMMITTEE MEMBER'}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => {
                    setIsMemberFormOpen(false);
                    setEditingMemberIndex(null);
                  }}
                >
                  <X size={15} />
                </button>
              </div>

              {memberError && (
                <div
                  style={{
                    padding: '0.625rem 0.875rem',
                    backgroundColor: 'var(--error-bg)',
                    border: '1px solid var(--error-border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--error)',
                    fontSize: '0.75rem',
                    fontWeight: 600
                  }}
                >
                  {memberError}
                </div>
              )}

              {/* Name, Email, Phone */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">
                    Full Name <span style={{ color: 'var(--error)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter member name"
                    value={memberForm.name}
                    onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="form-label">
                    Email <span style={{ color: 'var(--error)' }}>*</span>
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Enter email address"
                    value={memberForm.email}
                    onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="form-label">Phone</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter phone number"
                    value={memberForm.phone}
                    onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                  />
                </div>
              </div>

              {/* Role Dropdown + Add Role, Property, Block */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">
                    Role <span style={{ color: 'var(--error)' }}>*</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <select
                      className="form-select"
                      style={{ flex: 1 }}
                      value={memberForm.role}
                      onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                      required
                    >
                      <option value="">Select Role</option>
                      {allRoleOptions.map((roleName) => (
                        <option key={roleName} value={roleName}>
                          {roleName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setIsAddingRole((prev) => !prev);
                        setRoleError('');
                      }}
                      style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                    >
                      <Plus size={14} />
                      Add Role
                    </button>
                  </div>

                  {isAddingRole && (
                    <div
                      style={{
                        marginTop: '0.5rem',
                        padding: '0.625rem',
                        backgroundColor: 'var(--bg-card)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--primary-blue-border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Enter new role name"
                          value={newRoleInput}
                          onChange={(e) => {
                            setNewRoleInput(e.target.value);
                            if (roleError) setRoleError('');
                          }}
                          style={{ flex: 1, fontSize: '0.75rem', padding: '0.35rem 0.6rem' }}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleSaveNewRole}
                          disabled={isSavingRole}
                        >
                          <Check size={13} />
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setIsAddingRole(false);
                            setNewRoleInput('');
                            setRoleError('');
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                      {roleError && (
                        <div className="text-xs" style={{ color: 'var(--error)', fontWeight: 600 }}>
                          {roleError}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="form-label">
                    Property / Apartment <span style={{ color: 'var(--error)' }}>*</span>
                  </label>
                  <select
                    className="form-select"
                    value={memberForm.propertyId}
                    onChange={(e) => {
                      const nextPropId = e.target.value;
                      const nextProp = apartments.find((a) => String(a.id) === String(nextPropId));
                      setMemberForm({
                        ...memberForm,
                        propertyId: nextPropId,
                        propertyName: nextProp?.name || '',
                        blockId: '',
                        blockName: ''
                      });
                    }}
                    required
                  >
                    <option value="">Select Property / Apartment</option>
                    {apartments.map((apt) => (
                      <option key={apt.id} value={apt.id}>
                        {apt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Block / Tower</label>
                  <select
                    className="form-select"
                    value={memberForm.blockId}
                    onChange={(e) => {
                      const nextBlockId = e.target.value;
                      const nextBlock = availableBlocksForMember.find(
                        (b) => String(b.id) === String(nextBlockId)
                      );
                      setMemberForm({
                        ...memberForm,
                        blockId: nextBlockId,
                        blockName: nextBlock?.name || ''
                      });
                    }}
                    disabled={!memberForm.propertyId}
                  >
                    <option value="">Select Block / Tower</option>
                    {availableBlocksForMember.map((blk) => (
                      <option key={blk.id} value={blk.id}>
                        {blk.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Flat #, Status, Membership Start Date, Membership End Date */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Flat # (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. A-101"
                    value={memberForm.flat}
                    onChange={(e) => setMemberForm({ ...memberForm, flat: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={memberForm.status}
                    onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Membership Start Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={memberForm.membershipStartDate}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, membershipStartDate: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="form-label">Membership End Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={memberForm.membershipEndDate}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, membershipEndDate: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Read-only Default Password field (never retrieves stored password) */}
              <div className="form-group">
                <label className="form-label" htmlFor="rwa-member-default-password">
                  Default Password
                </label>
                <input
                  id="rwa-member-default-password"
                  type="text"
                  className="form-input"
                  value={
                    editingMemberIndex !== null && memberForm.hasCustomPassword
                      ? '********'
                      : 'welcome@123'
                  }
                  readOnly
                  aria-readonly="true"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--text-secondary)',
                    fontFamily: 'monospace',
                    cursor: 'default'
                  }}
                />
                <div className="text-xs text-muted" style={{ marginTop: '0.25rem' }}>
                  {editingMemberIndex !== null && memberForm.hasCustomPassword
                    ? 'Password has been updated by the member (masked for security).'
                    : 'Default Password: welcome@123 — assigned securely hashed for new RWA accounts.'}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-cancel btn-sm"
                  onClick={() => {
                    setIsMemberFormOpen(false);
                    setEditingMemberIndex(null);
                  }}
                  disabled={isSavingRwa}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={isSavingRwa}>
                  {isSavingRwa
                    ? 'Saving...'
                    : editingMemberIndex !== null
                    ? 'Save Changes'
                    : 'Add Member'}
                </button>
              </div>
            </form>
          )}

          {/* Single Unified Committee Members Table */}
          {(!formData.committee || formData.committee.length === 0) ? (
            <div
              style={{
                padding: '1.5rem',
                backgroundColor: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                textAlign: 'center',
                color: 'var(--text-secondary)'
              }}
            >
              No committee members registered yet.
            </div>
          ) : (
            <div className="table-container" style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ fontSize: '0.75rem', tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '0.6rem 0.65rem', width: '56px' }}>S.No</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Member Name</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Role</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Email</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Property &amp; Block</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Membership Period</th>
                    <th style={{ padding: '0.6rem 0.65rem' }}>Status</th>
                    <th style={{ padding: '0.6rem 0.65rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {formData.committee.map((member, index) => (
                    <tr
                      key={member.id || index}
                      style={member.status === 'Inactive' ? { opacity: 0.72 } : undefined}
                    >
                      <td style={{ padding: '0.6rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {index + 1}
                      </td>
                      <td style={{ padding: '0.6rem 0.65rem', maxWidth: '150px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--dark-navy)' }}>
                          {member.name}
                        </div>
                        {member.phone && (
                          <div className="text-xs text-muted">{member.phone}</div>
                        )}
                      </td>
                      <td style={{ padding: '0.6rem 0.65rem' }}>
                        <span className="badge badge-blue">{member.role}</span>
                      </td>
                      <td className="text-xs" style={{ padding: '0.6rem 0.65rem', color: 'var(--text-main)', wordBreak: 'break-word', maxWidth: '175px' }}>
                        {member.email || '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.65rem' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--dark-navy)' }}>
                          {member.propertyName || apartment.name}
                        </div>
                        <div className="text-xs text-muted">
                          {member.blockName || 'All Blocks'}
                          {member.flat ? ` • Flat ${member.flat}` : ''}
                        </div>
                      </td>
                      <td className="text-xs text-muted" style={{ padding: '0.6rem 0.65rem', whiteSpace: 'nowrap' }}>
                        {member.membershipStartDate || member.membershipEndDate ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Calendar size={12} />
                            {member.membershipStartDate || '—'} → {member.membershipEndDate || 'Present'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ padding: '0.6rem 0.65rem', whiteSpace: 'nowrap' }}>
                        <StatusBadge status={member.status || 'Active'} />
                      </td>
                      <td style={{ padding: '0.6rem 0.65rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openEditMemberForm(member, index)}
                            title="Edit member"
                          >
                            <Edit2 size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleMemberStatus(index)}
                            title={
                              member.status === 'Inactive'
                                ? 'Reactivate member'
                                : 'Deactivate member while preserving history'
                            }
                          >
                            {member.status === 'Inactive' ? 'Activate' : 'Deactivate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="modal-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleCloseModal}
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
