import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  Fingerprint, 
  Key, 
  Lock, 
  Smartphone, 
  ShieldCheck, 
  AlertTriangle, 
  ArrowRight,
  Info,
  Building2,
  Users
} from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  // Login Method Tab: 'otp' or 'password'
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>('otp');

  // Input states
  const [uniqueId, setUniqueId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  
  // OTP Flow stages: 'idle', 'sent', 'verifying'
  const [otpStage, setOtpStage] = useState<'idle' | 'sent'>('idle');
  const [devBypassCode, setDevBypassCode] = useState('');
  const [otpStatusMsg, setOtpStatusMsg] = useState('');

  // Status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Trigger Send OTP (Unique ID Check)
  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniqueId.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('http://localhost:3001/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: uniqueId })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to dispatch verification code');
      }

      setDevBypassCode(data.otp || '123456');
      setOtpStatusMsg(data.message || 'OTP Sent successfully.');
      setOtpStage('sent');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Verify OTP & Login
  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('http://localhost:3001/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: uniqueId, otp: otpCode })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Verification failed');
      }

      // Login success
      login(data.token, data.citizen);
      if (data.citizen.role === 'dept_officer' || data.citizen.role === 'dept_admin') {
        navigate('/officer');
      } else if (data.citizen.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Standard Password Login
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniqueId.trim() || !password.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('http://localhost:3001/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: uniqueId, password })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Invalid Unique ID or Password');
      }

      login(data.token, data.citizen);
      if (data.citizen.role === 'dept_officer' || data.citizen.role === 'dept_admin') {
        navigate('/officer');
      } else if (data.citizen.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="max-w-4xl w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-lg grid grid-cols-1 md:grid-cols-2">
        
        {/* LEFT COLUMN: BRANDING AND SYSTEM OVERVIEW */}
        <div className="bg-gradient-to-br from-blue-900 to-indigo-950 text-white p-8 flex flex-col justify-between relative overflow-hidden select-none">
          <div className="absolute right-0 bottom-0 opacity-5 flex items-center justify-center transform translate-x-20 translate-y-20">
            <Fingerprint size={280} className="text-white" />
          </div>

          <div className="space-y-6 relative z-10">
            <div className="flex items-center space-x-2.5">
              <div className="bg-white/10 p-2 rounded-xl border border-white/20">
                <Fingerprint size={22} className="text-teal-350" />
              </div>
              <h2 className="font-extrabold text-lg tracking-tight uppercase">MahaSetu</h2>
            </div>
            
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-teal-400 uppercase tracking-widest block">
                Government of Maharashtra
              </span>
              <h3 className="text-xl font-extrabold tracking-tight leading-tight">
                Smart Interoperability & Service Orchestration
              </h3>
              <p className="text-xs text-blue-200 leading-relaxed font-medium">
                Unified gateway linking isolated department registries. Secure, stateful attribute updates coordinated under citizen consent.
              </p>
            </div>
          </div>

          <div className="space-y-4 pt-10 relative z-10 text-xs font-semibold text-blue-200">
            <div className="flex items-center space-x-3">
              <ShieldCheck size={16} className="text-teal-450 flex-shrink-0" />
              <span>Consent-Gated Data Sync Exchange</span>
            </div>
            <div className="flex items-center space-x-3">
              <Building2 size={16} className="text-teal-450 flex-shrink-0" />
              <span>Exposed REST Node APIs</span>
            </div>
            <div className="flex items-center space-x-3">
              <Users size={16} className="text-teal-450 flex-shrink-0" />
              <span>Dynamic Schema Translators</span>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4 mt-6 text-[10px] text-blue-300 font-medium">
            MahaSetu SecurNode Gateway v2.4
          </div>
        </div>

        {/* RIGHT COLUMN: LOGIN FORMS */}
        <div className="p-8 flex flex-col justify-center space-y-6 bg-white">
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-slate-850">Gateway Access Portal</h1>
            <p className="text-xs text-slate-450">Select your preferred login method to verify credentials.</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-800 text-xs flex items-start space-x-2">
              <AlertTriangle size={15} className="text-red-650 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Tab selector */}
          <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 select-none">
            <button
              onClick={() => {
                setAuthMethod('otp');
                setError(null);
                setOtpStage('idle');
              }}
              className={`flex-1 py-1.5 text-[10.5px] font-bold uppercase rounded-md transition-all ${
                authMethod === 'otp'
                  ? 'bg-white text-blue-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Aadhaar & OTP Login
            </button>
            <button
              onClick={() => {
                setAuthMethod('password');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-[10.5px] font-bold uppercase rounded-md transition-all ${
                authMethod === 'password'
                  ? 'bg-white text-blue-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Demographic Password
            </button>
          </div>

          {/* Tab 1: Aadhaar/Unique ID + OTP verification flow */}
          {authMethod === 'otp' && (
            <div className="space-y-4">
              
              {otpStage === 'idle' ? (
                <form onSubmit={handleSendOTP} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-550 uppercase tracking-wider block">
                      Aadhaar or Unique Citizen ID
                    </label>
                    <div className="relative">
                      <Key size={14} className="absolute left-3.5 top-3 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={uniqueId}
                        onChange={(e) => setUniqueId(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g. MH-DEMO-10001 or 'admin'"
                        disabled={loading}
                      />
                    </div>
                    <p className="text-[10px] text-slate-400">
                      * Enter your Aadhaar number or demo Login ID to receive a simulated authentication code.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !uniqueId.trim()}
                    className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2.5 rounded-lg shadow-sm flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
                  >
                    <span>Request Verification OTP</span>
                    <ArrowRight size={14} />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOTP} className="space-y-4">
                  
                  {/* SMS dispatch notification */}
                  <div className="bg-emerald-50 border border-emerald-250 p-3 rounded-lg text-emerald-800 text-xs space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Smartphone size={14} className="text-emerald-700" />
                      <span className="font-bold">Verification OTP Dispatched</span>
                    </div>
                    <p className="text-[10px] text-emerald-700 font-medium">
                      {otpStatusMsg}
                    </p>
                  </div>

                  {/* Dev Bypass code banner */}
                  <div className="bg-blue-50 border border-blue-150 p-3 rounded-lg text-blue-900 text-xs space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Info size={14} className="text-blue-900" />
                      <span className="font-bold">Development Bypass Console</span>
                    </div>
                    <p className="text-[10px] text-blue-700 font-medium leading-relaxed">
                      OTP generated: <strong className="font-bold font-mono text-[12px] bg-white border border-blue-150 px-1.5 py-0.5 rounded">{devBypassCode}</strong> (Use this to verify).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-555 uppercase tracking-wider block">
                      Enter 6-Digit OTP Code
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-250 rounded-lg text-center tracking-[0.4em] font-mono text-sm font-extrabold focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="••••••"
                      disabled={loading}
                    />
                  </div>

                  <div className="flex justify-between items-center text-[10.5px]">
                    <button 
                      type="button" 
                      onClick={() => setOtpStage('idle')} 
                      className="text-slate-500 hover:text-slate-800 font-bold"
                    >
                      Change Unique ID
                    </button>
                    <span className="text-slate-400 font-medium">Resend OTP in 30s</span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !otpCode.trim()}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 rounded-lg shadow-sm flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
                  >
                    <span>Verify & Enter Setu Portal</span>
                    <ArrowRight size={14} />
                  </button>
                </form>
              )}

            </div>
          )}

          {/* Tab 2: Standard password demographic authentication */}
          {authMethod === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-550 uppercase tracking-wider block">
                  Unique Login ID
                </label>
                <div className="relative">
                  <Key size={14} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={uniqueId}
                    onChange={(e) => setUniqueId(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 border border-slate-250 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Citizen ID, Email, or Mobile"
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-555 uppercase tracking-wider block">
                  Password Credential
                </label>
                <div className="relative">
                  <Lock size={14} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 border border-slate-250 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="••••••••"
                    disabled={loading}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !uniqueId.trim() || !password.trim()}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-2.5 rounded-lg shadow-sm flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
              >
                <span>Demographic Sign In</span>
                <ArrowRight size={14} />
              </button>
            </form>
          )}

          <div className="text-center text-xs text-slate-500 border-t border-slate-100 pt-4 space-y-3 font-medium">
            <p>
              New Citizen to MahaSetu?{' '}
              <Link to="/register" className="text-blue-900 font-extrabold hover:underline">
                Create an Account here
              </Link>
            </p>
            <p className="text-[9.5px] text-slate-400 italic">
              Warning: Authorized Access Only. Logging active. All queries logged to SecurSetu ledger logs.
            </p>
          </div>

        </div>

      </div>
    </div>
  );
}
