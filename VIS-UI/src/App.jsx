import React, { useEffect, useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { ToastProvider } from "./components/ui/toast";
import Loader from "./core/loader";
import { getOfflineData, clearOfflineData } from "./utils/offline-services";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";

import { Dashboard } from "./components/Dashboard";
import { CamerasModule } from "./components/CamerasModule";
import { LiveMonitoring } from "./components/LiveMonitoring";
import { IncidentsModule } from "./components/IncidentsModule";
import { AttendanceModule } from "./components/AttendanceModule";
import { ComplianceModule } from "./components/ComplianceModule";
import { ReportsModule } from "./components/ReportsModule";
import { SystemHealth } from "./components/SystemHealth";
import { AdminPanel } from "./components/AdminPanel";
import { LoginScreen } from "./components/LoginScreen";
import { UserContext } from "./context";
import IncidentDetails from "./components/helper-components/IncidentDetails";
import { ErrorBoundary } from "react-error-boundary";
import ErrorFallback from "./core/error-fallback/errorFallback";
import { RealtimeProvider } from "./context/realtime-context";
import { BranchProvider } from "./context/branch-context";
import { UnauthorizedAccess } from "./components/UnauthorizedAccess";

function AppContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const user = getOfflineData("user");
    const token = getOfflineData("tokens");
    if (user && token) {
      setCurrentUser(user);
    }
    setIsLoading(false);
  }, []);

  const handleLogin = (user) => {
    setCurrentUser(user);
  };

  const handleLogout = () => {
    clearOfflineData("user");
    clearOfflineData("tokens");
    setCurrentUser(null);
  };

  if (isLoading) return <Loader />;

  if (!currentUser) return <LoginScreen onLogin={handleLogin} />;

  return (
    <BranchProvider>
      <div className="flex h-screen bg-gray-50">
      <Sidebar userRole={currentUser.roleId} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar user={currentUser} onLogout={handleLogout} />
        <main className="flex-1 overflow-auto p-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/cameras"
              element={
                currentUser.roleId?.permissions?.cameras !== "NULL" ? (
                  <CamerasModule />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/unauth-access"
              element={
                currentUser.roleId?.permissions?.incidents !== "NULL" ? (
                  <UnauthorizedAccess />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />

            <Route
              path="/live-monitoring"
              element={
                currentUser.roleId?.permissions?.monitoring !== "NULL" ? (
                  <LiveMonitoring />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/incidents"
              element={
                currentUser.roleId?.permissions?.incidents !== "NULL" ? (
                  <IncidentsModule />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/incidents/:id"
              element={
                currentUser.roleId?.permissions?.incidents !== "NULL" ? (
                  <IncidentDetails />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/attendance"
              element={
                currentUser.roleId?.permissions?.attendance !== "NULL" ? (
                  <AttendanceModule />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/compliance"
              element={
                currentUser.roleId?.permissions?.compliance !== "NULL" ? (
                  <ComplianceModule />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/reports"
              element={
                currentUser.roleId?.permissions?.reports !== "NULL" ? (
                  <ReportsModule />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/system-health"
              element={
                currentUser.roleId?.permissions?.systemHealth !== "NULL" ? (
                  <SystemHealth />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/admin"
              element={
                currentUser.roleId?.permissions?.settings !== "NULL" ? (
                  <AdminPanel />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      </div>
    </BranchProvider>
  );
}

export default function App() {
  const [user, setUser] = useState(getOfflineData("user") || {});

  // Update user context when user logs in/out
  useEffect(() => {
    const storedUser = getOfflineData("user");
    if (storedUser) {
      setUser(storedUser);
    }
  }, []);

  return (
    <ToastProvider>
      <UserContext.Provider value={{ user, setUser }}>
        <RealtimeProvider>
          <ErrorBoundary fallbackRender={ErrorFallback}>
            <Router>
              <AppContent />
            </Router>
          </ErrorBoundary>
        </RealtimeProvider>
      </UserContext.Provider>
    </ToastProvider>
  );
}
