import React, { useState, useEffect, useRef } from 'react';
import Modal from '../common/Modal';
import DraftConfirmDialog from '../common/DraftConfirmDialog';
import { useApp } from '../../context/AppContext';
import adminApi, { resolveFileUrl, unresolveFileUrl } from '../../services/adminApi';
import {
  SERVICE_CATEGORIES,
  BUSINESS_TYPES,
  AGENT_TYPES,
  PREFERRED_CONTACT_METHODS,
  REGISTRATION_STATUSES,
  AGENCY_DOCUMENT_TYPES
} from '../../data/constants';
import {
  User,
  Building2,
  Phone,
  Wrench,
  FileText,
  CheckCircle2,
  Plus,
  Trash2,
  Upload,
  AlertCircle,
  Key,
  Eye,
  EyeOff,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { hashPassword, generateSecurePassword } from '../../utils/crypto';

function createEmptyAgencyForm() {
  return {
    agent: {
      firstName: '',
      lastName: '',
      profilePhoto: null,
      designation: '',
      phone: '',
      alternatePhone: '',
      email: '',
      preferredLanguage: '',
      agentType: '',
      employeeId: '',
      emergencyContactName: '',
      emergencyContactNumber: ''
    },
    company: {
      name: '',
      registeredCompanyName: '',
      businessType: '',
      registrationNumber: '',
      gstin: '',
      pan: '',
      website: '',
      yearOfEstablishment: '',
      numberOfEmployees: '',
      companyEmail: '',
      companyPhone: '',
      addressLine1: '',
      addressLine2: '',
      country: '',
      state: '',
      city: '',
      pinCode: '',
      description: '',
      authorizedSignatoryName: '',
      authorizedSignatoryDesignation: ''
    },
    contacts: {
      primaryContactName: '',
      primaryContactDesignation: '',
      primaryContactMobile: '',
      primaryContactEmail: '',
      alternateContactPerson: '',
      alternateContactMobile: '',
      accountsBillingName: '',
      accountsBillingEmail: '',
      accountsBillingPhone: '',
      preferredContactMethod: '',
      preferredContactTime: ''
    },
    services: [],
    documents: [],
    registrationRefNumber: '',
    submissionDate: '',
    registrationStatus: '',
    termsAccepted: false,
    declarationAccepted: false
  };
}

function createEmptyNewService() {
  return {
    category: '',
    specialization: '',
    description: '',
    otherServiceName: '',
    coverageArea: '',
    experienceYears: '',
    certifications: '',
    availability: ''
  };
}

function createEmptyNewDoc() {
  return {
    documentType: '',
    fileName: '',
    expiryDate: '',
    remarks: ''
  };
}

function hasAnyAgencyValues(data, portalUser, portalPass) {
  const flatStrings = [
    ...Object.values(data.agent || {}).filter((v) => typeof v === 'string'),
    ...Object.values(data.company || {}).filter((v) => typeof v === 'string' || typeof v === 'number'),
    ...Object.values(data.contacts || {}).filter((v) => typeof v === 'string'),
    data.registrationRefNumber,
    data.registrationStatus,
    portalUser,
    portalPass
  ];
  if (flatStrings.some((v) => String(v || '').trim() !== '')) return true;
  if (data.termsAccepted || data.declarationAccepted) return true;
  if ((data.services || []).length > 0) return true;
  if ((data.documents || []).length > 0) return true;
  return false;
}

export default function AgencyOnboardingModal() {
  const {
    agencyOnboardingModal,
    setAgencyOnboardingModal,
    agencies,
    addAgency,
    updateAgency,
    allCategoryNames,
    setAddServiceCategoryModal,
    agencyBusinessTypes,
    agencyAgentTypes,
    agencyContactMethods
  } = useApp();

  const availableBusinessTypes = agencyBusinessTypes || BUSINESS_TYPES;
  const availableAgentTypes = agencyAgentTypes || AGENT_TYPES;
  const availableContactMethods = agencyContactMethods || PREFERRED_CONTACT_METHODS;

  const { isOpen, mode, agencyId } = agencyOnboardingModal;
  const isEditMode = mode === 'edit';

  const [activeStep, setActiveStep] = useState(1); // 1: Personal, 2: Company, 3: Contact, 4: Services, 5: Documents, 6: Review
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingDocs, setIsUploadingDocs] = useState(false);
  const [showDraftConfirm, setShowDraftConfirm] = useState(false);

  // Portal Account Credentials State
  const [portalUsername, setPortalUsername] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalConfirm, setPortalConfirm] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);

  const [rawFormData, setRawFormData] = useState(createEmptyAgencyForm);
  const formData = rawFormData;

  const initialSnapshotRef = useRef('');
  const hasUserEditedRef = useRef(false);
  const hydratedKeyRef = useRef('');

  const setFormData = (updater) => {
    hasUserEditedRef.current = true;
    setFormError('');
    setRawFormData(updater);
  };

  // State for Service builder
  const [newService, setNewService] = useState(createEmptyNewService);

  // State for Document builder
  const [newDoc, setNewDoc] = useState(createEmptyNewDoc);

  useEffect(() => {
    if (!isOpen) {
      hydratedKeyRef.current = '';
      hasUserEditedRef.current = false;
      setShowDraftConfirm(false);
      setFormError('');
      return;
    }

    if (isEditMode && agencyId) {
      const ag = agencies.find((a) => a.id === agencyId);
      if (ag) {
        const key = `${ag.id}|${ag.name || ''}|${ag.services?.length || 0}|${ag.documents?.length || 0}|${ag.company?.name || ''}|${ag.agent?.firstName || ''}`;
        if (!hasUserEditedRef.current && hydratedKeyRef.current !== key) {
          const isDraftRecord = ag.registrationStatus === 'Draft';
          const hydrated = {
            agent: ag.agent
              ? {
                  ...createEmptyAgencyForm().agent,
                  ...ag.agent
                }
              : {
                  ...createEmptyAgencyForm().agent,
                  firstName: ag.contactPerson?.split(' ')[0] || '',
                  lastName: ag.contactPerson?.split(' ').slice(1).join(' ') || '',
                  phone: ag.phone || '',
                  email: ag.email || ''
                },
            company: ag.company
              ? {
                  ...createEmptyAgencyForm().company,
                  ...ag.company,
                  yearOfEstablishment: ag.company.yearOfEstablishment
                    ? String(ag.company.yearOfEstablishment)
                    : '',
                  numberOfEmployees: ag.company.numberOfEmployees
                    ? String(ag.company.numberOfEmployees)
                    : ''
                }
              : {
                  ...createEmptyAgencyForm().company,
                  name: ag.name || '',
                  registeredCompanyName: ag.name || '',
                  numberOfEmployees: ag.totalPersonnel ? String(ag.totalPersonnel) : '',
                  companyEmail: ag.email || '',
                  companyPhone: ag.phone || '',
                  authorizedSignatoryName: ag.contactPerson || ''
                },
            contacts: ag.contacts
              ? {
                  ...createEmptyAgencyForm().contacts,
                  ...ag.contacts
                }
              : {
                  ...createEmptyAgencyForm().contacts,
                  primaryContactName: ag.contactPerson || '',
                  primaryContactMobile: ag.phone || '',
                  primaryContactEmail: ag.email || ''
                },
            services: Array.isArray(ag.services) ? [...ag.services] : [],
            documents: Array.isArray(ag.documents)
              ? ag.documents.map((d) => ({
                  ...d,
                  rawFileUrl: unresolveFileUrl(d.rawFileUrl || d.fileUrl || ''),
                  fileUrl: resolveFileUrl(d.rawFileUrl || d.fileUrl || '')
                }))
              : [],
            registrationRefNumber: ag.registrationRefNumber || '',
            submissionDate: ag.submissionDate || '',
            registrationStatus: isDraftRecord ? '' : ag.registrationStatus || '',
            termsAccepted: Boolean(ag.termsAccepted),
            declarationAccepted: Boolean(ag.declarationAccepted)
          };
          const pUser = ag.credentials?.username || '';
          setRawFormData(hydrated);
          setPortalUsername(pUser);
          setPortalPassword('');
          setPortalConfirm('');
          initialSnapshotRef.current = JSON.stringify({ hydrated, pUser, pPass: '' });
          hydratedKeyRef.current = key;
          setActiveStep(1);
        }
      }
    } else if (hydratedKeyRef.current !== 'create-init') {
      const empty = createEmptyAgencyForm();
      setRawFormData(empty);
      setNewService(createEmptyNewService());
      setNewDoc(createEmptyNewDoc());
      setPortalUsername('');
      setPortalPassword('');
      setPortalConfirm('');
      initialSnapshotRef.current = JSON.stringify({ hydrated: empty, pUser: '', pPass: '' });
      hydratedKeyRef.current = 'create-init';
      hasUserEditedRef.current = false;
      setActiveStep(1);
    }
  }, [isOpen, isEditMode, agencyId, agencies]);

  if (!isOpen) return null;

  const closeImmediately = () => {
    setShowDraftConfirm(false);
    setFormError('');
    setAgencyOnboardingModal({ isOpen: false, mode: 'create', agencyId: null });
  };

  const handleRequestClose = () => {
    if (isSaving || showDraftConfirm) return;
    if (isEditMode) {
      const currentSnap = JSON.stringify({
        hydrated: formData,
        pUser: portalUsername,
        pPass: portalPassword
      });
      if (currentSnap === initialSnapshotRef.current) {
        closeImmediately();
        return;
      }
      setShowDraftConfirm(true);
      return;
    }

    if (!hasAnyAgencyValues(formData, portalUsername, portalPassword)) {
      closeImmediately();
    } else {
      setShowDraftConfirm(true);
    }
  };

  // Add Service to repeatable list
  const handleAddService = (e) => {
    e.preventDefault();
    if (!newService.category) {
      setFormError('Please select a Service Category before adding.');
      return;
    }

    const srv = {
      id: `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category: newService.category,
      specialization: newService.specialization.trim() || `${newService.category} Operations`,
      description: newService.description.trim(),
      otherServiceName: newService.category === 'Other' ? newService.otherServiceName.trim() : '',
      coverageArea: newService.coverageArea.trim() || 'All Residential Zones',
      experienceYears: Number(newService.experienceYears) || 0,
      certifications: newService.certifications.trim(),
      availability: newService.availability.trim()
    };

    setFormData({
      ...formData,
      services: [...formData.services, srv]
    });

    setNewService(createEmptyNewService());
  };

  const handleRemoveService = (serviceId) => {
    setFormData({
      ...formData,
      services: formData.services.filter((s) => s.id !== serviceId)
    });
  };

  // Multi-file real upload via /api/Upload
  const handleUploadAgencyFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploadingDocs(true);
    setFormError('');
    try {
      const uploaded = [];
      for (const file of files) {
        const res = await adminApi.uploadFile(file);
        if (res?.url) {
          const rawUrl = unresolveFileUrl(res.url);
          uploaded.push({
            id: `doc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            documentType: newDoc.documentType || AGENCY_DOCUMENT_TYPES[0] || 'Other Certificate',
            fileName: res.fileName || file.name,
            rawFileUrl: rawUrl,
            fileUrl: resolveFileUrl(rawUrl),
            fileType: res.fileType || file.type || 'Document',
            fileSizeBytes: res.fileSizeBytes || file.size || 0,
            uploadDate: new Date().toISOString().split('T')[0],
            expiryDate: newDoc.expiryDate || '',
            verificationStatus: 'Submitted',
            remarks: newDoc.remarks.trim()
          });
        }
      }
      if (uploaded.length > 0) {
        setFormData({
          ...formData,
          documents: [...formData.documents, ...uploaded]
        });
      }
    } catch (err) {
      setFormError(err.message || 'Document upload failed.');
    } finally {
      setIsUploadingDocs(false);
    }
  };

  // Add manual Document reference to uploads list
  const handleAddDocument = (e) => {
    e.preventDefault();
    if (!newDoc.documentType) {
      setFormError('Please select a Document Type.');
      return;
    }
    const doc = {
      id: `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      documentType: newDoc.documentType,
      fileName:
        newDoc.fileName.trim() ||
        `${newDoc.documentType.toLowerCase().replace(/[^a-z0-9]/g, '_')}.pdf`,
      rawFileUrl: '',
      fileUrl: '',
      uploadDate: new Date().toISOString().split('T')[0],
      expiryDate: newDoc.expiryDate || '',
      verificationStatus: 'Submitted',
      remarks: newDoc.remarks.trim()
    };

    setFormData({
      ...formData,
      documents: [...formData.documents, doc]
    });

    setNewDoc(createEmptyNewDoc());
  };

  const handleRemoveDocument = (docId) => {
    setFormData({
      ...formData,
      documents: formData.documents.filter((d) => d.id !== docId)
    });
  };

  const buildSubmissionPayload = async (finalStatus) => {
    let creds = formData.credentials || {};
    if (portalPassword) {
      const hash = await hashPassword(portalPassword);
      creds = {
        username:
          portalUsername.trim() ||
          `partner_${(formData.company.name || 'agent').toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        passwordHash: hash,
        lastUpdated: new Date().toISOString().split('T')[0],
        authStatus: finalStatus === 'Draft' ? 'Draft' : 'Active'
      };
    } else if (portalUsername.trim()) {
      creds = {
        ...creds,
        username: portalUsername.trim()
      };
    }

    return {
      name: (formData.company.name || '').trim(),
      category: formData.services[0]?.category || '',
      categories: Array.from(new Set(formData.services.map((s) => s.category).filter(Boolean))),
      totalPersonnel: Number(formData.company.numberOfEmployees) || 0,
      ...formData,
      registrationRefNumber:
        formData.registrationRefNumber ||
        `REG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      submissionDate: formData.submissionDate || new Date().toISOString().split('T')[0],
      credentials: creds,
      registrationStatus: finalStatus,
      agreementStatus:
        finalStatus === 'Draft'
          ? 'Draft'
          : finalStatus === 'Approved for Property Assignment'
          ? 'Approved (Eligible for Property Assignment)'
          : `Registration ${finalStatus}`
    };
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    setFormError('');
    try {
      const payload = await buildSubmissionPayload('Draft');
      let ok = false;
      if (isEditMode && agencyId) {
        ok = await updateAgency(agencyId, payload);
      } else {
        const createdId = await addAgency(payload);
        ok = Boolean(createdId);
      }
      if (ok) {
        closeImmediately();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (statusToSet = null) => {
    const finalStatus =
      statusToSet === 'Draft'
        ? 'Draft'
        : formData.registrationStatus && formData.registrationStatus !== 'Draft'
        ? formData.registrationStatus
        : statusToSet || '';

    if (finalStatus === 'Draft') {
      await handleSaveDraft();
      return;
    }

    if (
      !formData.agent.firstName.trim() ||
      !formData.agent.lastName.trim() ||
      !formData.agent.designation.trim() ||
      !formData.agent.phone.trim() ||
      !formData.agent.email.trim() ||
      !formData.agent.agentType
    ) {
      setActiveStep(1);
      setFormError('Please complete all required Personal Information fields including Agent Type.');
      return;
    }

    if (portalPassword && portalPassword !== portalConfirm) {
      setActiveStep(1);
      setFormError('Portal password and confirm password do not match.');
      return;
    }

    if (
      !formData.company.name.trim() ||
      !formData.company.businessType ||
      !formData.company.companyEmail.trim() ||
      !formData.company.companyPhone.trim() ||
      !formData.company.addressLine1.trim() ||
      !formData.company.city.trim() ||
      !formData.company.state.trim() ||
      !formData.company.pinCode.trim() ||
      !formData.company.country.trim()
    ) {
      setActiveStep(2);
      setFormError('Please complete all required Company Details including Business Type and location.');
      return;
    }

    if (
      !formData.contacts.primaryContactName.trim() ||
      !formData.contacts.primaryContactDesignation.trim() ||
      !formData.contacts.primaryContactMobile.trim() ||
      !formData.contacts.primaryContactEmail.trim()
    ) {
      setActiveStep(3);
      setFormError('Please complete all required Primary Contact Details.');
      return;
    }

    if (formData.services.length === 0) {
      setActiveStep(4);
      setFormError('Please add at least one Service Category in Section 4.');
      return;
    }

    if (!finalStatus) {
      setActiveStep(6);
      setFormError('Please select a Registration Status before submitting.');
      return;
    }

    if (!formData.termsAccepted || !formData.declarationAccepted) {
      setActiveStep(6);
      setFormError('Please accept both declarations before submitting.');
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      const payload = await buildSubmissionPayload(finalStatus);
      let ok = false;
      if (isEditMode && agencyId) {
        ok = await updateAgency(agencyId, payload);
      } else {
        const createdId = await addAgency(payload);
        ok = Boolean(createdId);
      }
      if (ok) {
        closeImmediately();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const steps = [
    { num: 1, label: '1. Personal Info', icon: User },
    { num: 2, label: '2. Company Details', icon: Building2 },
    { num: 3, label: '3. Contact Details', icon: Phone },
    { num: 4, label: '4. Services Offered', icon: Wrench },
    { num: 5, label: '5. Document Uploads', icon: FileText },
    { num: 6, label: '6. Review & Submit', icon: CheckCircle2 }
  ];

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      title={isEditMode ? `Edit Agency — ${formData.company.name || 'Draft'}` : 'Agent & Service Partner Onboarding'}
      size="xl"
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Step Indicator Header */}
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
          {steps.map((st) => {
            const Icon = st.icon;
            const isActive = activeStep === st.num;
            return (
              <button
                key={st.num}
                type="button"
                className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setActiveStep(st.num)}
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
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '1.5rem 1.5rem 2.5rem 1.5rem' }}>
          {formError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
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

          {/* STEP 1: PERSONAL INFORMATION */}
          {activeStep === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 1. Personal Information
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">First Name <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter first name"
                    value={formData.agent.firstName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, firstName: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Last Name <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter last name"
                    value={formData.agent.lastName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, lastName: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Designation <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter designation"
                    value={formData.agent.designation}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, designation: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Mobile Number <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter mobile number"
                    value={formData.agent.phone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, phone: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Alternate Contact Number (Optional)</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter alternate mobile number"
                    value={formData.agent.alternatePhone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, alternatePhone: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Email Address <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Enter email address"
                    value={formData.agent.email}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, email: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Agent Type <span style={{ color: 'var(--error)' }}>*</span></label>
                  <select
                    className="form-select"
                    value={formData.agent.agentType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, agentType: e.target.value }
                      })
                    }
                  >
                    <option value="">Select Agent Type</option>
                    {availableAgentTypes.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Employee / Agent ID</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter employee or agent ID"
                    value={formData.agent.employeeId}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, employeeId: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Preferred Communication Language</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter preferred language"
                    value={formData.agent.preferredLanguage}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, preferredLanguage: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Emergency Contact Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter emergency contact name"
                    value={formData.agent.emergencyContactName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, emergencyContactName: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Emergency Contact Number</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter emergency mobile number"
                    value={formData.agent.emergencyContactNumber}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        agent: { ...formData.agent, emergencyContactNumber: e.target.value }
                      })
                    }
                  />
                </div>

                {/* Agency Portal Account & Credentials strictly matching Requirement 5 */}
                <div
                  style={{
                    gridColumn: '1 / -1',
                    marginTop: '0.5rem',
                    padding: '1.15rem 1.25rem',
                    backgroundColor: 'var(--bg-subtle)',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--primary-blue-border)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: 'var(--primary-blue-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--primary-blue)'
                        }}
                      >
                        <Key size={16} />
                      </div>
                      <div>
                        <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                          Agency Portal Login Credentials
                        </span>
                        <span className="badge badge-blue text-xs" style={{ marginLeft: '0.5rem' }}>
                          Admin Managed
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        const pwd = generateSecurePassword();
                        setPortalPassword(pwd);
                        setPortalConfirm(pwd);
                        setShowPortalPassword(true);
                      }}
                      style={{ fontSize: '0.75rem', color: 'var(--primary-blue)', padding: '0.2rem 0.5rem' }}
                    >
                      <RefreshCw size={12} />
                      Generate Strong Password
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.875rem' }}>
                    <div>
                      <label className="form-label">
                        Assigned Portal Username
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter portal username"
                        value={portalUsername}
                        onChange={(e) => {
                          hasUserEditedRef.current = true;
                          setPortalUsername(e.target.value);
                        }}
                      />
                    </div>

                    <div>
                      <label className="form-label">
                        Initial Account Password
                      </label>
                      <div style={{ position: 'relative' }}>
                        <input
                          type={showPortalPassword ? 'text' : 'password'}
                          className="form-input"
                          placeholder="Enter account password"
                          value={portalPassword}
                          onChange={(e) => {
                            hasUserEditedRef.current = true;
                            setPortalPassword(e.target.value);
                          }}
                          style={{ paddingRight: '2.5rem' }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPortalPassword(!showPortalPassword)}
                          style={{
                            position: 'absolute',
                            right: '8px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#64748B'
                          }}
                        >
                          {showPortalPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="form-label">
                        Confirm Password
                      </label>
                      <input
                        type={showPortalPassword ? 'text' : 'password'}
                        className="form-input"
                        placeholder="Re-enter password"
                        value={portalConfirm}
                        onChange={(e) => {
                          hasUserEditedRef.current = true;
                          setPortalConfirm(e.target.value);
                        }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-muted" style={{ marginTop: '0.5rem' }}>
                    🔒 Password is cryptographically hashed with salted SHA-256 before storage. Plaintext passwords are never saved.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: COMPANY DETAILS */}
          {activeStep === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 2. Company Details
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Company / Business Name <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter company name"
                    value={formData.company.name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, name: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Registered Company Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter registered legal name"
                    value={formData.company.registeredCompanyName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, registeredCompanyName: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Business Type <span style={{ color: 'var(--error)' }}>*</span></label>
                  <select
                    className="form-select"
                    value={formData.company.businessType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, businessType: e.target.value }
                      })
                    }
                  >
                    <option value="">Select Business Type</option>
                    {availableBusinessTypes.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Company Registration Number</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter registration number"
                    value={formData.company.registrationNumber}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, registrationNumber: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">GSTIN (Conditional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter GSTIN"
                    value={formData.company.gstin}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, gstin: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">PAN (Conditional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter PAN number"
                    value={formData.company.pan}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, pan: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Company Email Address <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Enter company email address"
                    value={formData.company.companyEmail}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, companyEmail: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Company Contact Number <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter company contact number"
                    value={formData.company.companyPhone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, companyPhone: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Year of Establishment</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="Enter year of establishment"
                    value={formData.company.yearOfEstablishment}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, yearOfEstablishment: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Number of Employees</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="Enter number of employees"
                    value={formData.company.numberOfEmployees}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, numberOfEmployees: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Company Website (Optional)</label>
                  <input
                    type="url"
                    className="form-input"
                    placeholder="Enter company website URL"
                    value={formData.company.website}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, website: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Company Address Line 1 <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter street address"
                    value={formData.company.addressLine1}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, addressLine1: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Company Address Line 2 (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter suite, unit or landmark"
                    value={formData.company.addressLine2}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, addressLine2: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">City <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter city"
                    value={formData.company.city}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, city: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">State <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter state"
                    value={formData.company.state}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, state: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">PIN Code <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter PIN code"
                    value={formData.company.pinCode}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, pinCode: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Country <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter country"
                    value={formData.company.country}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, country: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Authorized Signatory Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter authorized signatory name"
                    value={formData.company.authorizedSignatoryName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, authorizedSignatoryName: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Authorized Signatory Designation</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter signatory designation"
                    value={formData.company.authorizedSignatoryDesignation}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, authorizedSignatoryDesignation: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Company Description</label>
                  <textarea
                    className="form-input"
                    rows="2"
                    placeholder="Enter company overview and capabilities"
                    value={formData.company.description}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        company: { ...formData.company, description: e.target.value }
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: CONTACT DETAILS */}
          {activeStep === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 3. Contact Details
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Primary Contact Name <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter contact person name"
                    value={formData.contacts.primaryContactName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, primaryContactName: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Primary Contact Designation <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter contact designation"
                    value={formData.contacts.primaryContactDesignation}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, primaryContactDesignation: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Primary Contact Mobile <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter mobile number"
                    value={formData.contacts.primaryContactMobile}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, primaryContactMobile: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Primary Contact Email <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Enter email address"
                    value={formData.contacts.primaryContactEmail}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, primaryContactEmail: e.target.value }
                      })
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Alternate Contact Person</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter alternate contact person"
                    value={formData.contacts.alternateContactPerson}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, alternateContactPerson: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Alternate Contact Mobile</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="Enter alternate mobile number"
                    value={formData.contacts.alternateContactMobile}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, alternateContactMobile: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Accounts / Billing Contact Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter billing contact name"
                    value={formData.contacts.accountsBillingName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, accountsBillingName: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Accounts / Billing Email</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="Enter billing email address"
                    value={formData.contacts.accountsBillingEmail}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, accountsBillingEmail: e.target.value }
                      })
                    }
                  />
                </div>

                <div>
                  <label className="form-label">Preferred Contact Method</label>
                  <select
                    className="form-select"
                    value={formData.contacts.preferredContactMethod}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, preferredContactMethod: e.target.value }
                      })
                    }
                  >
                    <option value="">Select Contact Method</option>
                    {availableContactMethods.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Preferred Contact Time</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter preferred contact hours"
                    value={formData.contacts.preferredContactTime}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contacts: { ...formData.contacts, preferredContactTime: e.target.value }
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: SERVICES OFFERED (REPEATABLE LIST) */}
          {activeStep === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 4. Types of Services Offered
                </h3>
              </div>

              {/* Add Service Box */}
              <div
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--light-blue)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--primary-blue-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                    Add Service Category
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setAddServiceCategoryModal({
                        isOpen: true,
                        onCategoryAdded: (cat) => setNewService({ ...newService, category: cat.name })
                      })
                    }
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.65rem' }}
                    title="Define a new category not listed in the standard options"
                  >
                    <Plus size={14} />
                    Add Service Category
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label className="text-xs font-semibold text-muted">Service Category <span style={{ color: 'var(--error)' }}>*</span></label>
                    <select
                      className="form-select"
                      value={newService.category}
                      onChange={(e) => {
                        if (e.target.value === '__ADD_NEW__') {
                          setAddServiceCategoryModal({
                            isOpen: true,
                            onCategoryAdded: (cat) => setNewService({ ...newService, category: cat.name })
                          });
                          return;
                        }
                        setNewService({ ...newService, category: e.target.value });
                      }}
                    >
                      <option value="">Select Service Category</option>
                      {allCategoryNames.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="__ADD_NEW__">+ Add New Service Category...</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted">Specific Service / Specialization</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter specialization"
                      value={newService.specialization}
                      onChange={(e) => setNewService({ ...newService, specialization: e.target.value })}
                    />
                  </div>

                  {newService.category === 'Other' && (
                    <div>
                      <label className="text-xs font-semibold text-muted">Other Service Name <span style={{ color: 'var(--error)' }}>*</span></label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter custom service name"
                        value={newService.otherServiceName}
                        onChange={(e) => setNewService({ ...newService, otherServiceName: e.target.value })}
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-muted">Years of Experience</label>
                    <input
                      type="number"
                      className="form-input"
                      placeholder="Enter years of experience"
                      value={newService.experienceYears}
                      onChange={(e) => setNewService({ ...newService, experienceYears: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted">Relevant Certifications</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter relevant certifications"
                      value={newService.certifications}
                      onChange={(e) => setNewService({ ...newService, certifications: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted">Service Availability</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter service availability"
                      value={newService.availability}
                      onChange={(e) => setNewService({ ...newService, availability: e.target.value })}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleAddService}
                      style={{ width: '100%' }}
                    >
                      <Plus size={16} />
                      Add Service
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted">Service Description (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter service scope and operational details"
                    value={newService.description}
                    onChange={(e) => setNewService({ ...newService, description: e.target.value })}
                  />
                </div>
              </div>

              {/* Registered Services List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                <div className="text-xs font-semibold text-muted">
                  REGISTERED SERVICES ({formData.services.length})
                </div>

                {formData.services.length === 0 ? (
                  <div className="text-xs text-muted" style={{ padding: '1rem', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    No services added yet. Add at least one service category above.
                  </div>
                ) : (
                  formData.services.map((srv) => (
                    <div
                      key={srv.id}
                      style={{
                        padding: '0.75rem 1rem',
                        backgroundColor: 'var(--bg-card)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-color)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--dark-navy)', fontSize: '0.875rem' }}>
                          {srv.category} {srv.otherServiceName && `(${srv.otherServiceName})`}
                        </div>
                        <div className="text-xs text-muted">
                          {srv.specialization} • {srv.experienceYears} yrs experience • {srv.certifications} • {srv.availability}
                        </div>
                        {srv.description && (
                          <div className="text-xs" style={{ color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                            {srv.description}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm text-error"
                        onClick={() => handleRemoveService(srv.id)}
                        title="Remove Service"
                      >
                        <Trash2 size={16} color="var(--error)" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* STEP 5: DOCUMENT UPLOADS */}
          {activeStep === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 5. Document Uploads
                </h3>
              </div>

              {/* Add Document Box */}
              <div
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                    + Upload Company Document
                  </div>
                  <label
                    className="btn btn-primary btn-sm"
                    style={{ cursor: isUploadingDocs ? 'wait' : 'pointer', opacity: isUploadingDocs ? 0.7 : 1 }}
                  >
                    {isUploadingDocs ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {isUploadingDocs ? 'Uploading...' : 'Upload Document File(s)'}
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.csv,.txt"
                      disabled={isUploadingDocs}
                      onChange={handleUploadAgencyFiles}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label className="text-xs font-semibold text-muted">Document Type</label>
                    <select
                      className="form-select"
                      value={newDoc.documentType}
                      onChange={(e) => setNewDoc({ ...newDoc, documentType: e.target.value })}
                    >
                      <option value="">Select Document Type</option>
                      {AGENCY_DOCUMENT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted">File Name / Reference</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter document file reference"
                      value={newDoc.fileName}
                      onChange={(e) => setNewDoc({ ...newDoc, fileName: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted">Document Expiry Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={newDoc.expiryDate}
                      onChange={(e) => setNewDoc({ ...newDoc, expiryDate: e.target.value })}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleAddDocument}
                      style={{ width: '100%' }}
                    >
                      <Plus size={14} />
                      Add Reference
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted">Document Remarks</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter verification notes or policy number"
                    value={newDoc.remarks}
                    onChange={(e) => setNewDoc({ ...newDoc, remarks: e.target.value })}
                  />
                </div>
              </div>

              {/* Uploaded Documents List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div className="text-xs font-semibold text-muted">
                  ATTACHED DOCUMENTS ({formData.documents.length})
                </div>

                {formData.documents.map((d) => (
                  <div
                    key={d.id}
                    style={{
                      padding: '0.75rem 1rem',
                      backgroundColor: 'var(--bg-card)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--dark-navy)', fontSize: '0.8125rem' }}>
                        {d.documentType}
                      </div>
                      <div className="text-xs text-muted">
                        File: {d.fileName} • Uploaded: {d.uploadDate} {d.expiryDate ? `• Expires: ${d.expiryDate}` : ''} • Status: {d.verificationStatus || 'Submitted'}
                      </div>
                      {d.remarks && <div className="text-xs text-secondary">{d.remarks}</div>}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-error"
                      onClick={() => handleRemoveDocument(d.id)}
                    >
                      <Trash2 size={16} color="var(--error)" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 6: REGISTRATION REVIEW & SUBMISSION */}
          {activeStep === 6 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  Stage 1 — 6. Registration Review & Declaration
                </h3>
              </div>

              {/* Summary Card */}
              <div
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.875rem'
                }}
              >
                <div>
                  <span className="text-xs text-muted">Registration Reference:</span>
                  <div style={{ fontWeight: 700, color: 'var(--primary-blue)', fontSize: '0.9375rem' }}>
                    {formData.registrationRefNumber}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-muted">Company Name:</span>
                  <div style={{ fontWeight: 700, color: 'var(--dark-navy)' }}>
                    {formData.company.name || 'Not specified'}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-muted">Contact Agent:</span>
                  <div style={{ fontWeight: 600 }}>
                    {formData.agent.firstName} {formData.agent.lastName} ({formData.agent.phone})
                  </div>
                </div>

                <div>
                  <span className="text-xs text-muted">Offered Services:</span>
                  <div style={{ fontWeight: 600, color: 'var(--dark-navy)' }}>
                    {formData.services.length} categories registered
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted">Registration Status:</label>
                  <select
                    className="form-select"
                    value={formData.registrationStatus === 'Draft' ? '' : formData.registrationStatus}
                    onChange={(e) => setFormData({ ...formData, registrationStatus: e.target.value })}
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                  >
                    <option value="">Select Registration Status</option>
                    {REGISTRATION_STATUSES.filter((st) => st !== 'Draft').map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Declarations Checkboxes strictly matching PRD Section 5.E & docx Section 6 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '1rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.625rem', cursor: 'pointer', fontSize: '0.8125rem' }}>
                  <input
                    type="checkbox"
                    checked={formData.termsAccepted}
                    onChange={(e) => setFormData({ ...formData, termsAccepted: e.target.checked })}
                    style={{ marginTop: '0.2rem' }}
                    required
                  />
                  <span>
                    <strong>Terms and Privacy Acknowledgement:</strong> I confirm that the service company adheres to Bee Property code of conduct, worker welfare compliance, and data privacy policies.
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.625rem', cursor: 'pointer', fontSize: '0.8125rem' }}>
                  <input
                    type="checkbox"
                    checked={formData.declarationAccepted}
                    onChange={(e) => setFormData({ ...formData, declarationAccepted: e.target.checked })}
                    style={{ marginTop: '0.2rem' }}
                    required
                  />
                  <span>
                    <strong>Declaration of Information Accuracy:</strong> I solemnly declare that all personal particulars, corporate registration certificates, licenses, and statutory filings provided are true and accurate.
                  </span>
                </label>
              </div>

              {/* Workflow Notice */}
              <div
                style={{
                  padding: '0.875rem 1rem',
                  backgroundColor: 'var(--warning-bg)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--warning-border)',
                  fontSize: '0.75rem',
                  color: 'var(--warning)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>
                  <strong>CRITICAL RULE:</strong> Company registration approval and property assignment approval are separate. Submitting this registration does NOT automatically grant access to any residential property.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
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
            {activeStep > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActiveStep(activeStep - 1)}
                disabled={isSaving}
              >
                Previous Step
              </button>
            )}

            {activeStep < 6 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveStep(activeStep + 1)}
                disabled={isSaving}
              >
                Next Step &rarr;
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleSubmit()}
                disabled={isSaving || isUploadingDocs}
              >
                <CheckCircle2 size={16} />
                {isSaving ? 'Saving...' : 'Submit for Admin Review'}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>

    <DraftConfirmDialog
      isOpen={showDraftConfirm}
      entityLabel="agency"
      isSaving={isSaving}
      onSaveDraft={handleSaveDraft}
      onDiscard={closeImmediately}
      onContinue={() => setShowDraftConfirm(false)}
    />
    </>
  );
}
