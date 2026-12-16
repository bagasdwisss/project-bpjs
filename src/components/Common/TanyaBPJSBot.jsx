import React, { useState, useRef, useEffect, useContext, useMemo } from 'react';
import {
  Bot, X, Send, Sparkles, Cpu, RotateCcw, Copy, Check, Loader2
} from 'lucide-react';
import api from '../../services/api';
import { AuthContext } from '../../context/AuthContext';

const ROLE_QUICK_PROMPTS = {
  Administrator: [
    'Ringkasan sistem, anomali & reissue hari ini',
    'Jadwal kerja, hari libur & lokasi geofence',
    'Target penilaian & profil penandatangan',
    'Hitung iuran BPU 3 program upah 3 juta 6 bulan'
  ],
  Koordinator: [
    'Ringkasan anak didik & pending approval',
    'Cek status peserta PES001',
    'Target penilaian & standar kelulusan',
    'Hitung iuran BPU 2 program 6 bulan'
  ],
  Peserta: [
    'Cek absensi & progres saya bulan ini',
    'Hitung iuran BPU 3 program upah 3 juta 6 bulan',
    'Cek status izin & sertifikat saya',
    'Jadwal jam masuk, libur & lokasi geofence'
  ]
};

/**
 * Safe inline formatter (**bold**, *italic*, `code`) without dangerouslySetInnerHTML
 */
