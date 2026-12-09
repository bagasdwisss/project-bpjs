// src/components/Participant/Forum.jsx
import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { CardSkeleton, ChatSkeleton } from '../Common/Skeleton';
import { 
  MessageSquare, Search, Plus, Pin, Users, Eye, 
  Send, Clock, User, ArrowLeft, CheckCircle, X
} from 'lucide-react';

const ParticipantForum = () => {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [replyContent, setReplyContent] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadTopics = async () => {
    try {
      setLoading(true);
      const res = await api.get('/forum/topics');
      if (res.data.success) {
        setTopics(res.data.data);
      }
    } catch (err) {
      console.error('Error loading forum topics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTopics();
  }, []);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateModal]);

  const handleOpenTopic = async (topic) => {
    setSelectedTopic(topic);
    try {
      setLoadingMessages(true);
      const res = await api.get(`/forum/topics/${topic.topic_id}/messages`);
      if (res.data.success) {
        setMessages(res.data.data);
      }
    } catch (err) {
      console.error('Error loading topic messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) return;
    try {
      await api.post('/forum/topics', {
        topic_name: newTopicTitle,
        description: newTopicDesc
      });
      setNewTopicTitle('');
      setNewTopicDesc('');
      setShowCreateModal(false);
      loadTopics();
      toast.success('Topik forum berhasil dibuat!');
    } catch (err) {
      toast.error('Gagal membuat topik: ' + err.message);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyContent.trim() || !selectedTopic) return;
    try {
      const res = await api.post(`/forum/topics/${selectedTopic.topic_id}/messages`, {
        message_content: replyContent
      });
      if (res.data.success) {
        setMessages([...messages, res.data.data]);
        setReplyContent('');
        toast.success('Pesan balasan terkirim!');
      }
    } catch (err) {
      toast.error('Gagal mengirim pesan: ' + err.message);
    }
  };

  const filteredTopics = topics.filter(t => 
    (t.topic_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Forum Diskusi &amp; Tanya Jawab
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Ruang interaksi peserta magang dan koordinator untuk konsultasi tugas, sosialisasi, dan kendala lapangan
            </p>
          </div>
          {!selectedTopic && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-sm transition-colors shrink-0 hover:text-[#09090B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Ajukan Topik Baru</span>
            </button>
          )}
        </div>

        {selectedTopic ? (
          /* Topic Thread Detail View */
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden flex flex-col h-[70dvh] min-h-[420px]">
            <div className="shrink-0 p-3.5 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#18181D]">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setSelectedTopic(null)}
                  aria-label="Kembali ke daftar topik"
                  className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold text-sm sm:text-base text-white truncate">{selectedTopic.topic_name}</h2>
                  <p className="text-xs text-[#A1A1AA] truncate">{selectedTopic.description || 'Diskusi topik peserta'}</p>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-[#121216] border border-white/[0.08] text-white px-2.5 py-1 rounded-full shrink-0 tabular-nums">
                {messages.length} Pesan
              </span>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 min-h-0 p-3.5 sm:p-6 overflow-y-auto space-y-4 bg-[#09090B]/50 overscroll-contain">
              {loadingMessages ? (
                <ChatSkeleton items={4} />
              ) : messages.length === 0 ? (
                <div className="text-center py-16 text-[#A1A1AA] text-xs">
                  Belum ada pesan pada topik ini. Mulai percakapan pertama Anda sekarang!
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.user_id === user?.user_id;
                  return (
                    <div key={msg.message_id} className={`flex gap-2.5 sm:gap-3 ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {!isMe && (
                        <div className="w-8 h-8 rounded-full bg-[#E85432]/15 border border-[#E85432]/30 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                          {msg.author_name ? msg.author_name.charAt(0) : 'U'}
                        </div>
                      )}
                      <div className={`max-w-[85%] sm:max-w-md lg:max-w-lg min-w-0 rounded-[20px] p-3.5 sm:p-4 space-y-1 shadow-sm ${
                        isMe 
                          ? 'bg-[#008F4C]/25 border border-[#10B981]/40 text-white rounded-tr-none' 
                          : 'bg-[#18181D] text-white border border-white/[0.08] rounded-tl-none'
                      }`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-80">
                          <span className="font-bold truncate">{msg.author_name} ({msg.author_role || 'Peserta'})</span>
                          <span className="shrink-0 tabular-nums">{new Date(msg.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB</span>
                        </div>
                        <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{msg.message_content}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Reply Input Box */}
            <form onSubmit={handleSendReply} className="shrink-0 p-3 sm:p-4 border-t border-white/[0.08] flex gap-2.5 bg-[#121216]">
              <input
                type="text"
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder="Ketik tanggapan atau solusi Anda..."
                className="flex-1 min-w-0 px-4 py-2.5 text-xs sm:text-sm bg-[#18181D] text-white placeholder-[#63636E] border border-white/[0.08] rounded-full focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold shadow-sm transition-colors shrink-0 hover:text-[#09090B] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Kirim Balasan</span>
              </button>
            </form>
          </div>
        ) : (
          /* Topics Grid View */
          <div className="space-y-4">
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 shadow-sm flex items-center">
              <div className="w-6 h-6 rounded-full bg-[#E85432]/15 flex items-center justify-center shrink-0 text-white mr-2.5">
                <Search className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                placeholder="Cari topik diskusi, pertanyaan, atau pembahasan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-w-0 text-xs sm:text-sm bg-transparent outline-none text-white placeholder-[#63636E]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {loading ? (
                <>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <CardSkeleton key={i} />
                  ))}
                </>
              ) : filteredTopics.length === 0 ? (
                <div className="col-span-full text-center py-12 bg-[#121216] rounded-[20px] border border-white/[0.08] text-[#A1A1AA] text-xs">
                  Belum ada topik diskusi yang dimulai.
                </div>
              ) : (
                filteredTopics.map((topic) => (
                  <div
                    key={topic.topic_id}
                    onClick={() => handleOpenTopic(topic)}
                    className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] hover:border-white/[0.16] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-white break-words min-w-0">
                          {topic.topic_name}
                        </h3>
                        {topic.is_sticky && (
                          <span className="p-1.5 bg-[#F59E0B]/15 text-[#F59E0B] rounded-lg shrink-0">
                            <Pin className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-1.5 line-clamp-2">{topic.description || 'Tidak ada deskripsi.'}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#63636E] mt-4 pt-3 border-t border-white/[0.08]">
                      <span className="flex items-center gap-1.5 font-medium min-w-0 truncate">
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{topic.author || 'Peserta'}</span>
                      </span>
                      <span className="flex items-center gap-1 font-bold text-white bg-[#18181D] border border-white/[0.08] px-2.5 py-0.5 rounded-full text-[10px] shrink-0 tabular-nums">
                        <MessageSquare className="w-3 h-3 text-white shrink-0" /> {topic.replies || 0} Tanggapan
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Create Topic Modal (Portaled) */}
        {showCreateModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Mulai Topik Diskusi Baru"
            onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <h3 className="text-base font-bold text-white truncate">Mulai Topik Diskusi Baru</h3>
                <button 
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateTopic} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5">
                      Judul Topik / Pertanyaan
                    </label>
                    <input
                      type="text"
                      required
                      value={newTopicTitle}
                      onChange={(e) => setNewTopicTitle(e.target.value)}
                      placeholder="Contoh: Kendala verifikasi NIK pekerja informal"
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5">
                      Detail Pembahasan
                    </label>
                    <textarea
                      rows={4}
                      value={newTopicDesc}
                      onChange={(e) => setNewTopicDesc(e.target.value)}
                      placeholder="Jelaskan pertanyaan atau kendala Anda secara lengkap..."
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
                    />
                  </div>
                </div>
                <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-white bg-[#121216] border border-white/[0.08] rounded-full hover:bg-[#1E1E24] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold shadow-sm hover:text-[#09090B] cursor-pointer"
                  >
                    Terbitkan Topik
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      </div>
    </Layout>
  );
};

export default ParticipantForum;