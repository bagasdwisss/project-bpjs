import React, { useState, useEffect, useRef, lazy, Suspense, createContext, useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldAlert, LogOut } from 'lucide-react';
import { prefetchRoleTopRoutes } from '../../utils/routePrefetch';
import Sidebar from './Sidebar';
import Header from './Header';
import BroadcastPopup from '../Common/BroadcastPopup';
import ArchivalAlertModal from '../Admin/ArchivalAlertModal';
import ScrollToTopButton from '../Common/ScrollToTopButton';
import CommandPaletteModal from '../Common/CommandPaletteModal';

export const PersistentShellContext = createContext(false);

const TanyaBPJSBot = lazy(() => import('../Common/TanyaBPJSBot'));
const LiveChatModal = lazy(() => import('../Common/LiveChatModal'));
const WhistleblowingModal = lazy(() => import('../Common/WhistleblowingModal'));

const LayoutShell = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, impersonation, stopImpersonation } = useAuth();
  const [exitingImpersonation, setExitingImpersonation] = useState(false);
  const mainScrollRef = useRef(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatRecipientId, setChatRecipientId] = useState(null);
  const [whistleblowingOpen, setWhistleblowingOpen] = useState(false);

  // Silently warm up top sibling page chunks on browser idle for instant navigation
  useEffect(() => {
    if (user?.role) {
      prefetchRoleTopRoutes(user.role);
    }
  }, [user?.role]);

  useEffect(() => {
    const handleOpenChat = (e) => {
      setChatRecipientId(e.detail?.recipientId || null);
      setChatOpen(true);
    };
    const handleOpenWhistleblowing = () => {
      setWhistleblowingOpen(true);
    };

    window.addEventListener('open-chat', handleOpenChat);
    window.addEventListener('open-whistleblowing', handleOpenWhistleblowing);

    return () => {
      window.removeEventListener('open-chat', handleOpenChat);
      window.removeEventListener('open-whistleblowing', handleOpenWhistleblowing);
    };
  }, []);

  // Scroll smoothly back to top on page switch
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  // Global Modal Scroll Lock: freeze outer page & <main> viewport whenever ANY modal (aria-modal="true") is open
  useEffect(() => {
    let isLocked = false;

    const findScrollableModalAncestor = (node, modalRoot) => {
      let el = node;
      while (el && el !== document.body) {
        const style = window.getComputedStyle(el);
        const overflowY = style.overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
          return el;
        }
        if (el === modalRoot) break;
        el = el.parentElement;
      }
      return null;
    };

    const handleWheelWhileModalOpen = (e) => {
      if (!isLocked) return;
      const modals = document.querySelectorAll('[aria-modal="true"]');
      if (modals.length === 0) return;
      const topModal = modals[modals.length - 1];

      // Block all scroll events originating outside the active modal backdrop/card
      if (!topModal.contains(e.target) || e.target === topModal) {
        e.preventDefault();
        return;
      }

      const scrollable = findScrollableModalAncestor(e.target, topModal);
      if (!scrollable) {
        // Pointer is over non-scrollable header/footer/padding of modal -> block outer bleed
        e.preventDefault();
        return;
      }

      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) {
        e.preventDefault();
      }
    };

    const handleTouchMoveWhileModalOpen = (e) => {
      if (!isLocked) return;
      const modals = document.querySelectorAll('[aria-modal="true"]');
      if (modals.length === 0) return;
      const topModal = modals[modals.length - 1];
      if (!topModal.contains(e.target) || e.target === topModal) {
        e.preventDefault();
        return;
      }
      const scrollable = findScrollableModalAncestor(e.target, topModal);
      if (!scrollable) {
        e.preventDefault();
      }
    };

    const syncModalLock = () => {
      const hasOpenModal = document.querySelector('[aria-modal="true"]') !== null;
      if (hasOpenModal === isLocked) return;
      isLocked = hasOpenModal;

      document.body.classList.toggle('modal-open', hasOpenModal);
      if (mainScrollRef.current) {
        mainScrollRef.current.style.overflow = hasOpenModal ? 'hidden' : '';
      }

      if (hasOpenModal) {
        document.addEventListener('wheel', handleWheelWhileModalOpen, { passive: false });
        document.addEventListener('touchmove', handleTouchMoveWhileModalOpen, { passive: false });
      } else {
        document.removeEventListener('wheel', handleWheelWhileModalOpen);
        document.removeEventListener('touchmove', handleTouchMoveWhileModalOpen);
      }
    };

    syncModalLock();
    const observer = new MutationObserver(syncModalLock);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] });

    return () => {
      observer.disconnect();
      document.removeEventListener('wheel', handleWheelWhileModalOpen);
      document.removeEventListener('touchmove', handleTouchMoveWhileModalOpen);
      document.body.classList.remove('modal-open');
      if (mainScrollRef.current) {
        mainScrollRef.current.style.overflow = '';
      }
    };
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  return (
    <PersistentShellContext.Provider value={true}>
      <div className="flex h-screen supports-[height:100dvh]:h-dvh bg-[#09090B] text-white overflow-hidden font-sans relative">
      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} toggleSidebar={toggleSidebar} />
      
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10">
        {/* Active Ephemeral Impersonation Banner (#52) */}
        {impersonation && (
          <div className="shrink-0 bg-[#E85432]/20 border-b border-[#E85432]/45 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs z-30">
            <div className="flex items-center gap-2 min-w-0 text-[#FCA5A5]">
              <ShieldAlert className="w-4 h-4 text-[#E85432] shrink-0" />
              <span className="font-bold truncate">
                Mode Impersonasi Audit Aktif: melihat sebagai <strong className="text-white">{user?.full_name}</strong> ({user?.unique_id})
              </span>
            </div>
            <button
              type="button"
              disabled={exitingImpersonation}
              onClick={async () => {
                try {
                  setExitingImpersonation(true);
                  await stopImpersonation();
                  navigate('/admin/users', { replace: true });
                } finally {
                  setExitingImpersonation(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E85432] hover:bg-[#d64524] text-white font-black text-[11px] transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              <LogOut className="w-3 h-3 shrink-0" />
              <span>{exitingImpersonation ? 'Mengakhiri...' : 'Keluar & Kembali ke Admin'}</span>
            </button>
          </div>
        )}

        {/* Header */}
        <Header toggleSidebar={toggleSidebar} />
        
        {/* Scrollable Viewport */}
        <main ref={mainScrollRef} data-app-scroll-container="true" className="flex-1 overflow-y-auto overflow-x-hidden bg-[#09090B] px-3 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-24 scroll-pb-24 relative">
          <div key={location.pathname} className="max-w-[1440px] mx-auto w-full min-w-0 page-stage-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Floating Scroll-To-Top & Global Command Palette */}
      <ScrollToTopButton scrollContainerRef={mainScrollRef} />
      <CommandPaletteModal />

      {/* Global AI Regulation Chatbot Assistant & Modals (Lazy Loaded) */}
      <Suspense fallback={null}>
        <TanyaBPJSBot />
        {chatOpen && (
          <LiveChatModal
            isOpen={chatOpen}
            onClose={() => setChatOpen(false)}
            defaultRecipientId={chatRecipientId}
          />
        )}
        {whistleblowingOpen && (
          <WhistleblowingModal
            isOpen={whistleblowingOpen}
            onClose={() => setWhistleblowingOpen(false)}
          />
        )}
      </Suspense>

      {/* Global Broadcast Toast & Center Modal Alerts */}
      <BroadcastPopup />

      {/* Cold Storage Archival Automated Notification Alert (Admin Only) */}
      <ArchivalAlertModal />
    </div>
    </PersistentShellContext.Provider>
  );
};

// Transparent pass-through when already mounted inside the persistent app shell (<Outlet />)
// so Sidebar and Header stay 100% stationary across all page navigations without unmounting.
const Layout = ({ children, isPersistentRoot = false }) => {
  const insidePersistentShell = useContext(PersistentShellContext);
  if (insidePersistentShell && !isPersistentRoot) {
    return <>{children}</>;
  }
  return <LayoutShell>{children}</LayoutShell>;
};

export default Layout;