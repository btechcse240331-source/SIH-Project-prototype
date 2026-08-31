import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, 
  User, 
  FileText, 
  LogOut, 
  Shield, 
  GitBranch, 
  Folder, 
  Bell, 
  ScrollText,
  Languages,
  Type,
  Network,
  Server,
  Sparkles,
  Database,
  Menu,
  X,
  Compass
} from 'lucide-react';

interface Notification {
  id: number;
  message: string;
  read_status: boolean;
  created_at: string;
}

export default function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token, logout, login } = useAuth();
  const { t, i18n } = useTranslation();
  
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [largeText, setLargeText] = useState(() => localStorage.getItem('mahasetu-large-text') === 'true');
  const [language, setLanguage] = useState(() => localStorage.getItem('mahasetu-language') || 'en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const authUser = user || { name: t('layout.guest'), role: 'citizen', citizen_id: 'GUEST' };

  useEffect(() => {
    document.body.classList.toggle('mahasetu-large-text', largeText);
    localStorage.setItem('mahasetu-large-text', String(largeText));
  }, [largeText]);

  useEffect(() => {
    i18n.changeLanguage(language);
    localStorage.setItem('mahasetu-language', language);
  }, [language, i18n]);

  const handleLogout = () => {
    setNotifDropdownOpen(false);
    logout();
    navigate('/login');
  };

  // Demo tool: Quick switcher
  const fastSwitchRole = async (loginId: string) => {
    try {
      const fetchResponse = await fetch(`http://localhost:3001/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId, password: 'password123' })
      });
      const data = await fetchResponse.json();
      if (fetchResponse.ok) {
        login(data.token, data.citizen);
        if (data.citizen.role === 'dept_officer' || data.citizen.role === 'dept_admin') {
          navigate('/officer');
        } else if (data.citizen.role === 'admin') {
          navigate('/admin');
        } else {
          navigate('/dashboard');
        }
        window.location.reload();
      } else {
        alert('Demo Switch Failed: ' + data.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error switching roles in demo mode.');
    }
  };

  const resetDemoDatabase = async () => {
    if (!window.confirm('Reset the database to seeding baseline? All custom updates will be cleared.')) return;
    try {
      const response = await fetch('http://localhost:3001/api/admin/reset-demo', {
        method: 'POST'
      });
      if (response.ok) {
        alert('Database successfully reset to SIH seeding baseline!');
        // Log back in as default citizen
        fastSwitchRole('MH-DEMO-10001');
      } else {
        alert('Failed to reset database.');
      }
    } catch (err) {
      console.error(err);
      alert('Error resetting database.');
    }
  };

  const citizenItems = [
    { name: 'Home', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Discover Services', path: '/services', icon: Compass },
    { name: 'My Applications', path: '/applications', icon: FileText },
    { name: 'My Documents', path: '/documents', icon: Folder },
    { name: 'My Consents', path: '/consents', icon: Shield },
    { name: 'Composite Workflows', path: '/workflows', icon: GitBranch },
    { name: 'Life Events', path: '/life-events', icon: Sparkles },
    { name: 'Profile', path: '/profile', icon: User }
  ];

  // Officer / Department Admin Layout Sidebar Items
  const officerItems = [
    { name: 'Officer Dashboard', path: '/officer?view=dashboard', icon: LayoutDashboard },
    { name: 'Pending Requests', path: '/officer?view=requests', icon: FileText },
    { name: 'Department Services', path: '/officer?view=services', icon: Compass },
    { name: 'Department Audit Logs', path: '/officer?view=audit', icon: ScrollText }
  ];

  // System Administrator Layout Sidebar Items
  const adminItems = [
    { name: 'System Overview', path: '/admin', icon: LayoutDashboard },
    { name: 'Dependency Mapping', path: '/admin/dependencies', icon: Network },
    { name: 'Onboard Department', path: '/admin/onboarding', icon: Server },
    { name: 'Platform Audit Logs', path: '/admin#audit-log', icon: ScrollText },
    { name: 'My Profile', path: '/profile', icon: User }
  ];

  // Fetch notifications
  const fetchNotifications = async () => {
    if (!user?.citizen_id || !token) return;
    try {
      const response = await fetch(`http://localhost:3001/api/notifications/${user.citizen_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (response.ok) {
        setNotifications(data || []);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const markAsRead = async (notifId: number) => {
    try {
      const response = await fetch(`http://localhost:3001/api/notifications/${notifId}/read`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        setNotifications(prev =>
          prev.map(n => n.id === notifId ? { ...n, read_status: true } : n)
        );
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 5000);
    return () => clearInterval(interval);
  }, [user, token]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setNotifDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter(n => !n.read_status).length;

  const formatTime = (timeStr: string) => {
    const date = new Date(timeStr);
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const isCitizen = authUser.role === 'citizen';
  const isOfficer = authUser.role === 'dept_officer' || authUser.role === 'dept_admin';
  const isAdmin = authUser.role === 'admin';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans antialiased text-slate-800">
      
      {/* 정부 스타일 상단 오렌지 띠 (Government Saffron Banner Strip) */}
      <div className="h-1.5 bg-gradient-to-r from-orange-500 via-white to-green-600 w-full" />

      {/* DEVELOPER DEMO / JUDGING SWITCHER BANNER */}
      <div className="bg-slate-900 text-slate-300 text-xs px-4 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex items-center space-x-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
          <span className="font-bold text-slate-200">SIH 2026 Sandbox:</span>
          <span className="text-slate-400">Interoperability & Data Syncer Ecosystem Demonstration</span>
        </div>
        <div className="flex items-center space-x-3">
          <span className="font-medium text-slate-400">Quick Login Roles:</span>
          <div className="flex bg-slate-800 p-0.5 rounded border border-slate-700">
            <button 
              onClick={() => fastSwitchRole('MH-DEMO-10001')} 
              className={`px-2.5 py-0.5 rounded font-semibold text-[10px] transition-colors ${
                authUser.citizen_id === 'MH-DEMO-10001' ? 'bg-blue-650 text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              Citizen
            </button>
            <button 
              onClick={() => fastSwitchRole('MUNICIPAL-OFFICER-01')} 
              className={`px-2.5 py-0.5 rounded font-semibold text-[10px] transition-colors ${
                authUser.citizen_id === 'MUNICIPAL-OFFICER-01' ? 'bg-blue-650 text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              Municipal Officer
            </button>
            <button 
              onClick={() => fastSwitchRole('MAHASETU-ADMIN-01')} 
              className={`px-2.5 py-0.5 rounded font-semibold text-[10px] transition-colors ${
                authUser.citizen_id === 'MAHASETU-ADMIN-01' ? 'bg-blue-650 text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              MahaSetu Admin
            </button>
          </div>
          <button 
            onClick={resetDemoDatabase} 
            className="bg-red-950/40 text-red-400 border border-red-900/50 hover:bg-red-950/75 hover:text-red-300 font-bold px-2 py-0.5 rounded text-[10px] transition-colors"
          >
            Reset Database Seeding
          </button>
        </div>
      </div>

      {/* CORE HEADER PORTAL */}
      <header className="bg-blue-900 text-white shadow-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            
            {/* BRAND LOGO */}
            <div className="flex items-center space-x-3 flex-shrink-0">
              <Link to="/" className="flex items-center space-x-2">
                <Database className="text-teal-400 h-6 w-6" />
                <span className="text-xl font-extrabold tracking-tight">MAHA<span className="text-teal-400">SETU</span></span>
              </Link>
              <span className="hidden md:inline-block bg-blue-800 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-700 text-blue-200">
                SSO CONNECTED
              </span>
            </div>

            {/* CITIZEN TOP NAV REMOVED FOR SIDEBAR ALIGNMENT */}

            {/* HEADER UTILITY RIGT-SIDE */}
            <div className="flex items-center space-x-4">
              
              {/* Accessbility controls */}
              <div className="hidden sm:flex items-center space-x-2 border-r border-blue-850 pr-3">
                <button
                  onClick={() => setLargeText(!largeText)}
                  className="p-1.5 rounded-full hover:bg-blue-800 text-blue-200 hover:text-white transition-colors focus:outline-none"
                  title="Toggle Large Text"
                >
                  <Type size={16} />
                </button>
                <div className="flex items-center gap-1.5 rounded bg-blue-800/60 px-2 py-1 text-xs border border-blue-700">
                  <Languages size={12} className="text-blue-200" />
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="bg-transparent text-[11px] font-bold text-white outline-none cursor-pointer"
                  >
                    <option value="en" className="text-slate-900">EN</option>
                    <option value="hi" className="text-slate-900">HI</option>
                    <option value="mr" className="text-slate-900">MR</option>
                  </select>
                </div>
              </div>

              {/* User Metadata */}
              <div className="hidden md:block text-right">
                <p className="text-xs font-bold text-white leading-tight">{authUser.name}</p>
                <p className="text-[10px] text-teal-300 font-medium tracking-wide uppercase leading-none mt-0.5">
                  {isCitizen ? 'Citizen Portal' : isOfficer ? 'Municipal Officer' : 'System Admin'}
                </p>
              </div>

              {/* Notification Center */}
              {user && (
                <div className="relative" ref={dropdownRef}>
                  <button
                    onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
                    className="p-2 rounded-full hover:bg-blue-800 text-blue-200 hover:text-white transition-colors relative focus:outline-none"
                    aria-label="Notification Center"
                  >
                    <Bell size={18} />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 right-1 bg-red-500 text-white text-[8px] font-bold h-4 w-4 rounded-full flex items-center justify-center border border-blue-900 animate-pulse">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Dropdown */}
                  {notifDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-xl border border-slate-250 text-slate-800 overflow-hidden divide-y divide-slate-100 animate-in fade-in duration-250 z-50">
                      <div className="px-4 py-3 bg-slate-50 flex justify-between items-center">
                        <span className="font-bold text-xs text-slate-700 uppercase tracking-wider">Notifications Hub</span>
                        {unreadCount > 0 && (
                          <span className="text-[9px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold">
                            {unreadCount} New
                          </span>
                        )}
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <p className="text-center text-slate-400 text-xs py-8">No notifications yet</p>
                        ) : (
                          notifications.map((notif) => (
                            <div
                              key={notif.id}
                              onClick={() => {
                                if (!notif.read_status) markAsRead(notif.id);
                                navigate('/applications');
                                setNotifDropdownOpen(false);
                              }}
                              className={`p-3 flex items-start gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                                !notif.read_status ? 'bg-blue-50/40' : ''
                              }`}
                            >
                              <span className={`h-2 w-2 rounded-full mt-1.5 flex-shrink-0 ${
                                !notif.read_status ? 'bg-blue-650' : 'bg-slate-350'
                              }`} />
                              <div className="flex-1 space-y-1">
                                <p className={`text-xs ${!notif.read_status ? 'font-semibold text-slate-900' : 'text-slate-650'}`}>
                                  {notif.message}
                                </p>
                                <p className="text-[9px] text-slate-400 font-semibold">{formatTime(notif.created_at)}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="p-2 rounded-full hover:bg-blue-800 text-blue-200 hover:text-white transition-colors focus:outline-none"
                title="Sign Out"
              >
                <LogOut size={18} />
              </button>

              {/* Mobile Citizen menu trigger */}
              {isCitizen && (
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="lg:hidden p-2 rounded-full hover:bg-blue-800 text-blue-200"
                >
                  {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MOBILE CITIZEN OVERLAY MENU */}
      {isCitizen && mobileMenuOpen && (
        <div className="lg:hidden bg-blue-900 border-t border-blue-800 text-white px-4 py-3 space-y-1 flex flex-col z-40 relative">
          {citizenItems.map((item) => (
            <Link
              key={item.name}
              to={item.path}
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 rounded hover:bg-blue-800 text-sm font-bold block"
            >
              {item.name}
            </Link>
          ))}
        </div>
      )}

      {/* MAIN CONTENT PORTLET WRAPPER */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-6">
        
        {/* SIDEBAR FOR ALL AUTHENTICATED USERS (CITIZENS, OFFICERS, AND ADMINS) */}
        <aside className="w-64 flex-shrink-0 hidden md:block">
          <nav className="space-y-4 bg-white p-4 border border-slate-200 rounded-lg shadow-sm sticky top-24">
            <div className="space-y-1">
              <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase px-3 mb-2">
                {isCitizen ? 'Citizen Hub' : isOfficer ? 'Department Console' : isAdmin ? 'Gateway System Console' : 'Console'}
              </p>
              {(isCitizen ? citizenItems : isOfficer ? officerItems : adminItems).map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path || (location.hash && item.path.includes(location.hash));
                return (
                  <Link
                    key={item.name}
                    to={item.path}
                    className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-blue-50 text-blue-900 border-l-4 border-blue-900 font-extrabold shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={14} className={isActive ? 'text-blue-900' : 'text-slate-400'} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </aside>

        {/* CONTAINER CONTENT */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      {/* CITIZEN MOBILE BOTTOM NAV STRIP */}
      {isCitizen && (
        <div className="lg:hidden bg-white border-t border-slate-200 sticky bottom-0 z-40 grid grid-cols-5 py-2.5 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
          {[
            { name: 'Home', path: '/dashboard', icon: LayoutDashboard },
            { name: 'Services', path: '/services', icon: Compass },
            { name: 'Tracker', path: '/applications', icon: FileText },
            { name: 'Vault', path: '/documents', icon: Folder },
            { name: 'Profile', path: '/profile', icon: User }
          ].map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link 
                key={item.name} 
                to={item.path} 
                className={`flex flex-col items-center justify-center space-y-0.5 ${
                  isActive ? 'text-blue-900 font-bold' : 'text-slate-450'
                }`}
              >
                <Icon size={16} />
                <span className="text-[9px]">{item.name}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500 mt-auto shadow-inner select-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <p className="font-semibold text-slate-600 flex items-center justify-center gap-1">
            <span>MahaSetu State Interoperability Engine & Service Orchestrator</span>
            <span>•</span>
            <span className="text-teal-600">SIH-2026 Core Prototype</span>
          </p>
          <p className="text-[10px] text-slate-400">
            This portal demonstrates secure cross-registry attribute synchronization, consent-based ledger audit trails, and automatic mismatch conflict checks.
          </p>
        </div>
      </footer>
    </div>
  );
}
