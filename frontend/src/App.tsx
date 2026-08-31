import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './i18n';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import Applications from './pages/Applications';
import Admin from './pages/Admin';
import Consents from './pages/Consents';
import Workflows from './pages/Workflows';
import Documents from './pages/Documents';
import Dependencies from './pages/Dependencies';
import ConsentLedger from './pages/ConsentLedger';
import Onboarding from './pages/Onboarding';
import Scorecard from './pages/Scorecard';
import LifeEvents from './pages/LifeEvents';
import Officer from './pages/Officer';
import Services from './pages/Services';

// Route guards
function ProtectedRoute({ children, allowedRoles }: { children: ReactNode; allowedRoles?: string[] }) {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 font-medium">
        Loading MahaSetu Session...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'dept_officer' || user.role === 'dept_admin') {
      return <Navigate to="/officer" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 font-medium">
        Loading MahaSetu Session...
      </div>
    );
  }

  if (isAuthenticated && user) {
    if (user.role === 'dept_officer' || user.role === 'dept_admin') {
      return <Navigate to="/officer" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />

        {/* Protected Citizen Routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/services"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Services />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/applications"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Applications />
            </ProtectedRoute>
          }
        />
        <Route
          path="/consents"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Consents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workflows"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Workflows />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Documents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/consent-ledger"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <ConsentLedger />
            </ProtectedRoute>
          }
        />
        <Route
          path="/scorecard"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <Scorecard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/life-events"
          element={
            <ProtectedRoute allowedRoles={['citizen', 'admin']}>
              <LifeEvents />
            </ProtectedRoute>
          }
        />

        {/* Protected Officer Routes */}
        <Route
          path="/officer"
          element={
            <ProtectedRoute allowedRoles={['dept_officer', 'dept_admin', 'admin']}>
              <Officer />
            </ProtectedRoute>
          }
        />

        {/* Protected Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Admin />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dependencies"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Dependencies />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/onboarding"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Onboarding />
            </ProtectedRoute>
          }
        />

        {/* Fallbacks */}
        <Route 
          path="/" 
          element={
            user && (user.role === 'dept_officer' || user.role === 'dept_admin') ? (
              <Navigate to="/officer" replace />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          } 
        />
        <Route 
          path="*" 
          element={
            user && (user.role === 'dept_officer' || user.role === 'dept_admin') ? (
              <Navigate to="/officer" replace />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          } 
        />
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
