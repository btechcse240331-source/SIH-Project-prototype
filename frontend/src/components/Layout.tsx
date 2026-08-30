import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, 
  User, 
  FileText, 
  LogOut, 
  ShieldAlert, 
  Shield, 
  GitBranch, 
  Folder, 
  Bell, 
  Clock,
  ScrollText,
  Languages,
  Type,
  Network,
  History,
  Server,
  Award,
  Sparkles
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
  const { user, token, logout } = useAuth();
  const { t, i18n } = useTranslation();
  
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [largeText, setLargeText] = useState(() => localStorage.getItem('mahasetu-large-text') === 'true');
  const [language, setLanguage] = useState(() => localStorage.getItem('mahasetu-language') || 'en');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const authUser = user || { name: t('layout.guest'), role: 'citizen' };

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

  const navItems = [
    { name: t('nav.dashboard'), path: '/dashboard', icon: LayoutDashboard },
    { name: t('nav.profile'), path: '/profile', icon: User },
    { name: t('nav.applications'), path: '/applications', icon: FileText },
    { name: t('nav.consents'), path: '/consents', icon: Shield },
    { name: t('nav.workflows'), path: '/workflows', icon: GitBranch },
    { name: t('nav.documents'), path: '/documents', icon: Folder },
    { name: 'Consent Ledger', path: '/consent-ledger', icon: History },
    { name: 'Health Scorecard', path: '/scorecard', icon: Award },
    { name: 'Declare Life Event', path: '/life-events', icon: Sparkles },
    { name: t('nav.auditLog'), path: authUser.role === 'admin' ? '/admin#audit-log' : '/profile#audit-log', icon: ScrollText },
  ];

  if (authUser.role === 'admin') {
    navItems.push({ name: t('nav.adminPortal'), path: '/admin', icon: ShieldAlert });
    navItems.push({ name: 'Dependency Mapping', path: '/admin/dependencies', icon: Network });
    navItems.push({ name: 'Onboard Department', path: '/admin/onboarding', icon: Server });
  }

  // Fetch notifications
  const fetchNotifications = async () => {
    if (!user?.citizen_id || !token) return;
    try {
      const response = await fetch(`http://localhost:3001/api/notifications/${user.citizen_id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (response.ok) {
        setNotifications(data || []);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  // Mark single notification as read
  const markAsRead = async (notifId: number) => {
    try {
      const response = await fetch(`http://localhost:3001/api/notifications/${notifId}/read`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        // Optimistically update read status locally
        setNotifications(prev =>
          prev.map(n => n.id === notifId ? { ...n, read_status: true } : n)
        );
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Fetch notifications periodically (polling)
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 5000);
    return () => clearInterval(interval);
  }, [user, token]);

  // Click outside to close dropdown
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

  // Simple relative time formatter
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navbar */}
      <header className="bg-blue-900 text-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <span className="text-xl font-bold tracking-wider">MahaSetu</span>
              <span className="bg-blue-800 text-xs px-2 py-1 rounded text-blue-200">{t('layout.prototype')}</span>
            </div>
            
            <div className="flex items-center space-x-3">
              <div className="flex items-center gap-2 rounded-md border border-blue-700 bg-blue-800/50 px-2 py-1.5">
                <Languages size={14} className="text-blue-100" aria-hidden="true" />
                <label htmlFor="language-switcher" className="sr-only">{t('layout.language')}</label>
                <select
                  id="language-switcher"
                  aria-label={t('layout.language')}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="bg-transparent text-xs text-white outline-none cursor-pointer"
                >
                  <option value="en" className="text-slate-900">English</option>
                  <option value="hi" className="text-slate-900">हिन्दी</option>
                  <option value="mr" className="text-slate-900">मराठी</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setLargeText((value) => !value)}
                aria-label={largeText ? t('layout.standardText') : t('layout.largeText')}
                className="inline-flex items-center gap-2 rounded-md border border-blue-700 bg-blue-800/50 px-2.5 py-1.5 text-xs text-blue-100 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-300"
                title={largeText ? t('layout.standardText') : t('layout.largeText')}
              >
                <Type size={14} />
                <span className="hidden sm:inline">{largeText ? t('layout.standardText') : t('layout.largeText')}</span>
              </button>

              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium">{authUser.name}</p>
                <p className="text-xs text-blue-300 capitalize">{authUser.role}</p>
              </div>

              {/* Notification Bell Dropdown */}
              {user && (
                <div className="relative" ref={dropdownRef}>
                  <button
                    onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
                    className="p-2 rounded-full hover:bg-blue-800 text-blue-200 hover:text-white transition-colors relative focus:outline-none focus:ring-2 focus:ring-blue-300"
                    title={t('layout.notificationCenter')}
                    aria-label={t('layout.notificationCenter')}
                  >
                    <Bell size={20} />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 right-1 bg-red-500 text-white text-[9px] font-bold h-4 w-4 rounded-full flex items-center justify-center border-2 border-blue-900">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Dropdown Box */}
                  {notifDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-xl border border-slate-200 text-slate-800 overflow-hidden divide-y divide-slate-100 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="px-4 py-3 bg-slate-50 flex justify-between items-center">
                        <span className="font-bold text-xs text-slate-700 uppercase tracking-wider">{t('layout.notificationCenter')}</span>
                        {unreadCount > 0 && (
                          <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">
                            {unreadCount} {t('layout.new')}
                          </span>
                        )}
                      </div>

                      {/* Notification list */}
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <p className="text-center text-slate-400 text-xs py-8">No notifications yet</p>
                        ) : (
                          notifications.map((notif) => (
                            <div
                              key={notif.id}
                              onClick={() => {
                                if (!notif.read_status) {
                                  markAsRead(notif.id);
                                }
                              }}
                              className={`p-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                                !notif.read_status ? 'bg-blue-50/50' : ''
                              }`}
                            >
                              <div className={`p-1.5 rounded-full mt-0.5 ${
                                !notif.read_status ? 'bg-blue-100 text-blue-900' : 'bg-slate-100 text-slate-400'
                              }`}>
                                <Bell size={12} />
                              </div>
                              
                              <div className="flex-grow space-y-1">
                                <p className={`text-xs leading-relaxed ${
                                  !notif.read_status ? 'font-semibold text-slate-900' : 'text-slate-650'
                                }`}>
                                  {notif.message}
                                </p>
                                
                                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold font-mono">
                                  <Clock size={10} />
                                  <span>{formatTime(notif.created_at)}</span>
                                </div>
                              </div>

                              {/* Unread indicator dot */}
                              {!notif.read_status && (
                                <span className="h-2 w-2 rounded-full bg-blue-600 mt-1.5 flex-shrink-0" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={handleLogout}
                className="p-2 rounded-full hover:bg-blue-800 text-blue-200 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-300"
                title={t('layout.logout')}
                aria-label={t('layout.logout')}
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 gap-6">
        {/* Sidebar */}
        <aside className="w-64 flex-shrink-0 hidden md:block">
          <nav className="space-y-1 bg-white p-4 border border-slate-200 rounded-lg shadow-sm">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  className={`flex items-center space-x-3 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-900 border-l-4 border-blue-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon size={18} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Content Area */}
        <main className="flex-1 bg-white border border-slate-200 rounded-lg p-6 shadow-sm min-h-[500px]">
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {t('layout.footer')}
        </div>
      </footer>
    </div>
  );
}
