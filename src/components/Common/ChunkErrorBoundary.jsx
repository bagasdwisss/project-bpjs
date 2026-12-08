import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    const msg = error?.message ||'';
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Expected a JavaScript-or-Wasm module script') ||
      msg.includes('Strict MIME type checking is enforced') ||
      msg.includes('Loading chunk') ||
      msg.includes('error loading dynamically imported module');

    return { hasError: true, isChunkError, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ChunkErrorBoundary] Caught application error: ', error, errorInfo);
    const msg = error?.message ||'';
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Expected a JavaScript-or-Wasm module script') ||
      msg.includes('Strict MIME type checking is enforced') ||
      msg.includes('Loading chunk') ||
      msg.includes('error loading dynamically imported module');

    if (isChunkError) {
      const lastReload = parseInt(sessionStorage.getItem('chunk_boundary_last_reload') ||'0', 10);
      const now = Date.now();
      if (now - lastReload > 15000) {
        sessionStorage.setItem('chunk_boundary_last_reload', String(now));
        window.location.reload();
      }
    }
  }

  handleManualReload = () => {
    sessionStorage.removeItem('chunk_boundary_last_reload');
    sessionStorage.removeItem('last_stale_chunk_reload');
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
          <div className="bg-[#121216] border border-white/[0.1] rounded-[20px] p-6 sm:p-8 max-w-md w-full shadow-2xl text-center">
            <div className="w-14 h-14 bg-[#F59E0B]/15 border border-[#F59E0B]/40 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7 text-[#F59E0B]" />
            </div>

            <h2 className="text-lg font-semibold text-white mb-2">
              Pembaruan Sistem Tersedia
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mb-6 leading-relaxed">
              Versi terbaru aplikasi BPJS Ketenagakerjaan telah diperbarui di server. Silakan muat ulang halaman untuk mendapatkan modul terbaru.
            </p>

            <button
              type="button"
              onClick={this.handleManualReload}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-semibold rounded-xl transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Perbarui Halaman Sekarang</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ChunkErrorBoundary;
