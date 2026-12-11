import React, { useState, useMemo, useEffect, useRef } from 'react';
import Modal from '../common/Modal';
import { useApp } from '../../context/AppContext';
import { SERVICE_CATEGORIES } from '../../data/constants';
import adminApi from '../../services/adminApi';
import { Upload, X, FileText, Building2, PlusCircle, AlertCircle } from 'lucide-react';

const ALLOWED_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|pdf)$/i;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function NewMaintenanceModal() {
  const {
    newMaintenanceModalApartmentId,
    newMaintenanceModalContext,
    setNewMaintenanceModalApartmentId,
    apartments,
    serviceCategories,
    createMaintenanceRequest,
    currentUser
  } = useApp();

  const fileInputRef = useRef(null);
  const activePreviewsRef = useRef([]);

  const [formData, setFormData] = useState({
    title: '',
    category: '',
    priority: 'Normal',
    apartmentId: '',
    blockId: '',
    floorId: '',
    locationDescription: '',
    reportedDate: getTodayDateString(),
    description: '',
    reportedBy: 'Admin Portal'
  });

  const [attachments, setAttachments] = useState([]);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const revokePreviews = (items) => {
    (items || []).forEach((item) => {
      if (item?.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
  };

  useEffect(() => {
    activePreviewsRef.current = attachments;
  }, [attachments]);

  useEffect(() => {
    return () => {
      revokePreviews(activePreviewsRef.current);
    };
  }, []);

  useEffect(() => {
    if (!newMaintenanceModalApartmentId) return;

    const targetApt = (apartments || []).find(
      (a) => String(a.id) === String(newMaintenanceModalApartmentId)
    );
    const contextBlockId = newMaintenanceModalContext?.blockId
      ? String(newMaintenanceModalContext.blockId)
      : '';
    const validBlock = targetApt?.blocks?.find((b) => String(b.id) === contextBlockId);
    const contextFloorId =
      validBlock && newMaintenanceModalContext?.floorId
        ? String(newMaintenanceModalContext.floorId)
        : '';
    const validFloor = validBlock?.floors?.find((f) => String(f.id) === contextFloorId);

    revokePreviews(activePreviewsRef.current);
    setAttachments([]);
    setErrors({});
    setIsSubmitting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    setFormData({
      title: '',
      category: '',
      priority: 'Normal',
      apartmentId: String(newMaintenanceModalApartmentId),
      blockId: validBlock ? String(validBlock.id) : '',
      floorId: validFloor ? String(validFloor.id) : '',
      locationDescription: '',
      reportedDate: getTodayDateString(),
      description: '',
      reportedBy: currentUser?.name || 'Admin Portal'
    });
  }, [newMaintenanceModalApartmentId, newMaintenanceModalContext, apartments, currentUser]);

  if (!newMaintenanceModalApartmentId) return null;

  const updateField = (field, value) => {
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

  const handleFileSelect = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    const validEntries = [];
    const invalidMessages = [];

    selectedFiles.forEach((file, idx) => {
      if (!ALLOWED_EXTENSIONS.test(file.name)) {
        invalidMessages.push(`"${file.name}" is not a supported image or PDF file.`);
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        invalidMessages.push(`"${file.name}" exceeds the 10 MB limit.`);
        return;
      }
      const isImage = file.type?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(file.name);
      validEntries.push({
        id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        fileName: file.name,
        fileType: file.type || (isImage ? 'image/jpeg' : 'application/pdf'),
        fileSizeFormatted: formatFileSize(file.size),
        isImage,
        previewUrl: isImage ? URL.createObjectURL(file) : ''
      });
    });

    if (validEntries.length > 0) {
      setAttachments((prev) => [...prev, ...validEntries]);
    }
    if (invalidMessages.length > 0) {
      setErrors((prev) => ({ ...prev, attachments: invalidMessages.join(' ') }));
    } else if (errors.attachments) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.attachments;
        return next;
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (attachmentId) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === attachmentId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== attachmentId);
    });
  };

  const validate = () => {
    const errs = {};
    if (!formData.title.trim()) errs.title = 'Complaint / Issue Title is required';
    if (!formData.category) errs.category = 'Maintenance category is required';
    if (!formData.priority) errs.priority = 'Priority is required';
    if (!formData.apartmentId) errs.apartmentId = 'Apartment Community is required';
    if (!formData.locationDescription.trim()) {
      errs.locationDescription = 'Specific location / affected area is required';
    }
    if (!formData.reportedDate) errs.reportedDate = 'Reported date is required';
    const desc = formData.description.trim();
    if (!desc || desc.length < 15) {
      errs.description = 'Please provide detailed description (at least 15 characters)';
    }
    return errs;
  };

  const handleClose = () => {
    if (isSubmitting) return;
    revokePreviews(attachments);
    setAttachments([]);
    setErrors({});
    setNewMaintenanceModalApartmentId(null);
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
      const uploadedAttachments = [];
      for (let i = 0; i < attachments.length; i += 1) {
        const item = attachments[i];
        const uploaded = await adminApi.uploadFile(item.file);
        uploadedAttachments.push({
          id: `att-${Date.now()}-${i + 1}`,
          rawUrl: uploaded?.url || '',
          url: uploaded?.url || '',
          fileName: uploaded?.fileName || item.fileName,
          fileType: uploaded?.fileType || item.fileType,
          fileSizeFormatted: uploaded?.fileSizeFormatted || item.fileSizeFormatted
        });
      }

      const resolvedBlockName = currentBlock ? currentBlock.name : null;
      const resolvedFloorName = currentFloor ? currentFloor.name : null;
      const specificityText = formData.locationDescription.trim();

      const res = await createMaintenanceRequest({
        title: formData.title.trim(),
        category: formData.category,
        priority: formData.priority,
        apartmentId: formData.apartmentId,
        apartmentName: currentApartment?.name || 'Property Community',
        blockId: formData.blockId || null,
        blockName: resolvedBlockName,
        floorId: formData.floorId || null,
        floorName: resolvedFloorName,
        flatNumber: null,
        scope: formData.floorId ? 'Floor' : formData.blockId ? 'Block' : 'Common Area',
        locationDescription: specificityText,
        reportedDate: formData.reportedDate,
        description: formData.description.trim(),
        reportedBy: formData.reportedBy.trim() || currentUser?.name || 'Admin Portal',
        attachments: uploadedAttachments
      });

      if (res?.success) {
        revokePreviews(attachments);
        setAttachments([]);
        setNewMaintenanceModalApartmentId(null);
      } else {
        setErrors({
          submit: res?.error || 'Failed to submit maintenance issue. Please try again.'
        });
      }
    } catch (err) {
      setErrors({
        submit: err?.message || 'Failed to upload attachments or save maintenance issue.'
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
    <Modal
      isOpen={Boolean(newMaintenanceModalApartmentId)}
      onClose={handleClose}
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
          {/* Context Banner: Property / Block / Floor Scope */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              padding: '0.75rem 1rem',
              backgroundColor: 'var(--light-blue)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--primary-blue-border)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <Building2 size={16} color="var(--primary-blue)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                {currentApartment?.name || 'Selected Property'}
                {currentBlock ? ` • ${currentBlock.name}` : ' • Common Area'}
                {currentFloor ? ` • ${currentFloor.name}` : ''}
              </div>
            </div>
            <span className="badge badge-blue" style={{ fontSize: '0.6875rem' }}>
              Apartment / Block / Floor Level
            </span>
          </div>

          {/* Issue / Complaint Title */}
          <div>
            <label className="form-label">
              Complaint / Issue Title <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Passenger Lift #2 sensor error or Water pressure low in B-Wing"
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
                <option value="High">High</option>
              </select>
              {errors.priority && <div style={errorStyle}>{errors.priority}</div>}
            </div>
          </div>

          {/* Location Hierarchy Selection (Strictly Apartment, Block, Floor — No Flat Level) */}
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
            <div className="text-xs font-semibold" style={{ color: 'var(--dark-navy)', letterSpacing: '0.03em' }}>
              PROPERTY & FACILITY LOCATION
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
              <div>
                <label className="form-label">
                  Apartment Community <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <select
                  className="form-select"
                  value={formData.apartmentId}
                  onChange={(e) => {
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
                <label className="form-label">Block / Tower (Optional)</label>
                <select
                  className="form-select"
                  value={formData.blockId}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      blockId: e.target.value,
                      floorId: ''
                    }))
                  }
                >
                  <option value="">Common Area (Entire Property)</option>
                  {(currentApartment?.blocks || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
              {formData.blockId && (
                <div>
                  <label className="form-label">Floor (Optional)</label>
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

              <div style={!formData.blockId ? { gridColumn: '1 / -1' } : undefined}>
                <label className="form-label">
                  Specific Location / Affected Area <span style={{ color: 'var(--error)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Tower A Floor 6 Lift Lobby, Central Park North"
                  value={formData.locationDescription}
                  onChange={(e) => updateField('locationDescription', e.target.value)}
                  style={errors.locationDescription ? { borderColor: 'var(--error)' } : undefined}
                  required
                />
                {errors.locationDescription && (
                  <div style={errorStyle}>{errors.locationDescription}</div>
                )}
              </div>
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

          {/* Detailed Description (Matching RWA 15-char validation rule) */}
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
              placeholder="Describe symptoms, when it started, error codes on display, or any safety precautions taken..."
              value={formData.description}
              onChange={(e) => updateField('description', e.target.value)}
              style={errors.description ? { borderColor: 'var(--error)' } : undefined}
              required
            />
            {errors.description && <div style={errorStyle}>{errors.description}</div>}
          </div>

          {/* Photo / Attachment Upload UI (Reusing RWA attachment zone & /api/Upload) */}
          <div>
            <label className="form-label">Attach Photos / Supporting Files</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              style={{
                border: '2px dashed var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '1.125rem',
                textAlign: 'center',
                backgroundColor: 'var(--bg-subtle)',
                cursor: 'pointer'
              }}
            >
              <Upload size={22} style={{ color: 'var(--primary-blue)', margin: '0 auto 0.375rem' }} />
              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-main)' }}>
                Click to attach images or PDFs (PNG, JPG, WEBP, PDF • max 10 MB)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                multiple
                style={{ display: 'none' }}
                id="admin-maintenance-attachments"
                onChange={handleFileSelect}
              />
              <span
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '0.625rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <Upload size={13} />
                Browse Files
              </span>
            </div>
            {errors.attachments && <div style={errorStyle}>{errors.attachments}</div>}

            {attachments.length > 0 && (
              <div
                style={{
                  marginTop: '0.75rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                  gap: '0.625rem'
                }}
              >
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.625rem',
                      padding: '0.5rem 0.625rem',
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-sm)'
                    }}
                  >
                    {att.isImage && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.fileName}
                        style={{
                          width: '38px',
                          height: '38px',
                          objectFit: 'cover',
                          borderRadius: 'var(--radius-sm)',
                          flexShrink: 0
                        }}
                      />
                    ) : (
                      <FileText size={20} color="var(--primary-blue)" style={{ flexShrink: 0 }} />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: 'var(--dark-navy)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                        title={att.fileName}
                      >
                        {att.fileName}
                      </div>
                      <div className="text-xs text-muted">{att.fileSizeFormatted}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => handleRemoveAttachment(att.id)}
                      aria-label={`Remove ${att.fileName}`}
                      title="Remove attachment"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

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
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            <PlusCircle size={16} />
            {isSubmitting ? 'Submitting Issue...' : 'Submit Maintenance Issue'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
