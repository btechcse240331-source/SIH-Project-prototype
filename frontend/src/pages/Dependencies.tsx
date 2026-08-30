import React, { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { 
  Network, 
  ToggleLeft, 
  ToggleRight, 
  Plus, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Database, 
  Search
} from 'lucide-react';

interface DependencyMapping {
  id: number;
  attribute_name: string;
  service_name: string;
  is_dependent: boolean;
  department_id: number;
  department_name: string;
  department_code: string;
}

interface Department {
  department_id: number;
  name: string;
  code: string;
}

export default function Dependencies() {
  const { token } = useAuth();
  
  const [dependencies, setDependencies] = useState<DependencyMapping[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [attributeName, setAttributeName] = useState('income');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [serviceName, setServiceName] = useState('');
  const [isDependent, setIsDependent] = useState(true);
  
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Search/Filter state
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDependencies = async () => {
    try {
      const res = await fetch('http://localhost:3001/api/dependencies', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch dependencies');
      setDependencies(data || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const fetchDepartments = async () => {
    try {
      const res = await fetch('http://localhost:3001/api/department', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setDepartments(data || []);
        if (data.length > 0) {
          setSelectedDeptId(data[0].department_id.toString());
        }
      }
    } catch (err) {
      console.error('Failed to fetch departments:', err);
    }
  };

  const initData = async () => {
    setLoading(true);
    await Promise.all([fetchDependencies(), fetchDepartments()]);
    setLoading(false);
  };

  useEffect(() => {
    initData();
  }, [token]);

  const handleToggle = async (id: number) => {
    try {
      const res = await fetch(`http://localhost:3001/api/dependencies/${id}/toggle`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to toggle dependency');

      // Update in local state
      setDependencies(prev => 
        prev.map(dep => dep.id === id ? { ...dep, is_dependent: data.is_dependent } : dep)
      );
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim() || !selectedDeptId) {
      setFormError('All fields are required');
      return;
    }

    setFormSubmitting(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      const res = await fetch('http://localhost:3001/api/dependencies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          attribute_name: attributeName,
          department_id: parseInt(selectedDeptId),
          service_name: serviceName,
          is_dependent: isDependent
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add dependency');

      setFormSuccess('Dependency mapping added successfully');
      setServiceName('');
      await fetchDependencies();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setFormSubmitting(false);
    }
  };

  // Filter list
  const filteredDependencies = dependencies.filter(dep => {
    const q = searchQuery.toLowerCase();
    return (
      dep.attribute_name.toLowerCase().includes(q) ||
      dep.service_name.toLowerCase().includes(q) ||
      dep.department_name.toLowerCase().includes(q) ||
      dep.department_code.toLowerCase().includes(q)
    );
  });

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Network className="text-blue-900" /> Service Dependency Engine
          </h2>
          <p className="text-sm text-slate-500">Configure propagation rules governing which services receive synchronized updates.</p>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded text-red-800 text-sm flex items-center gap-2">
            <AlertCircle size={16} />
            <span>Error loading dependencies: {error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Add Dependency Panel (1/3 column) */}
          <div className="lg:col-span-1 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4 h-fit">
            <h3 className="font-semibold text-slate-900 text-lg border-b border-slate-100 pb-3 flex items-center gap-2">
              <Plus size={18} className="text-slate-400" /> Add Dependency Rule
            </h3>

            <form onSubmit={handleAddDependency} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Citizen Attribute</label>
                <select
                  value={attributeName}
                  onChange={(e) => setAttributeName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 bg-white"
                >
                  <option value="name">name (Full Name)</option>
                  <option value="dob">dob (Date of Birth)</option>
                  <option value="mobile">mobile (Mobile Number)</option>
                  <option value="address">address (Registered Address)</option>
                  <option value="income">income (Annual Income)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Target Department</label>
                <select
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900 bg-white"
                >
                  {departments.map((dept) => (
                    <option key={dept.department_id} value={dept.department_id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Dependent Service Name</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="e.g. Scholarship"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isDependent"
                  checked={isDependent}
                  onChange={(e) => setIsDependent(e.target.checked)}
                  className="rounded text-blue-900 focus:ring-blue-900"
                />
                <label htmlFor="isDependent" className="text-xs font-semibold text-slate-650 cursor-pointer">
                  Is dependent by default
                </label>
              </div>

              {formError && (
                <div className="bg-red-50 border-l-4 border-red-500 p-2.5 rounded text-red-800 text-xs flex items-center gap-1.5">
                  <AlertCircle size={14} />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="bg-green-50 border-l-4 border-green-500 p-2.5 rounded text-green-800 text-xs flex items-center gap-1.5">
                  <CheckCircle2 size={14} />
                  <span>{formSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={formSubmitting}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                {formSubmitting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" /> Adding Rule...
                  </>
                ) : (
                  <>
                    <Plus size={16} /> Save Rule
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Mappings Table (2/3 column) */}
          <div className="lg:col-span-2 border border-slate-200 rounded-lg p-6 bg-white shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-100 pb-3">
              <h3 className="font-semibold text-slate-900 text-lg flex items-center gap-2">
                <Database size={18} className="text-slate-400" /> Active Dependencies Matrix
              </h3>
              
              {/* Search bar */}
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter mappings..."
                  className="pl-8 pr-3 py-1 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-900 w-full sm:w-48 bg-slate-50 hover:bg-slate-100/50"
                />
                <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />
              </div>
            </div>

            {loading ? (
              <p className="text-center text-slate-400 text-xs py-8">Fetching active engine rules...</p>
            ) : filteredDependencies.length === 0 ? (
              <p className="text-center text-slate-400 text-xs py-8">No dependencies found matching filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500 font-bold">
                      <th className="p-3">Attribute</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Dependent Service</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDependencies.map((dep) => (
                      <tr key={dep.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-3 font-semibold text-slate-700 font-mono">{dep.attribute_name}</td>
                        <td className="p-3">
                          <span className="font-bold text-slate-800">{dep.department_code}</span>
                          <span className="text-[10px] text-slate-400 block">{dep.department_name}</span>
                        </td>
                        <td className="p-3 font-semibold text-slate-650">{dep.service_name}</td>
                        <td className="p-3 text-center">
                          {dep.is_dependent ? (
                            <span className="bg-green-50 text-green-700 border border-green-150 px-2 py-0.5 rounded font-bold">
                              Active
                            </span>
                          ) : (
                            <span className="bg-slate-100 text-slate-400 border border-slate-200 px-2 py-0.5 rounded font-bold">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => handleToggle(dep.id)}
                            className={`p-1 rounded hover:bg-slate-100 transition-all ${
                              dep.is_dependent ? 'text-blue-900' : 'text-slate-350'
                            }`}
                            title={dep.is_dependent ? "Disable dependency mapping" : "Enable dependency mapping"}
                          >
                            {dep.is_dependent ? (
                              <ToggleRight size={22} />
                            ) : (
                              <ToggleLeft size={22} />
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
