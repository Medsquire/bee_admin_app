import React, { useState, useMemo, useEffect, useRef } from 'react';
import Modal from '../common/Modal';
import DraftConfirmDialog from '../common/DraftConfirmDialog';
import ImageUploadDropzone from '../common/ImageUploadDropzone';
import { useApp } from '../../context/AppContext';
import { SERVICE_CATEGORIES } from '../../data/constants';
import { Building2, AlertCircle } from 'lucide-react';

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function NewMaintenanceModal() {
  const {
    newMaintenanceModalApartmentId,
    newMaintenanceModalContext,
    setNewMaintenanceModalApartmentId,
    apartments,
    serviceCategories,
    createMaintenanceRequest,
    updateMaintenanceRequest,
    currentUser
  } = useApp();

  const [formData, setFormData] = useState({
    title: '',
    category: '',
    priority: 'Normal',
    apartmentId: '',
    blockId: '',
    floorId: '',
    reportedDate: getTodayDateString(),
    description: '',
    reportedBy: 'Admin Portal'
  });

  const [attachments, setAttachments] = useState([]);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [showDraftConfirm, setShowDraftConfirm] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState(null);

  const initialSnapshotRef = useRef('');
  const hasUserEditedRef = useRef(false);
  const initializedOpenKeyRef = useRef('');

  const categories = useMemo(() => {
    const activeNames = (serviceCategories || [])
      .filter((c) => c.status === 'Active' || !c.status)
      .sort((a, b) => Number(a.id || 999) - Number(b.id || 999))
      .map((c) => c.name)
      .filter(Boolean);
    return activeNames.length > 0 ? activeNames : SERVICE_CATEGORIES;
  }, [serviceCategories]);

  const currentApartment = useMemo(
    () => (apartments || []).find((a) => String(a.id) === String(formData.apartmentId)),
    [apartments, formData.apartmentId]
  );

  const currentBlock = useMemo(
    () => (currentApartment?.blocks || []).find((b) => String(b.id) === String(formData.blockId)),
    [currentApartment, formData.blockId]
  );

  const currentFloor = useMemo(
    () => (currentBlock?.floors || []).find((f) => String(f.id) === String(formData.floorId)),
    [currentBlock, formData.floorId]
  );

  useEffect(() => {
    if (!newMaintenanceModalApartmentId) {
      hasUserEditedRef.current = false;
      initializedOpenKeyRef.current = '';
      setShowDraftConfirm(false);
      setEditingDraftId(null);
      return;
    }

    const openKey = `${newMaintenanceModalApartmentId}::${newMaintenanceModalContext?.draftTicket?.id || ''}::${newMaintenanceModalContext?.blockId || ''}::${newMaintenanceModalContext?.floorId || ''}`;
    if (initializedOpenKeyRef.current === openKey || hasUserEditedRef.current) {
      return;
    }
    initializedOpenKeyRef.current = openKey;

    const draft = newMaintenanceModalContext?.draftTicket || null;
    const targetApt = (apartments || []).find(
      (a) => String(a.id) === String(draft?.apartmentId || newMaintenanceModalApartmentId)
    );
    const contextBlockId = draft?.blockId || newMaintenanceModalContext?.blockId || '';
    const validBlock = targetApt?.blocks?.find((b) => String(b.id) === String(contextBlockId));
    const contextFloorId =
      validBlock && (draft?.floorId || newMaintenanceModalContext?.floorId)
        ? String(draft?.floorId || newMaintenanceModalContext?.floorId)
        : '';
    const validFloor = validBlock?.floors?.find((f) => String(f.id) === contextFloorId);

    const rawPriority = String(draft?.priority || 'Normal').trim();
    const mappedPriority =
      rawPriority.toLowerCase() === 'urgent' || rawPriority.toLowerCase() === 'high'
        ? 'Urgent'
        : 'Normal';

    const initialForm = {
      title: draft?.title || '',
      category: draft?.category || '',
      priority: mappedPriority,
      apartmentId: String(draft?.apartmentId || newMaintenanceModalApartmentId),
      blockId: validBlock ? String(validBlock.id) : '',
      floorId: validFloor ? String(validFloor.id) : '',
      reportedDate: draft?.reportedDate || getTodayDateString(),
      description: draft?.description || '',
      reportedBy: draft?.reportedBy || currentUser?.name || 'Admin Portal'
    };

    const initialAttachments = Array.isArray(draft?.attachments)
      ? draft.attachments
          .filter((att) => att && (att.rawUrl || att.url))
          .map((att, idx) => ({
            id: att.id || `att-${idx + 1}`,
            url: att.rawUrl || att.url,
            fileName: att.fileName || `Photo ${idx + 1}`,
            fileType: att.fileType || 'image/webp',
            fileSizeFormatted: att.fileSizeFormatted || ''
          }))
      : [];

    setFormData(initialForm);
    setAttachments(initialAttachments);
    setEditingDraftId(draft?.id || null);
    setErrors({});
    setIsSubmitting(false);
    setShowDraftConfirm(false);
    hasUserEditedRef.current = false;
    initialSnapshotRef.current = JSON.stringify({ form: initialForm, attachments: initialAttachments });
  }, [newMaintenanceModalApartmentId, newMaintenanceModalContext, apartments, currentUser]);

  if (!newMaintenanceModalApartmentId) return null;

  const updateField = (field, value) => {
    hasUserEditedRef.current = true;
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field] || errors.submit) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        delete next.submit;
        return next;
      });
    }
  };

  const handleAddPhotos = (uploadedItems) => {
    hasUserEditedRef.current = true;
    setAttachments((prev) => [...prev, ...uploadedItems]);
    setErrors((prev) => {
      if (!prev.attachments) return prev;
      const next = { ...prev };
      delete next.attachments;
      return next;
    });
  };

  const handleRemovePhoto = (_item, idx) => {
    hasUserEditedRef.current = true;
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const validate = () => {
    const errs = {};
    if (!formData.title.trim()) errs.title = 'Issue Title is required';
    if (!formData.category) errs.category = 'Maintenance category is required';
    if (!formData.priority) errs.priority = 'Priority is required';
    if (!formData.apartmentId) errs.apartmentId = 'Apartment Community is required';
    if (!formData.reportedDate) errs.reportedDate = 'Reported date is required';
    const desc = formData.description.trim();
    if (!desc || desc.length < 15) {
      errs.description = 'Please provide detailed description (at least 15 characters)';
    }
    return errs;
  };

  const closeImmediately = () => {
    setShowDraftConfirm(false);
    setAttachments([]);
    setErrors({});
    setEditingDraftId(null);
    setNewMaintenanceModalApartmentId(null);
  };

  const hasEnteredData = () => {
    if (!hasUserEditedRef.current) return false;
    if (editingDraftId) {
      return (
        JSON.stringify({ form: formData, attachments }) !== initialSnapshotRef.current
      );
    }
    return (
      Boolean(formData.title.trim()) ||
      Boolean(formData.category) ||
      Boolean(formData.description.trim()) ||
      attachments.length > 0 ||
      JSON.stringify({ form: formData, attachments }) !== initialSnapshotRef.current
    );
  };

  const handleRequestClose = () => {
    if (isSubmitting || isUploadingPhotos || showDraftConfirm) return;
    if (!hasEnteredData()) {
      closeImmediately();
      return;
    }
    setShowDraftConfirm(true);
  };

  const buildIssuePayload = (statusValue) => {
    const resolvedBlockName = currentBlock ? currentBlock.name : null;
    const resolvedFloorName = currentFloor ? currentFloor.name : null;
    const derivedLocation = [
      currentApartment?.name,
      resolvedBlockName || 'Common Area',
      resolvedFloorName
    ]
      .filter(Boolean)
      .join(' • ');

    return {
      title: formData.title.trim(),
      category: formData.category,
      priority: formData.priority || 'Normal',
      status: statusValue,
      apartmentId: formData.apartmentId,
      apartmentName: currentApartment?.name || 'Property Community',
      blockId: formData.blockId || null,
      blockName: resolvedBlockName,
      floorId: formData.floorId || null,
      floorName: resolvedFloorName,
      flatNumber: null,
      scope: formData.floorId ? 'Floor' : formData.blockId ? 'Block' : 'Common Area',
      locationDescription: derivedLocation,
      reportedDate: formData.reportedDate || getTodayDateString(),
      description: formData.description.trim(),
      reportedBy: formData.reportedBy.trim() || currentUser?.name || 'Admin Portal',
      attachments
    };
  };

  const handleSaveDraft = async () => {
    setIsSubmitting(true);
    setErrors({});
    try {
      const payload = buildIssuePayload('Draft');
      const res = editingDraftId
        ? await updateMaintenanceRequest(editingDraftId, payload)
        : await createMaintenanceRequest(payload);
      if (res?.success) {
        closeImmediately();
      } else {
        setShowDraftConfirm(false);
        setErrors({
          submit: res?.error || 'Failed to save draft maintenance issue.'
        });
      }
    } catch (err) {
      setShowDraftConfirm(false);
      setErrors({
        submit: err?.message || 'Failed to save draft maintenance issue.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrs = validate();
    if (Object.keys(validationErrs).length > 0) {
      setErrors(validationErrs);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const payload = buildIssuePayload('Reported');
      const res = editingDraftId
        ? await updateMaintenanceRequest(editingDraftId, payload)
        : await createMaintenanceRequest(payload);

      if (res?.success) {
        closeImmediately();
      } else {
        setErrors({
          submit: res?.error || 'Failed to submit maintenance issue. Please try again.'
        });
      }
    } catch (err) {
      setErrors({
        submit: err?.message || 'Failed to save maintenance issue.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const errorStyle = {
    fontSize: '0.75rem',
    color: 'var(--error, #DC2626)',
    marginTop: '0.3rem',
    fontWeight: 500
  };

  return (
    <>
      <Modal
        isOpen={Boolean(newMaintenanceModalApartmentId)}
        onClose={handleRequestClose}
        title="Report Maintenance & Facility Issue"
        size="lg"
      >
        <form
          noValidate
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            flex: 1,
            minHeight: 0,
            overflow: 'hidden'
          }}
        >
          <div
            className="modal-body"
            style={{
              flex: 1,
              overflowY: 'auto',
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}
          >
            {/* Property Context Card (without right-side scope badge) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1rem',
                backgroundColor: 'var(--light-blue)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--primary-blue-border)'
              }}
            >
              <Building2 size={16} color="var(--primary-blue)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                {currentApartment?.name || 'Selected Property'}
                {currentBlock ? ` • ${currentBlock.name}` : ' • Common Area'}
                {currentFloor ? ` • ${currentFloor.name}` : ''}
              </div>
            </div>

            {/* Issue Title */}
            <div>
              <label className="form-label">
                Issue Title <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Enter issue title (e.g. Passenger Lift #2 sensor error)"
                value={formData.title}
                onChange={(e) => updateField('title', e.target.value)}
                style={errors.title ? { borderColor: 'var(--error)' } : undefined}
                required
              />
              {errors.title && <div style={errorStyle}>{errors.title}</div>}
            </div>

            {/* Category & Priority */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
              <div>
                <label className="form-label">
                  Maintenance Category <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <select
                  className="form-select"
                  value={formData.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  style={errors.category ? { borderColor: 'var(--error)' } : undefined}
                  required
                >
                  <option value="">Select Maintenance Category</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {errors.category && <div style={errorStyle}>{errors.category}</div>}
              </div>

              <div>
                <label className="form-label">
                  Priority Level <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <select
                  className="form-select"
                  value={formData.priority}
                  onChange={(e) => updateField('priority', e.target.value)}
                  style={errors.priority ? { borderColor: 'var(--error)' } : undefined}
                  required
                >
                  <option value="">Select Priority</option>
                  <option value="Normal">Normal</option>
                  <option value="Urgent">Urgent</option>
                </select>
                {errors.priority && <div style={errorStyle}>{errors.priority}</div>}
              </div>
            </div>

            {/* Location Hierarchy Selection (Strictly Apartment, Block/Tower, Floor) */}
            <div
              style={{
                padding: '1rem',
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.875rem'
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.875rem' }}>
                <div>
                  <label className="form-label">
                    Apartment Community <span style={{ color: 'var(--error)' }}>*</span>
                  </label>
                  <select
                    className="form-select"
                    value={formData.apartmentId}
                    onChange={(e) => {
                      hasUserEditedRef.current = true;
                      const nextAptId = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        apartmentId: nextAptId,
                        blockId: '',
                        floorId: ''
                      }));
                      if (errors.apartmentId) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.apartmentId;
                          return next;
                        });
                      }
                    }}
                    style={errors.apartmentId ? { borderColor: 'var(--error)' } : undefined}
                    required
                  >
                    <option value="">Select Apartment Community</option>
                    {(apartments || []).map((apt) => (
                      <option key={apt.id} value={apt.id}>
                        {apt.name}
                      </option>
                    ))}
                  </select>
                  {errors.apartmentId && <div style={errorStyle}>{errors.apartmentId}</div>}
                </div>

                <div>
                  <label className="form-label">Block / Tower</label>
                  <select
                    className="form-select"
                    value={formData.blockId}
                    onChange={(e) => {
                      hasUserEditedRef.current = true;
                      setFormData((prev) => ({
                        ...prev,
                        blockId: e.target.value,
                        floorId: ''
                      }));
                    }}
                  >
                    <option value="">Common Area (Entire Property)</option>
                    {(currentApartment?.blocks || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {formData.blockId && (
                  <div>
                    <label className="form-label">Floor</label>
                    <select
                      className="form-select"
                      value={formData.floorId}
                      onChange={(e) => updateField('floorId', e.target.value)}
                    >
                      <option value="">Block Common Area</option>
                      {(currentBlock?.floors || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Reported Date & Reported By */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
              <div>
                <label className="form-label">
                  Reported Date <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <input
                  type="date"
                  className="form-input"
                  value={formData.reportedDate}
                  onChange={(e) => updateField('reportedDate', e.target.value)}
                  style={errors.reportedDate ? { borderColor: 'var(--error)' } : undefined}
                  required
                />
                {errors.reportedDate && <div style={errorStyle}>{errors.reportedDate}</div>}
              </div>

              <div>
                <label className="form-label">Reported By</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter reporter name"
                  value={formData.reportedBy}
                  onChange={(e) => updateField('reportedBy', e.target.value)}
                />
              </div>
            </div>

            {/* Detailed Description */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
                <label className="form-label" style={{ marginBottom: 0 }}>
                  Detailed Description of Problem <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <span className="text-xs text-muted">
                  {formData.description.trim().length} / 15 min chars
                </span>
              </div>
              <textarea
                className="form-textarea"
                rows={4}
                placeholder="Describe symptoms, when it started, or safety precautions taken"
                value={formData.description}
                onChange={(e) => updateField('description', e.target.value)}
                style={errors.description ? { borderColor: 'var(--error)' } : undefined}
                required
              />
              {errors.description && <div style={errorStyle}>{errors.description}</div>}
            </div>

            {/* Unified Multi-Image Upload Zone (shared with Property Images) */}
            <ImageUploadDropzone
              label="Attach Photos"
              images={attachments}
              onAddImages={handleAddPhotos}
              onRemoveImage={handleRemovePhoto}
              onUploadingChange={setIsUploadingPhotos}
              disabled={isSubmitting}
              showCoverControl={false}
            />

            {errors.submit && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem 0.875rem',
                  backgroundColor: 'var(--error-bg)',
                  border: '1px solid var(--error-border)',
                  color: 'var(--error)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.8125rem',
                  fontWeight: 600
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{errors.submit}</span>
              </div>
            )}
          </div>

          <div className="modal-footer" style={{ flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-cancel"
              onClick={handleRequestClose}
              disabled={isSubmitting || isUploadingPhotos}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || isUploadingPhotos}
            >
              {isSubmitting ? 'Submitting Issue...' : 'Submit Maintenance Issue'}
            </button>
          </div>
        </form>
      </Modal>

      <DraftConfirmDialog
        isOpen={showDraftConfirm}
        entityLabel="maintenance issue"
        saveDraftLabel="Save Draft"
        isSaving={isSubmitting}
        onSaveDraft={handleSaveDraft}
        onDiscard={closeImmediately}
        onContinue={() => setShowDraftConfirm(false)}
      />
    </>
  );
}
