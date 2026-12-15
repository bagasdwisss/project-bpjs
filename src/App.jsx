import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { DashboardProvider } from './context/DashboardContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout/Layout';
import PageLoader from './components/Common/PageLoader';
import MaintenanceOverlay from './components/Common/MaintenanceOverlay';
import PwaUpdateNudge from './components/Common/PwaUpdateNudge';
import ChunkErrorBoundary from './components/Common/ChunkErrorBoundary';
import lazyRetry from './utils/lazyRetry';
import { routeLoaders } from './utils/routePrefetch';
import Login from './components/Auth/Login';

// Public Components (Login loaded eagerly so /login has zero skeleton loading)
const VerifyCertificate = lazyRetry(routeLoaders['/verify-certificate']);
const DigitalBrochureCatalog = lazyRetry(routeLoaders['/participant/brochures']);
const PuAssignments = lazyRetry(routeLoaders['/participant/pu-assignments']);

// Participant Components
const ParticipantDashboard = lazyRetry(routeLoaders['/participant/dashboard']);
const ParticipantAttendance = lazyRetry(routeLoaders['/participant/attendance']);
const ParticipantScores = lazyRetry(routeLoaders['/participant/scores']);
const ParticipantCalendar = lazyRetry(routeLoaders['/participant/calendar']);
const ParticipantProgress = lazyRetry(routeLoaders['/participant/progress']);
const ParticipantDocuments = lazyRetry(routeLoaders['/participant/documents']);
const ParticipantForum = lazyRetry(routeLoaders['/participant/forum']);
const ParticipantNotifications = lazyRetry(routeLoaders['/participant/notifications']);
const ParticipantAcquisitionResult = lazyRetry(routeLoaders['/participant/acquisition-result']);
const ParticipantDigitalIdCard = lazyRetry(routeLoaders['/participant/id-card']);

// Coordinator Components
const CoordinatorDashboard = lazyRetry(routeLoaders['/coordinator/dashboard']);
const CoordinatorParticipants = lazyRetry(routeLoaders['/coordinator/participants']);
const CoordinatorGrading = lazyRetry(routeLoaders['/coordinator/grading']);
const CoordinatorAnalysis = lazyRetry(routeLoaders['/coordinator/analysis']);
const CoordinatorTemplates = lazyRetry(routeLoaders['/coordinator/templates']);
const CoordinatorCertificates = lazyRetry(routeLoaders['/coordinator/certificates']);
const CoordinatorForum = lazyRetry(routeLoaders['/coordinator/forum']);
const CoordinatorReminders = lazyRetry(routeLoaders['/coordinator/reminders']);
const CoordinatorBpuAcquisitions = lazyRetry(routeLoaders['/coordinator/bpu-acquisitions']);
const CoordinatorMenteeAttendance = lazyRetry(routeLoaders['/coordinator/mentee-attendance']);

// Admin Components
const AdminDashboard = lazyRetry(routeLoaders['/admin/dashboard']);
const AdminUserManagement = lazyRetry(routeLoaders['/admin/users']);
const AdminBatchManagement = lazyRetry(routeLoaders['/admin/batches']);
const AdminReports = lazyRetry(routeLoaders['/admin/reports']);
const AdminImportExport = lazyRetry(routeLoaders['/admin/import-export']);
const AdminMonitoring = lazyRetry(routeLoaders['/admin/monitoring']);
const AdminBackup = lazyRetry(routeLoaders['/admin/backup']);
const AdminBroadcast = lazyRetry(routeLoaders['/admin/broadcast']);
const AdminWorkSchedule = lazyRetry(routeLoaders['/admin/work-schedule']);
const AdminOfficeLocation = lazyRetry(routeLoaders['/admin/office-location']);
const AdminGradingSettings = lazyRetry(routeLoaders['/admin/grading-settings']);
const AdminBpuCalculator = lazyRetry(routeLoaders['/admin/bpu-calculator']);


