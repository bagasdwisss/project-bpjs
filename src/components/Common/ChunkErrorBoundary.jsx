import React from 'react';
import { RefreshCw, AlertTriangle, RotateCcw } from 'lucide-react';
import { isAppBusy } from '../../utils/busyOperationTracker';

function detectChunkError(error) {
  const msg = String(error?.message || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Expected a JavaScript-or-Wasm module script') ||
    msg.includes('Strict MIME type checking is enforced') ||
    msg.includes('Loading chunk') ||
    msg.includes('error loading dynamically imported module')
  );
}

class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: detectChunkError(error),
      error
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ChunkErrorBoundary] Caught application error:', error, errorInfo);
    const isChunkError = detectChunkError(error);

    // Only auto-reload on genuine stale bundle chunk errors AND never while an upload/save is running
    if (isChunkError && !isAppBusy()) {
      const lastReload = parseInt(sessionStorage.getItem('chunk_boundary_last_reload') || '0', 10);
      const now = Date.now();
      if (now - lastReload > 20000) {
        sessionStorage.setItem('chunk_boundary_last_reload', String(now));
        window.location.reload();
      }
    }
  }

  handleRecoverInPlace = () => {
    this.setState({ hasError: false, isChunkError: false, error: null });
  };

  handleManualReload = () => {
    sessionStorage.removeItem('chunk_boundary_last_reload');
    sessionStorage.removeItem('last_stale_chunk_reload');
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const isChunk = this.state.isChunkError;
      return (
        <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
          <div className="bg-[#121216] border border-white/[0.1] rounded-[20px] p-6 sm:p-8 max-w-md w-full shadow-2xl text-center">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 border ${
              isChunk
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                : 'bg-[#E85432]/15 border-[#E85432]/40 text-[#E85432]'
            }`}>
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h2 className="text-lg font-semibold text-white mb-2">
              {isChunk ? 'Pembaruan Sistem Tersedia' : 'Terjadi Kendala pada Tampilan'}
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mb-5 leading-relaxed">
              {isChunk
                ? 'Versi terbaru aplikasi BPJS Ketenagakerjaan telah diperbarui di server. Muat ulang halaman untuk mendapatkan modul terbaru.'
                : 'Komponen halaman mengalami gangguan tak terduga. Anda dapat mencoba memulihkan tampilan tanpa kehilangan sesi.'}
            </p>

            {!isChunk && this.state.error?.message && (
              <div className="mb-5 p-3 rounded-xl bg-[#18181D] border border-white/[0.08] text-[11px] font-mono text-[#FCA5A5] text-left break-words">
                {String(this.state.error.message).slice(0, 180)}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {!isChunk && (
                <button
                  type="button"
                  onClick={this.handleRecoverInPlace}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-semibold rounded-xl transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Coba Pulihkan Tampilan</span>
                </button>
              )}
              <button
                type="button"
                onClick={this.handleManualReload}
                className={`w-full flex items-center justify-center gap-2 px-5 py-3 font-semibold rounded-xl transition-all cursor-pointer ${
                  isChunk
                    ? 'bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white'
                    : 'bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white'
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>{isChunk ? 'Perbarui Halaman Sekarang' : 'Muat Ulang Halaman'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ChunkErrorBoundary;
