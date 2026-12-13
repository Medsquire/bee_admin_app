import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import { useApp } from '../../context/AppContext';
import {
  Wrench,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

export default function PropertyAssignmentModal() {
  const {
    propertyAssignmentModal,
    setPropertyAssignmentModal,
    agencies,
    apartments,
    updateAgency,
    addToast
  } = useApp();

  const { isOpen, agencyId } = propertyAssignmentModal;

  const agency = agencies.find((a) => a.id === agencyId);

  const [selectedPropertyIds, setSelectedPropertyIds] = useState([]);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState('');
  const [requestedServices, setRequestedServices] = useState([]);
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isEligibleProperty = (apt) => {
    if (!apt || !apt.id || !String(apt.name || '').trim()) return false;
    const statusLower = String(apt.status || '').trim().toLowerCase();
    return !['draft', 'inactive', 'archived', 'suspended', 'deleted'].includes(statusLower);
  };

  useEffect(() => {
    if (isOpen && agency) {
      const existingIds = (agency.propertyAssignments || [])
        .map((pa) => {
          const matched = (apartments || []).find(
            (a) => String(a.id) === String(pa.propertyId) || (pa.propertyCode && a.code === pa.propertyCode)
          );
          return matched ? String(matched.id) : String(pa.propertyId || '');
        })
        .filter(Boolean);
      setSelectedPropertyIds(Array.from(new Set(existingIds)));

      const initialServices = agency.services?.length
        ? agency.services.map((s) => s.category)
        : agency.categories || [];
      setRequestedServices(Array.from(new Set(initialServices.filter(Boolean))));
      setStartDate(new Date().toISOString().split('T')[0]);
      setEndDate('');
      setReason('Authorized property maintenance and service deployment.');
    }
  }, [isOpen, agencyId, agency, apartments]);

  if (!isOpen || !agency) return null;

  const existingIdsSet = new Set(
    (agency.propertyAssignments || []).map((pa) => String(pa.propertyId))
  );
  const existingCodesSet = new Set(
    (agency.propertyAssignments || []).map((pa) => pa.propertyCode).filter(Boolean)
  );
  const selectableProperties = (apartments || []).filter(
    (apt) =>
      isEligibleProperty(apt) ||
      existingIdsSet.has(String(apt.id)) ||
      (apt.code && existingCodesSet.has(apt.code))
  );

  const handleToggleProperty = (aptId) => {
    const idStr = String(aptId);
    setSelectedPropertyIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    );
  };

  const handleToggleService = (serviceCat) => {
    setRequestedServices((prev) =>
      prev.includes(serviceCat) ? prev.filter((s) => s !== serviceCat) : [...prev, serviceCat]
    );
  };

  const registeredServicesList = agency.services?.length > 0
    ? Array.from(new Set(agency.services.map((s) => s.category).filter(Boolean)))
    : agency.categories || ['Facility Management'];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const existingByPropId = new Map();
      (agency.propertyAssignments || []).forEach((pa) => {
        const matched = (apartments || []).find(
          (a) => String(a.id) === String(pa.propertyId) || (pa.propertyCode && a.code === pa.propertyCode)
        );
        existingByPropId.set(matched ? String(matched.id) : String(pa.propertyId), pa);
      });

      const nextAssignments = selectedPropertyIds.map((propId) => {
        const existing = existingByPropId.get(propId);
        if (existing) {
          return {
            ...existing,
            requestedServices:
              requestedServices.length > 0 ? requestedServices : existing.requestedServices || []
          };
        }
        const apt = (apartments || []).find((a) => String(a.id) === propId);
        return {
          id: `pa-temp-${propId}`,
          organization: 'Bee Property Management',
          propertyId: propId,
          propertyName: apt?.name || '',
          propertyCode: apt?.code || '',
          propertyType: apt?.propertyType || 'Residential Apartment',
          propertyAddress: apt?.address || '',
          city: apt?.city || '',
          state: apt?.state || '',
          assignmentType: 'Property Assignment',
          assignedBlocks: (apt?.blocks || []).map((b) => String(b.name || b.id)),
          assignedFloorsZones: 'All Floors & Common Areas',
          assignedFacilitiesAreas: [],
          startDate: startDate || new Date().toISOString().split('T')[0],
          endDate: endDate || '',
          requestedServices,
          approvedServices: [],
          approvedBlocks: [],
          propertyContactPerson: apt?.propertyManager || '',
          propertyContactNumber: apt?.propertyManagerContact || '',
          propertyManagerSponsor: apt?.propertyManager || 'Property Manager',
          supportingDocs: [],
          reason: reason.trim() || 'Authorized property maintenance and service deployment.',
          status:
            agency.registrationStatus === 'Approved for Property Assignment' ||
            agency.registrationStatus === 'Approved'
              ? 'Approved'
              : 'Submitted for Approval'
        };
      });

      const ok = await updateAgency(agency.id, {
        ...agency,
        propertyAssignments: nextAssignments
      });
      if (ok) {
        if (addToast) {
          addToast('Property assignments updated successfully.');
        }
        setPropertyAssignmentModal({ isOpen: false, agencyId: null });
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => setPropertyAssignmentModal({ isOpen: false, agencyId: null })}
      title={`Property Assignments — ${agency.name}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Integrated Checkbox Property Selection */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Select Properties
                </h3>
                <p className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                  Check one or more active properties to assign to this agency.
                </p>
              </div>
              <span className="badge badge-blue">
                {selectedPropertyIds.length} {selectedPropertyIds.length === 1 ? 'Property' : 'Properties'} Selected
              </span>
            </div>

            {selectableProperties.length === 0 ? (
              <div className="text-xs text-muted" style={{ padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-color)', textAlign: 'center' }}>
                No active properties available for assignment.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                {selectableProperties.map((apt) => {
                  const idStr = String(apt.id);
                  const isChecked = selectedPropertyIds.includes(idStr);
                  return (
                    <label
                      key={apt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.6rem',
                        padding: '0.75rem 0.9rem',
                        borderRadius: 'var(--radius-md)',
                        border: isChecked ? '1.5px solid var(--primary-blue)' : '1px solid var(--border-color)',
                        backgroundColor: isChecked ? 'var(--primary-blue-subtle)' : 'var(--bg-card)',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleProperty(idStr)}
                        style={{ marginTop: '0.2rem', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--dark-navy)' }}>
                          {apt.name}
                        </div>
                        <div className="text-xs text-muted">
                          {apt.code || 'Property'} • {apt.city || 'Active'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {selectedPropertyIds.length > 0 && (
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', padding: '0.5rem 0.75rem', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                {selectedPropertyIds.map((pid) => {
                  const apt = (apartments || []).find((a) => String(a.id) === pid);
                  return (
                    <span key={pid} className="badge badge-blue">
                      {apt?.name || pid}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <label className="form-label">Assignment Start Date <span style={{ color: 'var(--error)' }}>*</span></label>
              <input
                type="date"
                className="form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="form-label">Assignment End Date</label>
              <input
                type="date"
                className="form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Services to Be Provided */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label className="form-label" style={{ marginBottom: 0 }}>
              Services to Be Provided
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {registeredServicesList.map((srvCat) => {
                const isSelected = requestedServices.includes(srvCat);
                return (
                  <button
                    key={srvCat}
                    type="button"
                    className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => handleToggleService(srvCat)}
                    style={{ fontSize: '0.75rem' }}
                  >
                    <Wrench size={13} />
                    {srvCat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="form-label">Notes / Reason for Assignment</label>
            <textarea
              className="form-input"
              rows="2"
              placeholder="Scope of works, scheduled maintenance, or security post requirement..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {selectedPropertyIds.length === 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              <AlertCircle size={14} />
              <span>Unchecking all properties will clear assigned properties when saved.</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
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
            onClick={() => setPropertyAssignmentModal({ isOpen: false, agencyId: null })}
            disabled={isSaving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSaving}
          >
            <CheckCircle2 size={16} />
            {isSaving ? 'Saving...' : `Save Property Assignments (${selectedPropertyIds.length})`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
