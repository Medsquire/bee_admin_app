import React, { useState, useEffect, useRef } from 'react';
import Modal from '../common/Modal';
import DraftConfirmDialog from '../common/DraftConfirmDialog';
import { useApp } from '../../context/AppContext';
import adminApi, { resolveFileUrl, unresolveFileUrl } from '../../services/adminApi';
import {
  SERVICE_CATEGORIES,
  BUSINESS_TYPES,
  AGENT_TYPES,
  REGISTRATION_STATUSES,
  AGENCY_DOCUMENT_TYPES
} from '../../data/constants';
import {
  User,
  Building2,
  Layers,
  Wrench,
  FileText,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  Upload,
  AlertCircle,
  Key,
  Loader2,
  Info
} from 'lucide-react';

function splitFullName(fullName) {
  const cleaned = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return { firstName: '', lastName: '' };
  const parts = cleaned.split(' ');
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ')
  };
}

const AVAILABILITY_HOURS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const AVAILABILITY_MINUTES = ['00', '15', '30', '45'];
const AVAILABILITY_PERIODS = ['AM', 'PM'];

function toMinutes24(hour, minute, period) {
  if (!hour) return null;
  let h = Number(hour) % 12;
  if (String(period || 'AM').toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(minute || 0);
}

function formatAvailabilityString(srv) {
  const hasTimes = Boolean(srv.startHour && srv.endHour);
  const timePart = hasTimes
    ? `${String(srv.startHour).padStart(2, '0')}:${srv.startMinute || '00'} ${srv.startPeriod || 'AM'} - ${String(srv.endHour).padStart(2, '0')}:${srv.endMinute || '00'} ${srv.endPeriod || 'PM'}`
    : '';
  let weekendPart = '';
  if (srv.weekendAvailability === 'Available') {
    const days = [];
    if (srv.weekendSaturday) days.push('Sat');
    if (srv.weekendSunday) days.push('Sun');
    weekendPart = days.length > 0 ? `Weekend: ${days.join(', ')}` : 'Weekend: Available';
  } else if (srv.weekendAvailability === 'Not Available') {
    weekendPart = 'Weekend: Not Available';
  }
  if (timePart && weekendPart) return `${timePart} | ${weekendPart}`;
  if (timePart) return timePart;
  if (weekendPart) return weekendPart;
  return srv.legacyAvailability || srv.availability || '';
}

function parseAvailabilityString(str = '') {
  const base = {
    startHour: '',
    startMinute: '00',
    startPeriod: 'AM',
    endHour: '',
    endMinute: '00',
    endPeriod: 'PM',
    weekendAvailability: '',
    weekendSaturday: false,
    weekendSunday: false,
    legacyAvailability: ''
  };
  const text = String(str || '').trim();
  if (!text) return base;

  const timeMatch = text.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[-–to]+\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (timeMatch) {
    const sh = Number(timeMatch[1]);
    const eh = Number(timeMatch[4]);
    base.startHour = sh >= 1 && sh <= 12 ? String(sh).padStart(2, '0') : '';
    base.startMinute = AVAILABILITY_MINUTES.includes(timeMatch[2]) ? timeMatch[2] : '00';
    base.startPeriod = timeMatch[3].toUpperCase();
    base.endHour = eh >= 1 && eh <= 12 ? String(eh).padStart(2, '0') : '';
    base.endMinute = AVAILABILITY_MINUTES.includes(timeMatch[5]) ? timeMatch[5] : '00';
    base.endPeriod = timeMatch[6].toUpperCase();
  }

  if (/weekend:\s*not available/i.test(text)) {
    base.weekendAvailability = 'Not Available';
  } else if (/weekend:/i.test(text)) {
    base.weekendAvailability = 'Available';
    base.weekendSaturday = /\b(sat|saturday)\b/i.test(text);
    base.weekendSunday = /\b(sun|sunday)\b/i.test(text);
  }

  if (!timeMatch && !base.weekendAvailability) {
    base.legacyAvailability = text;
  }
  return base;
}

function createEmptyAgencyForm() {
  return {
    agent: {
      fullName: '',
      firstName: '',
      lastName: '',
      profilePhoto: null,
      designation: '',
      phone: '',
      alternatePhone: '',
      email: '',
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
    propertyAssignments: [],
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
    availability: '',
    startHour: '',
    startMinute: '00',
    startPeriod: 'AM',
    endHour: '',
    endMinute: '00',
    endPeriod: 'PM',
    weekendAvailability: '',
    weekendSaturday: false,
    weekendSunday: false,
    legacyAvailability: ''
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

function hasAnyAgencyValues(data) {
  const flatStrings = [
    ...Object.values(data.agent || {}).filter((v) => typeof v === 'string'),
    ...Object.values(data.company || {}).filter((v) => typeof v === 'string' || typeof v === 'number'),
    ...Object.values(data.contacts || {}).filter((v) => typeof v === 'string'),
    data.registrationRefNumber,
    data.registrationStatus
  ];
  if (flatStrings.some((v) => String(v || '').trim() !== '')) return true;
  if (data.termsAccepted || data.declarationAccepted) return true;
  if ((data.services || []).length > 0) return true;
  if ((data.documents || []).length > 0) return true;
  if ((data.propertyAssignments || []).length > 0) return true;
  return false;
}

export default function AgencyOnboardingModal() {
  const {
    agencyOnboardingModal,
    setAgencyOnboardingModal,
    agencies,
    apartments,
    addAgency,
    updateAgency,
    allCategoryNames,
    setAddServiceCategoryModal,
    agencyBusinessTypes,
    agencyAgentTypes
  } = useApp();

  const availableBusinessTypes = agencyBusinessTypes || BUSINESS_TYPES;
  const availableAgentTypes = agencyAgentTypes || AGENT_TYPES;

  const { isOpen, mode, agencyId } = agencyOnboardingModal;
  const isEditMode = mode === 'edit';

  const [activeStep, setActiveStep] = useState(1); // 1: Personal, 2: Company, 3: Services, 4: Documents, 5: Property Assignment, 6: Review
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingDocs, setIsUploadingDocs] = useState(false);
  const [showDraftConfirm, setShowDraftConfirm] = useState(false);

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
  const [editingServiceId, setEditingServiceId] = useState(null);

  // State for Document builder
  const [newDoc, setNewDoc] = useState(createEmptyNewDoc);

  useEffect(() => {
    if (!isOpen) {
      hydratedKeyRef.current = '';
      hasUserEditedRef.current = false;
      setShowDraftConfirm(false);
      setEditingServiceId(null);
      setNewService(createEmptyNewService());
      setFormError('');
      return;
    }

    if (isEditMode && agencyId) {
      const ag = agencies.find((a) => a.id === agencyId);
      if (ag) {
        const key = `${ag.id}|${ag.name || ''}|${ag.services?.length || 0}|${ag.documents?.length || 0}|${ag.propertyAssignments?.length || 0}|${ag.company?.name || ''}|${ag.agent?.fullName || ag.agent?.firstName || ''}`;
        if (!hasUserEditedRef.current && hydratedKeyRef.current !== key) {
          const isDraftRecord = ag.registrationStatus === 'Draft';
          const resolvedFullName = (
            ag.agent?.fullName ||
            `${ag.agent?.firstName || ''} ${ag.agent?.lastName || ''}`.trim() ||
            ag.contactPerson ||
            ''
          ).trim();
          const splitLoadedName = splitFullName(resolvedFullName);
          const hydrated = {
            agent: ag.agent
              ? {
                  ...createEmptyAgencyForm().agent,
                  ...ag.agent,
                  fullName: resolvedFullName,
                  firstName: ag.agent.firstName || splitLoadedName.firstName,
                  lastName: ag.agent.lastName || splitLoadedName.lastName
                }
              : {
                  ...createEmptyAgencyForm().agent,
                  fullName: resolvedFullName,
                  firstName: splitLoadedName.firstName,
                  lastName: splitLoadedName.lastName,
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
            propertyAssignments: Array.isArray(ag.propertyAssignments)
              ? ag.propertyAssignments.map((pa) => ({
                  ...pa,
                  propertyId: String(pa.propertyId || '')
                }))
              : [],
            registrationRefNumber: ag.registrationRefNumber || '',
            submissionDate: ag.submissionDate || '',
            registrationStatus: isDraftRecord ? '' : ag.registrationStatus || '',
            termsAccepted: Boolean(ag.termsAccepted),
            declarationAccepted: Boolean(ag.declarationAccepted)
          };
          setRawFormData(hydrated);
          initialSnapshotRef.current = JSON.stringify({ hydrated });
          hydratedKeyRef.current = key;
          setActiveStep(1);
        }
      }
    } else if (hydratedKeyRef.current !== 'create-init') {
      const empty = createEmptyAgencyForm();
      setRawFormData(empty);
      setNewService(createEmptyNewService());
      setNewDoc(createEmptyNewDoc());
      initialSnapshotRef.current = JSON.stringify({ hydrated: empty });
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
        hydrated: formData
      });
      if (currentSnap === initialSnapshotRef.current) {
        closeImmediately();
        return;
      }
      setShowDraftConfirm(true);
      return;
    }

    if (!hasAnyAgencyValues(formData)) {
      closeImmediately();
    } else {
      setShowDraftConfirm(true);
    }
  };

  // Add or update Service in repeatable list
  const handleAddService = (e) => {
    e.preventDefault();
    if (!newService.category) {
      setFormError('Please select a Service Category before adding.');
      return;
    }

    const hasStart = Boolean(newService.startHour);
    const hasEnd = Boolean(newService.endHour);
    if ((hasStart && !hasEnd) || (!hasStart && hasEnd)) {
      setFormError('Please select both Start Time and End Time for Service Availability.');
      return;
    }
    if (hasStart && hasEnd) {
      const startMins = toMinutes24(newService.startHour, newService.startMinute, newService.startPeriod);
      const endMins = toMinutes24(newService.endHour, newService.endMinute, newService.endPeriod);
      if (endMins <= startMins) {
        setFormError('Service End Time must be later than Start Time.');
        return;
      }
    }
    if (
      newService.weekendAvailability === 'Available' &&
      !newService.weekendSaturday &&
      !newService.weekendSunday
    ) {
      setFormError('Please select Saturday and/or Sunday for Weekend Availability.');
      return;
    }

    const formattedAvailability = formatAvailabilityString(newService);

    const srv = {
      id: editingServiceId || `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category: newService.category,
      specialization: newService.specialization.trim() || `${newService.category} Operations`,
      description: newService.description.trim(),
      otherServiceName: newService.category === 'Other' ? newService.otherServiceName.trim() : '',
      coverageArea: newService.coverageArea.trim() || 'All Residential Zones',
      experienceYears: Number(newService.experienceYears) || 0,
      certifications: newService.certifications.trim(),
      availability: formattedAvailability
    };

    if (editingServiceId) {
      setFormData({
        ...formData,
        services: formData.services.map((s) => (s.id === editingServiceId ? srv : s))
      });
      setEditingServiceId(null);
    } else {
      setFormData({
        ...formData,
        services: [...formData.services, srv]
      });
    }

    setNewService(createEmptyNewService());
  };

  const handleEditService = (srv) => {
    const parsedAvail = parseAvailabilityString(srv.availability);
    setFormError('');
    setEditingServiceId(srv.id);
    setNewService({
      category: srv.category || '',
      specialization: srv.specialization || '',
      description: srv.description || '',
      otherServiceName: srv.otherServiceName || '',
      coverageArea: srv.coverageArea || '',
      experienceYears: srv.experienceYears !== undefined ? String(srv.experienceYears) : '',
      certifications: srv.certifications || '',
      availability: srv.availability || '',
      ...parsedAvail
    });
  };

  const handleRemoveService = (serviceId) => {
    if (editingServiceId === serviceId) {
      setEditingServiceId(null);
      setNewService(createEmptyNewService());
    }
    setFormData({
      ...formData,
      services: formData.services.filter((s) => s.id !== serviceId)
    });
  };

  const isPropertyEligibleForAssignment = (apt) => {
    if (!apt || !apt.id || !String(apt.name || '').trim()) return false;
    const statusLower = String(apt.status || '').trim().toLowerCase();
    return !['draft', 'inactive', 'archived', 'suspended', 'deleted'].includes(statusLower);
  };

  const handleTogglePropertyAssignment = (apt) => {
    const aptIdStr = String(apt.id);
    const exists = (formData.propertyAssignments || []).some(
      (pa) => String(pa.propertyId) === aptIdStr || (apt.code && pa.propertyCode === apt.code)
    );
    if (exists) {
      setFormData({
        ...formData,
        propertyAssignments: (formData.propertyAssignments || []).filter(
          (pa) => !(String(pa.propertyId) === aptIdStr || (apt.code && pa.propertyCode === apt.code))
        )
      });
      return;
    }

    const categories = Array.from(new Set((formData.services || []).map((s) => s.category).filter(Boolean)));
    const newAssignment = {
      id: `pa-temp-${aptIdStr}`,
      organization: 'Bee Property Management',
      propertyId: aptIdStr,
      propertyName: apt.name || '',
      propertyCode: apt.code || '',
      propertyType: apt.propertyType || 'Residential Apartment',
      propertyAddress: apt.address || '',
      city: apt.city || '',
      state: apt.state || '',
      assignmentType: 'Property Assignment',
      assignedBlocks: (apt.blocks || []).map((b) => String(b.name || b.id)),
      assignedFloorsZones: 'All Floors & Common Areas',
      assignedFacilitiesAreas: [],
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      requestedServices: categories,
      approvedServices: [],
      approvedBlocks: [],
      propertyContactPerson: apt.propertyManager || '',
      propertyContactNumber: apt.propertyManagerContact || '',
      propertyManagerSponsor: apt.propertyManager || 'Property Manager',
      supportingDocs: [],
      reason: 'Assigned during agency onboarding.',
      status:
        formData.registrationStatus === 'Approved for Property Assignment'
          ? 'Approved'
          : 'Submitted for Approval'
    };

    setFormData({
      ...formData,
      propertyAssignments: [...(formData.propertyAssignments || []), newAssignment]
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
    const resolvedFullName = (
      formData.agent.fullName ||
      `${formData.agent.firstName || ''} ${formData.agent.lastName || ''}`.trim()
    ).trim();
    const { firstName, lastName } = splitFullName(resolvedFullName);
    const categories = Array.from(new Set(formData.services.map((s) => s.category).filter(Boolean)));
    const mappedAssignments = (formData.propertyAssignments || []).map((pa) => ({
      ...pa,
      requestedServices:
        Array.isArray(pa.requestedServices) && pa.requestedServices.length > 0
          ? pa.requestedServices
          : categories,
      status:
        pa.id && !String(pa.id).startsWith('pa-temp-')
          ? pa.status
          : finalStatus === 'Draft'
          ? 'Draft'
          : finalStatus === 'Approved for Property Assignment'
          ? 'Approved'
          : 'Submitted for Approval'
    }));

    return {
      name: (formData.company.name || '').trim(),
      category: formData.services[0]?.category || '',
      categories,
      totalPersonnel: Number(formData.company.numberOfEmployees) || 0,
      ...formData,
      agent: {
        ...formData.agent,
        fullName: resolvedFullName,
        firstName,
        lastName
      },
      company: {
        ...formData.company,
        registeredCompanyName: formData.company.registeredCompanyName || formData.company.name.trim()
      },
      contacts: {
        ...formData.contacts,
        primaryContactName: resolvedFullName || formData.contacts.primaryContactName || '',
        primaryContactDesignation:
          formData.agent.designation.trim() || formData.contacts.primaryContactDesignation || '',
        primaryContactMobile:
          formData.agent.phone.trim() ||
          formData.company.companyPhone.trim() ||
          formData.contacts.primaryContactMobile ||
          '',
        primaryContactEmail:
          formData.agent.email.trim() ||
          formData.company.companyEmail.trim() ||
          formData.contacts.primaryContactEmail ||
          ''
      },
      propertyAssignments: mappedAssignments,
      registrationRefNumber:
        formData.registrationRefNumber ||
        `REG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      submissionDate: formData.submissionDate || new Date().toISOString().split('T')[0],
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
      !(formData.agent.fullName || '').trim() ||
      !formData.agent.designation.trim() ||
      !formData.agent.phone.trim() ||
      !formData.agent.email.trim() ||
      !formData.agent.agentType
    ) {
      setActiveStep(1);
      setFormError('Please complete all required Personal Information fields including Full Name and Agent Type.');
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

    if (formData.services.length === 0) {
      setActiveStep(3);
      setFormError('Please add at least one Service Category in Section 3.');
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
    { num: 3, label: '3. Services Offered', icon: Wrench },
    { num: 4, label: '4. Document Uploads', icon: FileText },
    { num: 5, label: '5. Property Assignment', icon: Layers },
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
                  1. Personal Information
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <label className="form-label">Full Name <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter full name"
                    value={formData.agent.fullName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const parts = splitFullName(val);
                      setFormData({
                        ...formData,
                        agent: {
                          ...formData.agent,
                          fullName: val,
                          firstName: parts.firstName,
                          lastName: parts.lastName
                        }
                      });
                    }}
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
                  <label className="form-label">Alternate Contact Number</label>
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

                {/* Agency Portal Login Credentials — Default Password Info */}
                <div
                  style={{
                    gridColumn: '1 / -1',
                    marginTop: '0.5rem',
                    padding: '1rem 1.25rem',
                    backgroundColor: 'var(--bg-subtle)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--primary-blue-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--light-blue)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--primary-blue)',
                      flexShrink: 0
                    }}
                  >
                    <Key size={16} />
                  </div>
                  <div style={{ flex: 1, minWidth: '220px' }}>
                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
                      Default Login Password: <span style={{ color: 'var(--primary-blue)', fontFamily: 'monospace' }}>welcome@123</span>
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Info size={12} />
                      <span>
                        Newly created agency accounts use this default password (securely hashed in the database) and can update it after logging in. Existing accounts keep their current password.
                      </span>
                    </div>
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
                  2. Company Details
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
                  <label className="form-label">GSTIN</label>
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
                  <label className="form-label">PAN</label>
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
                  <label className="form-label">Company Website</label>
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
                  <label className="form-label">Company Address Line 2</label>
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

          {/* STEP 3: SERVICES OFFERED (REPEATABLE LIST) */}
          {activeStep === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  3. Types of Services Offered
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
                <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--dark-navy)' }}>
                  Add Service Category
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="text-xs font-semibold text-muted">Service Category <span style={{ color: 'var(--error)' }}>*</span></label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <select
                        className="form-select"
                        style={{ flex: '1 1 260px', minWidth: '220px' }}
                        value={newService.category}
                        onChange={(e) => {
                          if (e.target.value === '__ADD_NEW__') {
                            setAddServiceCategoryModal({
                              isOpen: true,
                              onCategoryAdded: (cat) => setNewService((prev) => ({ ...prev, category: cat.name }))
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
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setAddServiceCategoryModal({
                            isOpen: true,
                            onCategoryAdded: (cat) => setNewService((prev) => ({ ...prev, category: cat.name }))
                          })
                        }
                        style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                        title="Add a new service category"
                      >
                        <Plus size={14} />
                        Add Service Category
                      </button>
                    </div>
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

                  <div style={{ gridColumn: '1 / -1', padding: '0.85rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <label className="text-xs font-semibold text-muted" style={{ display: 'block', marginBottom: '0.5rem' }}>
                      Service Availability (Operating Hours &amp; Weekend Schedule)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                      <div>
                        <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '0.25rem' }}>Start Time</span>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <select
                            aria-label="Service Start Hour"
                            className="form-select"
                            value={newService.startHour}
                            onChange={(e) => setNewService({ ...newService, startHour: e.target.value })}
                          >
                            <option value="">Hr</option>
                            {AVAILABILITY_HOURS.map((h) => (
                              <option key={h} value={h}>{h}</option>
                            ))}
                          </select>
                          <select
                            aria-label="Service Start Minute"
                            className="form-select"
                            value={newService.startMinute}
                            onChange={(e) => setNewService({ ...newService, startMinute: e.target.value })}
                          >
                            {AVAILABILITY_MINUTES.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                          <select
                            aria-label="Service Start AM/PM"
                            className="form-select"
                            value={newService.startPeriod}
                            onChange={(e) => setNewService({ ...newService, startPeriod: e.target.value })}
                          >
                            {AVAILABILITY_PERIODS.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '0.25rem' }}>End Time</span>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <select
                            aria-label="Service End Hour"
                            className="form-select"
                            value={newService.endHour}
                            onChange={(e) => setNewService({ ...newService, endHour: e.target.value })}
                          >
                            <option value="">Hr</option>
                            {AVAILABILITY_HOURS.map((h) => (
                              <option key={h} value={h}>{h}</option>
                            ))}
                          </select>
                          <select
                            aria-label="Service End Minute"
                            className="form-select"
                            value={newService.endMinute}
                            onChange={(e) => setNewService({ ...newService, endMinute: e.target.value })}
                          >
                            {AVAILABILITY_MINUTES.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                          <select
                            aria-label="Service End AM/PM"
                            className="form-select"
                            value={newService.endPeriod}
                            onChange={(e) => setNewService({ ...newService, endPeriod: e.target.value })}
                          >
                            {AVAILABILITY_PERIODS.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '0.25rem' }}>Weekend Availability</span>
                        <select
                          aria-label="Weekend Availability"
                          className="form-select"
                          value={newService.weekendAvailability}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewService({
                              ...newService,
                              weekendAvailability: val,
                              weekendSaturday: val === 'Available' ? newService.weekendSaturday : false,
                              weekendSunday: val === 'Available' ? newService.weekendSunday : false
                            });
                          }}
                        >
                          <option value="">Select Weekend Availability</option>
                          <option value="Available">Available</option>
                          <option value="Not Available">Not Available</option>
                        </select>

                        {newService.weekendAvailability === 'Available' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.5rem' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8125rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(newService.weekendSaturday)}
                                onChange={(e) =>
                                  setNewService({ ...newService, weekendSaturday: e.target.checked })
                                }
                              />
                              Saturday
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8125rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(newService.weekendSunday)}
                                onChange={(e) =>
                                  setNewService({ ...newService, weekendSunday: e.target.checked })
                                }
                              />
                              Sunday
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem' }}>
                    {editingServiceId && (
                      <button
                        type="button"
                        className="btn btn-cancel"
                        onClick={() => {
                          setEditingServiceId(null);
                          setNewService(createEmptyNewService());
                        }}
                      >
                        Cancel Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleAddService}
                      style={{ flex: 1 }}
                    >
                      <Plus size={16} />
                      {editingServiceId ? 'Update Service' : 'Add Service'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted">Service Description</label>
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

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleEditService(srv)}
                          title="Edit Service"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-error"
                          onClick={() => handleRemoveService(srv.id)}
                          title="Remove Service"
                        >
                          <Trash2 size={16} color="var(--error)" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* STEP 4: DOCUMENT UPLOADS */}
          {activeStep === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  4. Document Uploads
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

          {/* STEP 5: PROPERTY ASSIGNMENT (CHECKBOX SELECTION) */}
          {activeStep === 5 && (() => {
            const assignedIds = new Set(
              (formData.propertyAssignments || []).map((pa) => String(pa.propertyId))
            );
            const assignedCodes = new Set(
              (formData.propertyAssignments || []).map((pa) => pa.propertyCode).filter(Boolean)
            );
            const selectableProperties = (apartments || []).filter(
              (apt) =>
                isPropertyEligibleForAssignment(apt) ||
                assignedIds.has(String(apt.id)) ||
                (apt.code && assignedCodes.has(apt.code))
            );
            const selectedCount = (formData.propertyAssignments || []).length;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                      5. Property Assignment
                    </h3>
                    <p className="text-xs text-muted" style={{ marginTop: '0.25rem' }}>
                      Select one or more active properties this agency is assigned to serve.
                    </p>
                  </div>
                  <span className="badge badge-blue">
                    {selectedCount} {selectedCount === 1 ? 'Property' : 'Properties'} Selected
                  </span>
                </div>

                {selectableProperties.length === 0 ? (
                  <div
                    className="text-xs text-muted"
                    style={{
                      padding: '1.5rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px dashed var(--border-color)',
                      textAlign: 'center'
                    }}
                  >
                    No active properties available for assignment.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                    {selectableProperties.map((apt) => {
                      const isChecked =
                        assignedIds.has(String(apt.id)) ||
                        (apt.code && assignedCodes.has(apt.code));
                      return (
                        <label
                          key={apt.id}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.65rem',
                            padding: '0.85rem 1rem',
                            borderRadius: 'var(--radius-md)',
                            border: isChecked
                              ? '1.5px solid var(--primary-blue)'
                              : '1px solid var(--border-color)',
                            backgroundColor: isChecked
                              ? 'var(--primary-blue-subtle)'
                              : 'var(--bg-card)',
                            cursor: 'pointer',
                            transition: 'border-color 0.15s ease, background-color 0.15s ease'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleTogglePropertyAssignment(apt)}
                            style={{ marginTop: '0.2rem', flexShrink: 0 }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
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

                {selectedCount > 0 && (
                  <div
                    style={{
                      padding: '0.75rem 1rem',
                      backgroundColor: 'var(--bg-subtle)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <div className="text-xs font-semibold text-muted" style={{ marginBottom: '0.4rem' }}>
                      SELECTED PROPERTIES ({selectedCount})
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {(formData.propertyAssignments || []).map((pa) => (
                        <span key={`${pa.propertyId}-${pa.propertyName}`} className="badge badge-blue">
                          {pa.propertyName || pa.propertyId}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* STEP 6: REGISTRATION REVIEW & SUBMISSION */}
          {activeStep === 6 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}>
                  6. Registration Review &amp; Declaration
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
                    {formData.agent.fullName || `${formData.agent.firstName} ${formData.agent.lastName}`.trim() || 'Not specified'} ({formData.agent.phone || '—'})
                  </div>
                </div>

                <div>
                  <span className="text-xs text-muted">Offered Services:</span>
                  <div style={{ fontWeight: 600, color: 'var(--dark-navy)' }}>
                    {formData.services.length} categories registered
                  </div>
                </div>

                <div>
                  <span className="text-xs text-muted">Assigned Properties:</span>
                  <div style={{ fontWeight: 600, color: 'var(--dark-navy)' }}>
                    {(formData.propertyAssignments || []).length} selected
                  </div>
                  {(formData.propertyAssignments || []).length > 0 && (
                    <div className="text-xs text-muted" style={{ marginTop: '0.15rem' }}>
                      {(formData.propertyAssignments || [])
                        .map((pa) => pa.propertyName)
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs text-muted">Registration Status <span style={{ color: 'var(--error)' }}>*</span>:</label>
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
                  backgroundColor: 'var(--light-blue)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--primary-blue-border)',
                  fontSize: '0.75rem',
                  color: 'var(--dark-navy)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, color: 'var(--primary-blue)' }} />
                <span>
                  Review the agency profile, offered service timings, uploaded documents, and selected properties before submitting.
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
