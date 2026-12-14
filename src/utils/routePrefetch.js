// src/utils/routePrefetch.js
// Centralized lazy route loaders + deduplicated hover/idle prefetching
import { getAccessToken, isAccessTokenExpired, isIdleExpired, isSessionTerminating } from '../services/tokenStore';

export const routeLoaders = {
  // Public (Login is loaded eagerly in App.jsx for zero skeleton flash)
  '/verify-certificate': () => import('../components/Common/VerifyCertificate'),

  // Participant
  '/participant/dashboard': () => import('../components/Participant/Dashboard'),
  '/participant/attendance': () => import('../components/Participant/Attendance'),
  '/participant/scores': () => import('../components/Participant/Scores'),
  '/participant/calendar': () => import('../components/Participant/Calendar'),
  '/participant/progress': () => import('../components/Participant/Progress'),
  '/participant/documents': () => import('../components/Participant/Documents'),
  '/participant/forum': () => import('../components/Participant/Forum'),
  '/participant/notifications': () => import('../components/Participant/Notifications'),
  '/participant/acquisition-result': () => import('../components/Participant/AcquisitionResult'),
  '/participant/pu-assignments': () => import('../components/Common/PuAssignments'),
  '/participant/brochures': () => import('../components/Common/DigitalBrochureCatalog'),
  '/participant/id-card': () => import('../pages/DigitalIdCardPage'),

  // Coordinator
  '/coordinator/dashboard': () => import('../components/Coordinator/Dashboard'),
  '/coordinator/mentee-attendance': () => import('../pages/MenteeAttendancePage'),
  '/coordinator/attendance': () => import('../pages/MenteeAttendancePage'),
  '/coordinator/participants': () => import('../components/Coordinator/Participants'),
  '/coordinator/grading': () => import('../components/Coordinator/Grading'),
  '/coordinator/analysis': () => import('../components/Coordinator/Analysis'),
  '/coordinator/templates': () => import('../components/Coordinator/Templates'),
  '/coordinator/certificates': () => import('../components/Coordinator/Certificates'),
  '/coordinator/forum': () => import('../components/Coordinator/Forum'),
  '/coordinator/reminders': () => import('../components/Coordinator/Reminders'),
  '/coordinator/calendar': () => import('../components/Participant/Calendar'),
  '/coordinator/bpu-acquisitions': () => import('../components/Coordinator/BpuAcquisitions'),
  '/coordinator/pu-assignments': () => import('../components/Common/PuAssignments'),
  '/coordinator/brochures': () => import('../components/Common/DigitalBrochureCatalog'),

  // Admin
  '/admin/dashboard': () => import('../components/Admin/Dashboard'),
  '/admin/users': () => import('../components/Admin/UserManagement'),
  '/admin/batches': () => import('../components/Admin/BatchManagement'),
  '/admin/reports': () => import('../components/Admin/Reports'),
  '/admin/import-export': () => import('../components/Admin/ImportExport'),
  '/admin/monitoring': () => import('../components/Admin/Monitoring'),
  '/admin/backup': () => import('../components/Admin/Backup'),
  '/admin/broadcast': () => import('../components/Admin/Broadcast'),
  '/admin/work-schedule': () => import('../components/Admin/WorkSchedule'),
  '/admin/office-location': () => import('../components/Admin/OfficeLocation'),
  '/admin/grading-settings': () => import('../components/Admin/GradingSettings'),
  '/admin/bpu-calculator': () => import('../components/Admin/BpuCalculatorSettings'),
  '/admin/brochures': () => import('../components/Common/DigitalBrochureCatalog'),
};

const prefetchedPaths = new Set();

export function prefetchRoute(path) {
  if (!path || prefetchedPaths.has(path)) return;
  const loader = routeLoaders[path];
  if (!loader) return;
  prefetchedPaths.add(path);
  loader().catch(() => {
    prefetchedPaths.delete(path);
  });
}

export function prefetchRoleTopRoutes(role = '') {
  const r = String(role).toLowerCase();
  let paths = [];
  if (r.includes('admin')) {
    paths = ['/admin/dashboard', '/admin/users', '/admin/monitoring', '/admin/reports'];
  } else if (r.includes('koordinator') || r.includes('coordinator')) {
    paths = ['/coordinator/dashboard', '/coordinator/participants', '/coordinator/grading', '/coordinator/certificates'];
  } else {
    paths = ['/participant/dashboard', '/participant/attendance', '/participant/scores', '/participant/progress'];
  }

  const run = () => {
    if (isSessionTerminating() || isIdleExpired() || !getAccessToken() || isAccessTokenExpired(0)) {
      return;
    }
    paths.forEach((p) => prefetchRoute(p));
  };

  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 1000);
  }
}
