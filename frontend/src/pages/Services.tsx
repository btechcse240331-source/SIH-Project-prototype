import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Building, 
  Car, 
  CreditCard, 
  FileText, 
  Fingerprint, 
  GraduationCap, 
  Search, 
  Sparkles, 
  ArrowRight,
  ArrowLeft,
  Network,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';

interface CorrectionType {
  label: string;
  type: string;
}

interface ServiceItem {
  id: string;
  name: string;
  departmentCode: string;
  departmentName: string;
  departmentId: number;
  description: string;
  requiredDocuments: string[];
  downstreamDeps: string[];
  icon: any;
  popularity: string;
  serviceType: 'Demographic Correction' | 'Registry Sync' | 'Welfare Issuance';
  editableFields: string[];
  corrections: CorrectionType[];
}

export default function Services() {
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [submittedAppId, setSubmittedAppId] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');

  // Active micro-portal state: ID of active service item
  const [activeServiceId, setActiveServiceId] = useState<string | null>(null);
  const [activeServiceType, setActiveServiceType] = useState<string>('');

  // Form Input States
  const [newName, setNewName] = useState('Vishnu Vardhan');
  const [reason, setReason] = useState('Spelling correction in official records');
  const [newDOB, setNewDOB] = useState('1994-05-21');
  const [newAddress, setNewAddress] = useState('204, Regent Tower, Pune 411001');
  const [newIncome, setNewIncome] = useState('350000');
  const [consentPAN, setConsentPAN] = useState(true);
  const [consentTransport, setConsentTransport] = useState(true);

  // Submission statuses
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const servicesList: ServiceItem[] = [
    {
      id: 'birth-cert-correction',
      name: 'Birth Certificate Name Correction',
      departmentCode: 'MUNICIPAL',
      departmentName: 'Municipal Department',
      departmentId: 5,
      description: 'Submit name correction details to update birth records. Once approved, the platform scans and syncs updates to connected registries.',
      requiredDocuments: ['Existing Birth Certificate', 'Identity Proof (Aadhaar/PAN)', 'Supporting Affidavit'],
      downstreamDeps: ['PAN/Tax Registry', 'Transport Registry (Driving Licence)'],
      icon: Building,
      popularity: 'High',
      serviceType: 'Demographic Correction',
      editableFields: ['Full Name', 'Date of Birth', 'Parent Names'],
      corrections: [
        { label: 'Name spelling correction', type: 'name' },
        { label: 'Date of Birth Correction', type: 'dob' }
      ]
    },
    {
      id: 'driving-licence-update',
      name: 'Driving Licence Address Update',
      departmentCode: 'TRANSPORT',
      departmentName: 'Transport Department (RTO)',
      departmentId: 3,
      description: 'Update the permanent or current address on your driving licence using synchronized verified location parameters.',
      requiredDocuments: ['Current Driving Licence', 'Verified Address Proof (Aadhaar)'],
      downstreamDeps: ['Municipal Property Registry'],
      icon: Car,
      popularity: 'High',
      serviceType: 'Registry Sync',
      editableFields: ['Driver Address', 'Mobile Number'],
      corrections: [
        { label: 'Sync Licence Address with Aadhaar', type: 'address' },
        { label: 'Resolve Licence Name Mismatch', type: 'name' }
      ]
    },
    {
      id: 'pan-name-correction',
      name: 'PAN Card Details Validation',
      departmentCode: 'PAN',
      departmentName: 'Income Tax Department (PAN)',
      departmentId: 2,
      description: 'Re-validate your PAN card spelling or Date of Birth using canonical records from the National Identity Database.',
      requiredDocuments: ['PAN Card copy', 'Aadhaar Identity Record'],
      downstreamDeps: ['Municipal Registry'],
      icon: CreditCard,
      popularity: 'Medium',
      serviceType: 'Registry Sync',
      editableFields: ['Holder Name', 'DOB'],
      corrections: [
        { label: 'Sync PAN Name with Aadhaar', type: 'name' }
      ]
    },
    {
      id: 'revenue-income-cert',
      name: 'Income Certificate Issuance',
      departmentCode: 'REVENUE',
      departmentName: 'Revenue & Land Department',
      departmentId: 4,
      description: 'Obtain an official annual income certificate verified against automated PAN/Tax income database parameters.',
      requiredDocuments: ['Salary Slips / ITR Record', 'Ration Card copy'],
      downstreamDeps: ['Social Welfare Registry'],
      icon: FileText,
      popularity: 'Medium',
      serviceType: 'Welfare Issuance',
      editableFields: ['Annual Income parameters'],
      corrections: [
        { label: 'Update income certificate bracket', type: 'income' }
      ]
    },
    {
      id: 'welfare-scholarship',
      name: 'Minority Scholarship Scheme',
      departmentCode: 'WELFARE',
      departmentName: 'Social Welfare Department',
      departmentId: 6,
      description: 'Apply for academic scholarship benefits. MahaSetu orchestrates automated income and identity verification to bypass manual reviews.',
      requiredDocuments: ['Income Certificate', 'Academic Marksheet', 'Caste Certificate'],
      downstreamDeps: ['Revenue Registry', 'Identity Registry'],
      icon: GraduationCap,
      popularity: 'High',
      serviceType: 'Welfare Issuance',
      editableFields: ['Beneficiary details'],
      corrections: [
        { label: 'Apply for Scheme', type: 'apply' }
      ]
    },
    {
      id: 'identity-aadhaar-link',
      name: 'Unified Identity Linkage',
      departmentCode: 'IDENTITY',
      departmentName: 'Identity Registry (Aadhaar)',
      departmentId: 1,
      description: 'Verify Aadhaar biometric parameters and establish a secure Single Sign-On session across regional databases.',
      requiredDocuments: ['Aadhaar Number', 'Mobile OTP Authentication'],
      downstreamDeps: ['All registries (Core Linkage)'],
      icon: Fingerprint,
      popularity: 'Critical',
      serviceType: 'Demographic Correction',
      editableFields: ['Full Name', 'Mobile Number', 'Address', 'Annual Income'],
      corrections: [
        { label: 'Correct Aadhaar Name spelling', type: 'name' },
        { label: 'Correct Aadhaar Residential Address', type: 'address' }
      ]
    }
  ];

  const activeService = servicesList.find(s => s.id === activeServiceId);

  // Sync state helpers when selecting correction type
  useEffect(() => {
    if (activeService) {
      setActiveServiceType(activeService.corrections[0]?.type || '');
      setSuccessMsg(null);
      setErrorMsg(null);
    }
  }, [activeServiceId]);

  const categories = [
    { code: 'ALL', name: 'All Departments' },
    { code: 'MUNICIPAL', name: 'Municipal' },
    { code: 'TRANSPORT', name: 'Transport/RTO' },
    { code: 'REVENUE', name: 'Revenue' },
    { code: 'PAN', name: 'PAN/Tax' },
    { code: 'IDENTITY', name: 'Identity' },
    { code: 'WELFARE', name: 'Welfare' }
  ];

  const filteredServices = servicesList.filter(service => {
    const matchesSearch = service.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          service.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          service.departmentName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = activeCategory === 'ALL' || service.departmentCode === activeCategory;
    return matchesSearch && matchesCategory;
  });

  // Handle Form Submission inside Entered Portal
  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeService) return;
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      let bodyPayload: any = {};
      let serviceNameOverride = activeService.name;

      if (activeService.id === 'birth-cert-correction') {
        serviceNameOverride = activeServiceType === 'name' 
          ? 'Birth Certificate Name Correction' 
          : 'Birth Certificate DOB Update';
        bodyPayload = {
          type: activeServiceType,
          new_name: activeServiceType === 'name' ? newName : undefined,
          new_dob: activeServiceType === 'dob' ? newDOB : undefined,
          reason,
          consents: {
            PAN: consentPAN,
            TRANSPORT: consentTransport,
            REVENUE: false
          }
        };
      } else if (activeService.id === 'driving-licence-update') {
        serviceNameOverride = activeServiceType === 'address'
          ? 'Driving Licence Address Sync'
          : 'Driving Licence Name Sync';
        bodyPayload = {
          type: activeServiceType,
          new_address: activeServiceType === 'address' ? newAddress : undefined,
          new_name: activeServiceType === 'name' ? newName : undefined,
          reason: 'Sync local registry variables with Aadhaar authoritative core'
        };
      } else if (activeService.id === 'pan-name-correction') {
        bodyPayload = {
          type: 'name',
          new_name: newName,
          reason: 'PAN Name alignment check'
        };
      } else if (activeService.id === 'revenue-income-cert') {
        bodyPayload = {
          type: 'income',
          new_income: newIncome,
          reason: 'Update verified annual income limits'
        };
      } else if (activeService.id === 'welfare-scholarship') {
        bodyPayload = {
          type: 'scholarship',
          scheme: 'Minority Scholarship Block A',
          income: newIncome
        };
      } else if (activeService.id === 'identity-aadhaar-link') {
        // Direct Aadhaar updates
        const endpoint = activeServiceType === 'name' ? 'update-name' : 'update-address';
        const bodyVal = activeServiceType === 'name' ? { newName } : { newAddress };
        
        const response = await fetch(`http://localhost:3001/api/identity/${endpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(bodyVal)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to sync Aadhaar.');
        
        setSubmittedAppId(10001); // Aadhaar placeholder
        setShowSuccessPopup(true);
        setSubmitting(false);
        return;
      }

      // Default submission route to generic applications table
      const response = await fetch('http://localhost:3001/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          serviceName: serviceNameOverride,
          departmentId: activeService.departmentId,
          payload: bodyPayload
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Filing submission rejected.');

      setSubmittedAppId(data.applicationId || 128);
      setShowSuccessPopup(true);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        
        {/* DIRECTORY VIEW: LIST OF CATEGORIZED SERVICES */}
        {!activeServiceId ? (
          <div className="space-y-6">
            
            {/* Page Header */}
            <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-xl p-6 shadow-md relative overflow-hidden">
              <div className="absolute right-0 bottom-0 top-0 opacity-10 flex items-center justify-center pr-12">
                <Sparkles size={160} />
              </div>
              <div className="relative z-10 space-y-2">
                <span className="bg-blue-800 text-teal-350 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded">
                  Service Discovery Gateway
                </span>
                <h2 className="text-2xl font-extrabold tracking-tight">Ecosystem Service Directory</h2>
                <p className="text-xs text-blue-200 max-w-xl">
                  Search and enter department portals to request dynamic demographic synchronization across database registries.
                </p>
              </div>
            </div>

            {/* Search & Categories */}
            <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Search services, departments..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-250 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
                {categories.map((cat) => (
                  <button
                    key={cat.code}
                    onClick={() => setActiveCategory(cat.code)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all border ${
                      activeCategory === cat.code
                        ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-800'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Services Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredServices.length === 0 ? (
                <div className="col-span-2 text-center py-12 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
                  <p className="text-sm font-semibold text-slate-455">No government services found.</p>
                  <p className="text-xs text-slate-400">Try modifying your query or category filters.</p>
                </div>
              ) : (
                filteredServices.map((service) => {
                  const Icon = service.icon;
                  return (
                    <div 
                      key={service.id} 
                      className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 relative group"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center space-x-3">
                            <div className="p-2 bg-blue-50 text-blue-900 border border-blue-100 rounded-lg group-hover:bg-blue-900 group-hover:text-white transition-colors">
                              <Icon size={18} />
                            </div>
                            <div>
                              <h3 className="font-extrabold text-slate-800 text-sm group-hover:text-blue-900 transition-colors leading-tight">
                                {service.name}
                              </h3>
                              <span className="text-[10px] font-bold text-slate-455 uppercase">{service.departmentName}</span>
                            </div>
                          </div>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${
                            service.popularity === 'Critical' 
                              ? 'bg-red-50 text-red-700 border border-red-100'
                              : service.popularity === 'High'
                              ? 'bg-amber-50 text-amber-700 border border-amber-100'
                              : 'bg-blue-50 text-blue-700 border border-blue-100'
                          }`}>
                            {service.popularity}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 leading-relaxed font-medium">
                          {service.description}
                        </p>
                      </div>

                      <button
                        onClick={() => setActiveServiceId(service.id)}
                        className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2 rounded-lg transition-colors flex items-center justify-center space-x-1.5"
                      >
                        <span>Enter Portal</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

          </div>
        ) : (
          
          /* ==================== SUB-PORTAL VIEW STATE ==================== */
          <div className="space-y-6 animate-fade-in select-none">
            
            {/* Header / Back Link */}
            <div>
              <button
                onClick={() => {
                  setActiveServiceId(null);
                  setSuccessMsg(null);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center space-x-1.5 text-xs text-blue-900 hover:text-blue-800 font-extrabold transition-colors mb-2"
              >
                <ArrowLeft size={14} />
                <span>Back to Services Directory</span>
              </button>
              
              <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-blue-900 text-white rounded-lg">
                    {activeService && <activeService.icon size={20} />}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm leading-tight">{activeService?.name}</h3>
                    <p className="text-[10px] font-bold text-slate-450 uppercase">{activeService?.departmentName}</p>
                  </div>
                </div>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-150 text-[9px] font-bold px-2 py-0.5 rounded uppercase">
                  Connected Node Active
                </span>
              </div>
            </div>

            {/* Error / Success Banners */}
            {successMsg && (
              <div className="bg-emerald-50 border border-emerald-250 p-4 rounded-xl text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle size={16} className="text-emerald-600 flex-shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="bg-red-50 border border-red-250 p-4 rounded-xl text-red-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-600 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Form Workspace Grid */}
            {activeService && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* LEFT: Technical Specifications and Requirements */}
                <div className="lg:col-span-1 space-y-6">
                  
                  {/* Specifications Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Portal Specifications</span>
                    <div className="space-y-3 text-xs">
                      <div>
                        <span className="text-slate-450 block text-[9.5px]">Service Type Classification</span>
                        <span className="font-bold text-slate-700">{activeService.serviceType}</span>
                      </div>
                      <div>
                        <span className="text-slate-450 block text-[9.5px]">Authoritative Registry Node</span>
                        <span className="font-bold text-slate-700">{activeService.departmentName}</span>
                      </div>
                      <div>
                        <span className="text-slate-455 block text-[9.5px]">Editable Variables</span>
                        <span className="font-bold text-slate-700 break-all">{activeService.editableFields.join(', ')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Requirements Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Required Documents checklist</span>
                    <ul className="space-y-2 text-[11px] font-semibold text-slate-650">
                      {activeService.requiredDocuments.map((doc, idx) => (
                        <li key={idx} className="flex items-center space-x-2">
                          <span className="h-1.5 w-1.5 bg-blue-800 rounded-full flex-shrink-0" />
                          <span>{doc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Downstream Sync mapping */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Ecosystem Synchronization Overlap</span>
                    <div className="flex items-center space-x-2 text-[10.5px] font-bold text-slate-700">
                      <Network size={14} className="text-blue-900" />
                      <span>Triggers Syncs to:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeService.downstreamDeps.map((dep, idx) => (
                        <span key={idx} className="bg-slate-100 text-slate-650 text-[9px] px-2 py-0.5 rounded font-bold">
                          {dep}
                        </span>
                      ))}
                    </div>
                  </div>

                </div>

                {/* RIGHT: Dynamic Service Selector Form */}
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
                  
                  {/* Selector tabs for correction types */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Specify Type of Service to Use</label>
                    <div className="flex flex-wrap gap-2">
                      {activeService.corrections.map((corr) => (
                        <button
                          key={corr.type}
                          onClick={() => {
                            setActiveServiceType(corr.type);
                            setSuccessMsg(null);
                            setErrorMsg(null);
                          }}
                          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all border ${
                            activeServiceType === corr.type
                              ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-250 hover:bg-slate-50 hover:text-slate-800'
                          }`}
                        >
                          {corr.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* DYNAMIC FORM ACTIONS MAPPED BY SELECTED SPECIFICATION */}
                  <form onSubmit={handleSubmitCorrection} className="border-t border-slate-100 pt-5 space-y-5">
                    
                    {/* 1. NAME SPELLING CORRECTIONS FORM (BIRTH CERT / AADHAAR / LICENCE / PAN) */}
                    {activeServiceType === 'name' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Authoritative Spelling (New Name)</label>
                          <input
                            type="text"
                            required
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                            placeholder="Enter corrected name spelling"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Reason / Supporting Remarks</label>
                          <textarea
                            required
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 h-20"
                            placeholder="Provide reason for spelling alignment..."
                          />
                        </div>

                        {/* Consents toggles ONLY for birth certificate wizard flow */}
                        {activeService.id === 'birth-cert-correction' && (
                          <div className="border border-blue-100 bg-blue-50/20 p-4 rounded-xl space-y-3">
                            <span className="text-[10px] font-bold text-blue-900 uppercase tracking-wider block">SetuSync Granular Consent Policies</span>
                            
                            <label className="flex items-center space-x-3 text-xs font-bold text-slate-700 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={consentPAN}
                                onChange={(e) => setConsentPAN(e.target.checked)}
                                className="h-4.5 w-4.5 text-blue-900 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                              />
                              <span>Simulate downstream updates to PAN Card Registry</span>
                            </label>

                            <label className="flex items-center space-x-3 text-xs font-bold text-slate-700 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={consentTransport}
                                onChange={(e) => setConsentTransport(e.target.checked)}
                                className="h-4.5 w-4.5 text-blue-900 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                              />
                              <span>Simulate downstream updates to Driving Licence Registry</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2. DATE OF BIRTH CORRECTIONS FORM (BIRTH CERT) */}
                    {activeServiceType === 'dob' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Correct Date of Birth</label>
                          <input
                            type="date"
                            required
                            value={newDOB}
                            onChange={(e) => setNewDOB(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Reason / Remarks</label>
                          <textarea
                            required
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 h-20"
                            placeholder="Provide reason for date alignment..."
                          />
                        </div>
                      </div>
                    )}

                    {/* 3. RESIDENTIAL ADDRESS CORRECTIONS FORM (AADHAAR / DRIVING LICENCE) */}
                    {activeServiceType === 'address' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Residential Address sync target</label>
                          <textarea
                            required
                            value={newAddress}
                            onChange={(e) => setNewAddress(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 h-24"
                            placeholder="Enter new full address details"
                          />
                        </div>
                      </div>
                    )}

                    {/* 4. INCOME CERTIFICATE CORRECTION FORM (REVENUE) */}
                    {activeServiceType === 'income' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Declared Annual Income Limit (₹)</label>
                          <input
                            type="number"
                            required
                            value={newIncome}
                            onChange={(e) => setNewIncome(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                            placeholder="e.g. 350000"
                          />
                        </div>
                      </div>
                    )}

                    {/* 5. WELFARE SCHEME APPLICATION FORM (WELFARE) */}
                    {activeServiceType === 'apply' && (
                      <div className="space-y-4">
                        <div className="bg-blue-50 border border-blue-150 p-4 rounded-xl text-blue-900 text-xs leading-relaxed space-y-1">
                          <span className="font-bold block">✓ Automated Eligibility Engine active</span>
                          <p className="text-[10px] text-blue-700 font-medium">
                            Applying will invoke the MahaSetu interop gateway. The platform automatically pulls verified Income certificates and Identity credentials to bypass manual officer review.
                          </p>
                        </div>
                        
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-500 uppercase block">Welfare Academic Scheme ID</label>
                          <input
                            type="text"
                            disabled
                            value="MC-SCHOLARSHIP-MINORITY-2026"
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-100 text-slate-500"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2.5 rounded-lg transition-colors flex items-center justify-center space-x-1.5"
                    >
                      {submitting ? (
                        <span>Submitting Request Node...</span>
                      ) : (
                        <>
                          <span>Submit Request Details</span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>

                  </form>
                </div>

              </div>
            )}

          </div>
        )}

        {/* SUCCESS POPUP MODAL */}
        {showSuccessPopup && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
            <div className="bg-white max-w-sm w-full p-6 rounded-2xl border border-slate-200 shadow-2xl space-y-5 text-center animate-zoom-in">
              <div className="mx-auto w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center border border-emerald-150">
                <CheckCircle size={24} />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-sm font-extrabold text-slate-850">Request Filed Successfully!</h4>
                <p className="text-[10.5px] text-slate-500 leading-relaxed font-medium">
                  MahaSetu interoperability gateway has logged your spelling correction and synced consents.
                </p>
                {submittedAppId && submittedAppId !== 10001 && (
                  <div className="bg-slate-50 border border-slate-150 rounded px-2.5 py-1 inline-block text-[10.5px] font-mono font-bold text-slate-700 mt-2">
                    Ref ID: MS-2026-00{submittedAppId}
                  </div>
                )}
              </div>
              
              <div className="flex gap-3 text-xs font-bold pt-2">
                <button
                  onClick={() => {
                    setShowSuccessPopup(false);
                    if (submittedAppId === 10001) {
                      navigate('/profile');
                    } else {
                      navigate(`/dashboard?track=${submittedAppId}`);
                    }
                  }}
                  className="flex-1 bg-blue-900 hover:bg-blue-800 text-white py-2 rounded-lg text-center flex items-center justify-center space-x-1.5"
                >
                  <span>Track Application</span>
                  <ArrowRight size={12} />
                </button>
                <button
                  onClick={() => {
                    setShowSuccessPopup(false);
                    setActiveServiceId(null);
                  }}
                  className="flex-1 border border-slate-200 hover:bg-slate-50 text-slate-750 py-2 rounded-lg text-center"
                >
                  Stay in Directory
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
