import React, { useState, useEffect, useRef } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Folder, 
  Upload, 
  CheckCircle2, 
  FileText, 
  RefreshCw, 
  Plus, 
  Lock, 
  Download,
  AlertCircle 
} from 'lucide-react';

interface SharedDept {
  code: string;
  name: string;
}

interface VaultDocument {
  id: number;
  doc_type: string;
  file_url_or_blob_ref: string;
  uploaded_at: string;
  verified: boolean;
  access_granted_to: SharedDept[];
}

export default function Documents() {
  const { user, token } = useAuth();
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Upload Form State
  const [docType, setDocType] = useState('Aadhaar');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocuments = async () => {
    if (!user?.citizen_id) return;
    try {
      const response = await fetch(`http://localhost:3001/api/documents/${user.citizen_id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch vaulted documents');
      }

      setDocuments(data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [user, token]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
      setUploadError(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please select a file to upload');
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      // 1. Read file as base64
      const reader = new FileReader();
      
      const fileDataPromise = new Promise<string>((resolve, reject) => {
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Failed to parse file data as string'));
          }
        };
        reader.onerror = () => reject(new Error('FileReader read error'));
        reader.readAsDataURL(selectedFile);
      });

      const fileData = await fileDataPromise;

      // 2. Submit to backend API
      const response = await fetch('http://localhost:3001/api/documents/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          docType,
          fileName: selectedFile.name,
          fileData
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Upload failed');
      }

      // 3. Clear file and re-fetch list
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await fetchDocuments();
    } catch (err: any) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Folder className="text-blue-900" /> Digital Document Vault
          </h2>
          <p className="text-sm text-slate-500">Secure, consent-gated locker for reusable credentials and certificates</p>
        </div>

        {/* Info Alert Box */}
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg flex items-start gap-3">
          <Lock size={20} className="text-blue-900 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-blue-950 text-sm">✓ Secured by Consent-Gated Interoperability Protocol</h4>
            <p className="text-xs text-slate-650">
              Documents are stored inside your encrypted personal repository. No government department or agency can search or retrieve any file unless they submit a specific consent request and you explicitly approve it.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Upload Card (1/3 column) */}
          <div className="lg:col-span-1 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4 h-fit">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <Upload size={18} className="text-slate-400" /> Vault New Document
            </h3>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Document Type</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 bg-white"
                >
                  <option value="Aadhaar">Aadhaar Card</option>
                  <option value="PAN Card">PAN Card</option>
                  <option value="Driving Licence">Driving Licence</option>
                  <option value="Income Certificate">Income Certificate</option>
                  <option value="Property Deed">Property Deed</option>
                  <option value="Welfare Passbook">Welfare Passbook</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Select File (PDF, PNG, JPG)</label>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                />
              </div>

              {uploadError && (
                <div className="bg-red-50 border-l-4 border-red-500 p-2.5 rounded text-red-800 text-xs flex items-center gap-2">
                  <AlertCircle size={14} className="text-red-500" />
                  <span>{uploadError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" /> Vaulting Document...
                  </>
                ) : (
                  <>
                    <Plus size={16} /> Upload to Vault
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Vault List (2/3 column) */}
          <div className="lg:col-span-2 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <FileText size={18} className="text-slate-400" /> Vaulted Files Ledger
            </h3>

            {error && (
              <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded text-red-800 text-xs flex items-center gap-2">
                <AlertCircle size={16} />
                <span>Error loading vault contents: {error}</span>
              </div>
            )}

            {loading ? (
              <p className="text-center text-slate-400 text-xs py-8">Fetching secure documents folder...</p>
            ) : documents.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-100 rounded-lg space-y-2">
                <Folder size={40} className="mx-auto text-slate-350" />
                <p className="text-sm font-medium text-slate-500">Your Document Vault is empty</p>
                <p className="text-xs text-slate-400">Vault files on the left to reuse them across departments.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {documents.map((doc) => (
                  <div key={doc.id} className="border border-slate-100 rounded-lg p-4 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-slate-200 transition-colors shadow-sm">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <FileText size={16} className="text-blue-900" />
                        <h4 className="font-bold text-slate-800 text-sm">{doc.doc_type}</h4>
                        {doc.verified && (
                          <span className="bg-green-150 text-green-800 text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 border border-green-200">
                            <CheckCircle2 size={10} /> Verified
                          </span>
                        )}
                      </div>
                      
                      <p className="text-[10px] text-slate-400 font-mono">
                        Vault Path: {doc.file_url_or_blob_ref}
                      </p>
                      
                      {/* Access list */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-slate-400 font-medium">Access granted to:</span>
                        {doc.access_granted_to.length === 0 ? (
                          <span className="bg-slate-200 text-slate-500 text-[9px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                            <Lock size={8} /> None (Private)
                          </span>
                        ) : (
                          doc.access_granted_to.map((dept) => (
                            <span key={dept.code} className="bg-blue-50 text-blue-900 text-[9px] border border-blue-100 font-bold px-2 py-0.5 rounded flex items-center gap-1">
                              <CheckCircle2 size={8} className="text-blue-600" /> {dept.code}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <a
                      href={`http://localhost:3001${doc.file_url_or_blob_ref}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors w-full sm:w-auto justify-center"
                    >
                      <Download size={14} /> Download/View
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