function renderInlineSegments(text) {
  const tokens = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={i} className="font-semibold text-white">{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code key={i} className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#8B5CF6]/30 font-mono text-[11px] font-medium text-[#A78BFA] tabular-nums">
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={i} className="italic text-[#A1A1AA]">{tok.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function renderFormattedText(text) {
  const lines = String(text || '').split(/\r?\n/);
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <h5 key={idx} className="font-semibold text-[12px] text-[#A78BFA] pt-0.5">
              {renderInlineSegments(headingMatch[1])}
            </h5>
          );
        }

        const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-md bg-[#8B5CF6]/20 border border-[#8B5CF6]/35 text-[10px] font-semibold text-[#A78BFA] shrink-0 mt-0.5 tabular-nums">
                {numMatch[1]}
              </span>
              <span className="leading-relaxed text-[#E4E4E7]">{renderInlineSegments(numMatch[2])}</span>
            </div>
          );
        }

        const bulletMatch = trimmed.match(/^(?:•|-|\*)\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="text-[#10B981] font-bold leading-relaxed shrink-0">•</span>
              <span className="leading-relaxed text-[#E4E4E7]">{renderInlineSegments(bulletMatch[1])}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed text-[#E4E4E7]">
            {renderInlineSegments(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

const TanyaBPJSBot = () => {
  const { user } = useContext(AuthContext);

  const roleGroup = useMemo(() => {
    const r = String(user?.role || user?.role_name || '').toLowerCase();
    if (user?.role_id === 3 || r.includes('admin')) return 'Administrator';
    if (user?.role_id === 2 || r.includes('koordinator') || r.includes('coordinator')) return 'Koordinator';
    return 'Peserta';
  }, [user]);

  const initialGreeting = useMemo(() => ({
    sender: 'ai',
    text:
      `Halo **${user?.full_name?.split(' ')[0] || 'Sobat BPJSTK'}**! Saya **BPJSTK Smart Agent** (${roleGroup}).\n` +
      `Saya terhubung ke database live sistem dan dapat membantu:\n` +
      `• Menganalisis regulasi **5 Program BPJSTK** (JKK, JKM, JHT, JP, JKP)\n` +
      `• Menghitung simulasi iuran **BPU** dari tarif aktif\n` +
      `• Mengecek data live **presensi, progres, izin, jadwal, & sertifikat**`,
    topic: 'Agent Siap Membantu'
  }), [user?.full_name, roleGroup]);

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([initialGreeting]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [hasModalOpen, setHasModalOpen] = useState(false);
  const messagesEndRef = useRef(null);

  const quickPrompts = ROLE_QUICK_PROMPTS[roleGroup] || ROLE_QUICK_PROMPTS.Peserta;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleSendRef = useRef(null);

  // Allow AI Spotlight Cards anywhere in the app to launch Tanya BPJSTK AI
  useEffect(() => {
    const handleOpenAi = (e) => {
      setIsOpen(true);
      const prefill = e?.detail?.prompt;
      if (prefill && typeof prefill === 'string') {
        setTimeout(() => {
          handleSendRef.current?.(prefill);
        }, 120);
      }
    };
    window.addEventListener('open-bpjstk-ai', handleOpenAi);
    return () => window.removeEventListener('open-bpjstk-ai', handleOpenAi);
  }, []);

  // Auto-hide launcher when any dialog or modal is open in the application
  useEffect(() => {
    const checkModal = () => {
      if (typeof document === 'undefined') return;
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      let otherModalOpen = false;
      dialogs.forEach((d) => {
        const label = d.getAttribute('aria-label') || '';
        if (label !== 'BPJSTK Smart Agent' && label !== 'Tanya BPJSTK AI') {
          otherModalOpen = true;
        }
      });
      if (document.body.classList.contains('modal-open') || document.body.style.overflow === 'hidden') {
        otherModalOpen = true;
      }
      setHasModalOpen(otherModalOpen);
    };

    checkModal();
    const observer = new MutationObserver(checkModal);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    });
    return () => observer.disconnect();
  }, []);

  const handleSend = async (questionToSend) => {
    const q = (questionToSend || inputQuestion).trim();
    if (!q || isLoading) return;

    const historySnapshot = messages.slice(-6).map((m) => ({
      sender: m.sender,
      text: m.text
    }));

    const userMsg = { sender: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);
    setInputQuestion('');
    setIsLoading(true);

    try {
      const res = await api.post('/ai/ask', {
        question: q,
        history: historySnapshot
      });
      if (res.data?.success) {
        const d = res.data.data;
        setMessages((prev) => [
          ...prev,
          {
            sender: 'ai',
            text: d.answer,
            topic: d.topic,
            engine: d.engine,
            model: d.model,
            toolsUsed: Array.isArray(d.toolsUsed) ? d.toolsUsed : []
          }
        ]);
      } else {
        throw new Error(res.data?.message || 'Gagal memproses jawaban');
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'Maaf, terjadi kendala saat menghubungi BPJSTK Agent. Untuk BPU 2 program (JKK+JKM) iuran minimal Rp 16.800/bulan dengan santunan kematian Rp 42.000.000.',
          topic: 'Offline Fallback'
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };
  handleSendRef.current = handleSend;

  const handleResetChat = () => {
    setMessages([initialGreeting]);
    setInputQuestion('');
  };

  const handleCopyAnswer = async (text, idx) => {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  return (
    <>
      {/* AI Electric Violet Floating Launcher Button (Auto-hidden when any modal is open) */}
      {!isOpen && !hasModalOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          style={{
            background: 'linear-gradient(135deg, #A78BFA 0%, #7C3AED 100%)',
            boxShadow: '0 0 24px rgba(139, 92, 246, 0.45), 0 8px 20px rgba(0, 0, 0, 0.4)'
          }}
          className="fixed bottom-5 right-5 z-40 flex items-center space-x-2.5 px-4 py-2.5 text-white border border-white/25 rounded-full hover:-translate-y-0.5 hover:brightness-110 font-semibold text-xs transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 "
          title="Tanya BPJSTK Smart Agent (Tool-Calling AI)"
        >
          <div className="w-6 h-6 rounded-full bg-[#09090B]/35 border border-white/25 flex items-center justify-center shrink-0">
            <Bot className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="hidden sm:inline font-semibold tracking-tight">Tanya BPJSTK AI</span>
          <span className="w-2 h-2 rounded-full bg-[#9AE636] shadow-[0_0_8px_rgba(154,230,54,0.9)] animate-pulse shrink-0"></span>
        </button>
      )}

      {/* Neo-Dark Obsidian Chat Window Panel */}
      {isOpen && (
        <div
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 w-auto sm:w-[440px] h-[min(590px,calc(100dvh-1.5rem))] max-h-[88dvh] bg-[#121216] border border-white/[0.12] rounded-[20px] shadow-[0_24px_60px_rgba(0,0,0,0.75),0_0_32px_rgba(139,92,246,0.2)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-200"
          role="dialog"
          aria-label="BPJSTK Smart Agent"
        >
          {/* AI Violet Gradient Header */}
          <div
            style={{ background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)' }}
            className="p-3.5 border-b border-white/[0.12] flex items-center justify-between gap-2 "
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#09090B]/35 border border-white/25 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5 flex-wrap">
                  <h4 className="font-semibold text-sm text-white">Tanya BPJSTK AI</h4>
                  <span className="inline-flex items-center gap-1 bg-[#09090B]/35 text-[#9AE636] text-[10px] font-semibold px-1.5 py-0.5 rounded-full border border-white/20">
                    <Cpu className="w-2.5 h-2.5" />
                    Agent Aktif
                  </span>
                </div>
                <p className="text-[11px] text-white/80 font-normal truncate">
                  Multi-Tool Agent • Regulasi &amp; Data Live DB
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Mulai percakapan baru"
                aria-label="Reset percakapan"
                className="p-2 rounded-lg border border-white/20 bg-[#09090B]/25 hover:bg-[#09090B]/45 text-white cursor-pointer touch-target transition-colors "
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup asisten"
                aria-label="Tutup asisten"
                className="p-2 rounded-lg border border-white/20 bg-[#09090B]/25 hover:bg-[#E85432] text-white cursor-pointer touch-target transition-colors "
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Role-Aware Quick Prompts Bar */}
          <div className="shrink-0 p-2.5 bg-[#09090B] border-b border-white/[0.08] overflow-x-auto no-scrollbar flex gap-2">
            {quickPrompts.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSend(prompt)}
                disabled={isLoading}
                className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full bg-[#18181D] hover:bg-[#8B5CF6]/20 border border-white/[0.08] hover:border-[#8B5CF6]/45 text-[11px] font-medium text-[#A1A1AA] hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-[#A78BFA] shrink-0" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 min-h-0 p-4 overflow-y-auto overscroll-contain space-y-3.5 bg-[#09090B]">
            {messages.map((msg, index) => (
              <div
                key={index}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl p-3.5 text-xs ${
                    msg.sender === 'user'
                      ? 'bg-[#8B5CF6] text-white font-medium rounded-br-xs '
                      : 'bg-[#18181D] border border-white/[0.08] text-[#E4E4E7] rounded-bl-xs'
                  }`}
                >
                  {msg.sender === 'user' ? (
                    <p className="leading-relaxed whitespace-pre-line text-white">{msg.text}</p>
                  ) : (
                    renderFormattedText(msg.text)
                  )}

                  {/* Copy Answer Bar */}
                  {msg.sender === 'ai' && index > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#63636E] truncate">
                        {msg.topic || 'BPJSTK Smart Agent'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyAnswer(msg.text, index)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
                        title="Salin jawaban"
                      >
                        {copiedIdx === index ? (
                          <>
                            <Check className="w-3 h-3 text-[#10B981]" />
                            <span className="text-[#10B981]">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center space-x-2 text-xs text-[#A78BFA] p-2.5 bg-[#18181D] rounded-xl border border-[#8B5CF6]/35 w-fit">
                <Bot className="w-4 h-4 animate-spin text-[#A78BFA]" />
                <span className="font-medium">Agent sedang memanggil tool &amp; menganalisis data...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="shrink-0 p-3 bg-[#121216] border-t border-white/[0.08] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputQuestion}
              onChange={(e) => setInputQuestion(e.target.value)}
              placeholder="Tanyakan regulasi, hitung BPU, atau cek status data..."
              className="flex-1 min-w-0 bg-[#18181D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs font-normal text-white placeholder-[#63636E] focus:outline-none focus:border-[#8B5CF6] transition-colors"
            />
            <button
              type="submit"
              disabled={isLoading || !inputQuestion.trim()}
              aria-label="Kirim pertanyaan"
              className="p-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition-all shrink-0 cursor-pointer"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default TanyaBPJSBot;