// Persistent authenticated app shell: keeps Sidebar & Header completely mounted & stationary
// while only the inner page content (<Outlet />) transitions between routes.
const PersistentAppShell = () => (
  <ProtectedRoute>
    <Layout isPersistentRoot>
      <Outlet />
    </Layout>
  </ProtectedRoute>
);

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <DashboardProvider>
          <Router>
            <MaintenanceOverlay />
            <PwaUpdateNudge />
            <ChunkErrorBoundary>
              <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />
            <Route
              path="/verify-certificate/:certNumber"
              element={
                <Suspense fallback={<PageLoader variant="public" />}>
                  <VerifyCertificate />
                </Suspense>
              }
            />
            <Route
              path="/verify-certificate"
              element={
                <Suspense fallback={<PageLoader variant="public" />}>
                  <VerifyCertificate />
                </Suspense>
              }
            />
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Authenticated Routes inside Persistent Shell (Sidebar & Header stay stationary) */}
            <Route element={<PersistentAppShell />}>
            {/* Participant Routes */}
            <Route path="/participant/dashboard" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantDashboard />
              </ProtectedRoute>
            } />
            <Route path="/participant/attendance" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantAttendance />
              </ProtectedRoute>
            } />
            <Route path="/participant/scores" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantScores />
              </ProtectedRoute>
            } />
            <Route path="/participant/calendar" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantCalendar />
              </ProtectedRoute>
            } />
            <Route path="/participant/progress" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantProgress />
              </ProtectedRoute>
            } />
            <Route path="/participant/documents" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantDocuments />
              </ProtectedRoute>
            } />
            <Route path="/participant/forum" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantForum />
              </ProtectedRoute>
            } />
            <Route path="/participant/notifications" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantNotifications />
              </ProtectedRoute>
            } />
            <Route path="/participant/acquisition-result" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantAcquisitionResult />
              </ProtectedRoute>
            } />
            <Route path="/participant/pu-assignments" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <PuAssignments />
              </ProtectedRoute>
            } />
            <Route path="/participant/brochures" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <DigitalBrochureCatalog />
              </ProtectedRoute>
            } />
            <Route path="/participant/id-card" element={
              <ProtectedRoute allowedRoles={['Peserta']}>
                <ParticipantDigitalIdCard />
              </ProtectedRoute>
            } />

            {/* Coordinator Routes */}
            <Route path="/coordinator/dashboard" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorDashboard />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/mentee-attendance" element={
              <ProtectedRoute allowedRoles={['Koordinator', 'Administrator']}>
                <CoordinatorMenteeAttendance />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/attendance" element={
              <ProtectedRoute allowedRoles={['Koordinator', 'Administrator']}>
                <CoordinatorMenteeAttendance />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/participants" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorParticipants />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/grading" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorGrading />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/analysis" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorAnalysis />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/templates" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorTemplates />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/certificates" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorCertificates />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/forum" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorForum />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/reminders" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <CoordinatorReminders />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/calendar" element={
              <ProtectedRoute allowedRoles={['Koordinator']}>
                <ParticipantCalendar />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/bpu-acquisitions" element={
              <ProtectedRoute allowedRoles={['Koordinator', 'Administrator']}>
                <CoordinatorBpuAcquisitions />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/pu-assignments" element={
              <ProtectedRoute allowedRoles={['Koordinator', 'Administrator']}>
                <PuAssignments />
              </ProtectedRoute>
            } />
            <Route path="/coordinator/brochures" element={
              <ProtectedRoute allowedRoles={['Koordinator', 'Administrator']}>
                <DigitalBrochureCatalog />
              </ProtectedRoute>
            } />

            {/* Admin Routes */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminDashboard />
              </ProtectedRoute>
            } />
            <Route path="/admin/users" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminUserManagement />
              </ProtectedRoute>
            } />
            <Route path="/admin/batches" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminBatchManagement />
              </ProtectedRoute>
            } />
            <Route path="/admin/reports" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminReports />
              </ProtectedRoute>
            } />
            <Route path="/admin/import-export" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminImportExport />
              </ProtectedRoute>
            } />
            <Route path="/admin/monitoring" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminMonitoring />
              </ProtectedRoute>
            } />
            <Route path="/admin/backup" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminBackup />
              </ProtectedRoute>
            } />
            <Route path="/admin/broadcast" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminBroadcast />
              </ProtectedRoute>
            } />
            <Route path="/admin/work-schedule" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminWorkSchedule />
              </ProtectedRoute>
            } />
            <Route path="/admin/office-location" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminOfficeLocation />
              </ProtectedRoute>
            } />
            <Route path="/admin/grading-settings" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminGradingSettings />
              </ProtectedRoute>
            } />
            <Route path="/admin/bpu-calculator" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <AdminBpuCalculator />
              </ProtectedRoute>
            } />
            <Route path="/admin/brochures" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <DigitalBrochureCatalog />
              </ProtectedRoute>
            } />
            <Route path="/admin/pu-assignments" element={
              <ProtectedRoute allowedRoles={['Administrator']}>
                <PuAssignments />
              </ProtectedRoute>
            } />
            </Route>

            {/* 404 Route */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </ChunkErrorBoundary>
        </Router>
      </DashboardProvider>
    </ToastProvider>
  </AuthProvider>
);
}

export default App;