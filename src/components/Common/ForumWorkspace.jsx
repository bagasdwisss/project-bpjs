// src/components/Common/ForumWorkspace.jsx
// Shared dynamic Forum Diskusi workspace for Peserta, Koordinator, and Administrator
import React, { useState, useEffect, useContext, useRef, useCallback, useMemo } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Modal from './Modal';
import { ChatSkeleton } from './Skeleton';
import { ForumTopicCardsSkeleton } from './PageSkeletons';
import {
  MessageSquare, Search, Plus, Pin, Send, Clock, User,
  ArrowLeft, Trash2, RefreshCw, ShieldCheck, Loader2
} from 'lucide-react';

const ForumWorkspace = ({ subtitle }) => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();

  const roleLower = String(user?.role || '').toLowerCase();
  const isModerator =
    roleLower.includes('koordinator') ||
    roleLower.includes('coordinator') ||
    roleLower.includes('admin') ||
    user?.role_id === 2 ||
    user?.role_id === 3;

  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [deletingTopicId, setDeletingTopicId] = useState(null);
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [pinningTopicId, setPinningTopicId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState('all'); // 'all' | 'pinned' | 'mine'
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [newTopicPinned, setNewTopicPinned] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const messagesEndRef = useRef(null);

  const loadTopics = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get('/forum/topics', { skipCache: true });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setTopics(res.data.data);
      }
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.message || 'Gagal memuat daftar topik forum.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  const fetchMessages = useCallback(async (topicId, silent = false) => {
    try {
      if (!silent) setLoadingMessages(true);
      const res = await api.get(`/forum/topics/${topicId}/messages`, { skipCache: true });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setMessages(res.data.data);
      }
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.message || 'Gagal memuat pesan topik.');
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, [toast]);

  // Auto-refresh active thread every 12s so replies appear live without reloading page
  useEffect(() => {
    if (!selectedTopic?.topic_id) return undefined;
    const timer = setInterval(() => {
      fetchMessages(selectedTopic.topic_id, true);
    }, 12000);
    return () => clearInterval(timer);
  }, [selectedTopic?.topic_id, fetchMessages]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length]);

  const handleOpenTopic = (topic) => {
    setSelectedTopic(topic);
    fetchMessages(topic.topic_id, false);
  };

  const handleCloseTopic = () => {
    setSelectedTopic(null);
    loadTopics(true);
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    if (creatingTopic) return;
    if (!newTopicTitle.trim()) return;
    setCreatingTopic(true);
    try {
      const res = await api.post('/forum/topics', {
        topic_name: newTopicTitle.trim(),
        description: newTopicDesc.trim(),
        is_sticky: isModerator ? newTopicPinned : false
      });
      if (res.data?.success) {
        setNewTopicTitle('');
        setNewTopicDesc('');
        setNewTopicPinned(false);
        setShowCreateModal(false);
        toast.success('Topik forum berhasil dibuat!');
        await loadTopics(true);
        if (res.data.data?.topic_id) {
          handleOpenTopic(res.data.data);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal membuat topik forum.');
    } finally {
      setCreatingTopic(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyContent.trim() || !selectedTopic || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await api.post(`/forum/topics/${selectedTopic.topic_id}/messages`, {
        message_content: replyContent.trim()
      });
      if (res.data?.success) {
        setMessages((prev) => [...prev, res.data.data]);
        setTopics((prev) =>
          prev.map((t) =>
            t.topic_id === selectedTopic.topic_id
              ? { ...t, replies: (Number(t.replies) || 0) + 1, last_activity: res.data.data.created_at }
              : t
          )
        );
        setReplyContent('');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengirim balasan.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleTogglePin = async (topic, e) => {
    if (e) e.stopPropagation();
    if (pinningTopicId) return;
    setPinningTopicId(topic.topic_id);
    try {
      const res = await api.put(`/forum/topics/${topic.topic_id}/pin`, {
        is_sticky: !topic.is_sticky
      });
      if (res.data?.success) {
        toast.success(res.data.message);
        if (selectedTopic?.topic_id === topic.topic_id) {
          setSelectedTopic((prev) => ({ ...prev, is_sticky: !topic.is_sticky }));
        }
        await loadTopics(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengubah sematan topik.');
    } finally {
      setPinningTopicId(null);
    }
  };

  const handleDeleteTopic = async (topic, e) => {
    if (e) e.stopPropagation();
    if (deletingTopicId) return;
    const ok = await confirm({
      title: 'Hapus Topik Diskusi',
      message: `Hapus topik "${topic.topic_name}" beserta seluruh balasan di dalamnya?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingTopicId(topic.topic_id);
      await api.delete(`/forum/topics/${topic.topic_id}`);
      toast.success('Topik diskusi dihapus.');
      if (selectedTopic?.topic_id === topic.topic_id) {
        setSelectedTopic(null);
      }
      await loadTopics(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus topik.');
    } finally {
      setDeletingTopicId(null);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (deletingMessageId) return;
    const ok = await confirm({
      title: 'Hapus Pesan',
      message: 'Hapus pesan ini dari riwayat diskusi?',
      confirmText: 'Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingMessageId(msg.message_id);
      await api.delete(`/forum/messages/${msg.message_id}`);
      setMessages((prev) => prev.filter((m) => m.message_id !== msg.message_id));
      toast.success('Pesan dihapus.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus pesan.');
    } finally {
      setDeletingMessageId(null);
    }
  };

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      const matchSearch =
        !q ||
        (t.topic_name || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.author || '').toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (topicFilter === 'pinned') return Boolean(t.is_sticky);
      if (topicFilter === 'mine') return Number(t.created_by) === Number(user?.user_id);
      return true;
    });
  }, [topics, searchQuery, topicFilter, user?.user_id]);

  const formatTimeId = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    }) + ' WIB';
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0 pb-6">
        {/* Header */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase mb-2">
              <MessageSquare className="w-3 h-3" />
              <span>Forum Diskusi Real-Time</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Forum Diskusi &amp; Tanya Jawab
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              {subtitle || 'Ruang diskusi dinamis antara peserta magang dan koordinator pembimbing BPJSTK.'}
            </p>
          </div>
          {!selectedTopic && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadTopics(false)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center justify-center gap-2 bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-sm transition-colors shrink-0 hover:text-[#09090B] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{isModerator ? 'Buat Topik Baru' : 'Ajukan Topik Baru'}</span>
              </button>
            </div>
          )}
        </div>

        {selectedTopic ? (
          /* Topic Thread Detail View */
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden flex flex-col h-[72dvh] min-h-[440px]">
            <div className="shrink-0 p-3.5 sm:p-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#18181D]">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={handleCloseTopic}
                  aria-label="Kembali ke daftar topik"
                  className="w-9 h-9 rounded-full bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-sm sm:text-base text-white truncate">{selectedTopic.topic_name}</h2>
                    {selectedTopic.is_sticky && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 text-[10px] font-bold shrink-0">
                        <Pin className="w-2.5 h-2.5" />
                        Disematkan
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A1AA] truncate">
                    Dibuat oleh {selectedTopic.author || 'Pengguna'} ({selectedTopic.author_role || 'Peserta'}) • {selectedTopic.description || 'Diskusi topik'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={loadingMessages}
                  onClick={() => { if (!loadingMessages) fetchMessages(selectedTopic.topic_id, false); }}
                  title="Muat ulang pesan"
                  className="w-8 h-8 rounded-full bg-[#121216] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMessages ? 'animate-spin' : ''}`} />
                </button>
                {isModerator && (
                  <button
                    type="button"
                    disabled={pinningTopicId === selectedTopic.topic_id}
                    onClick={(e) => handleTogglePin(selectedTopic, e)}
                    title={selectedTopic.is_sticky ? 'Lepas Sematan' : 'Sematkan Topik'}
                    className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      selectedTopic.is_sticky
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#F59E0B]'
                        : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {pinningTopicId === selectedTopic.topic_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                {(isModerator || Number(selectedTopic.created_by) === Number(user?.user_id)) && (
                  <button
                    type="button"
                    disabled={deletingTopicId === selectedTopic.topic_id}
                    onClick={(e) => handleDeleteTopic(selectedTopic, e)}
                    title="Hapus Topik"
                    className="w-8 h-8 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {deletingTopicId === selectedTopic.topic_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                <span className="text-[10px] font-bold bg-[#121216] border border-white/[0.08] text-white px-2.5 py-1 rounded-full shrink-0 tabular-nums">
                  {messages.length} Pesan
                </span>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 min-h-0 p-3.5 sm:p-6 overflow-y-auto space-y-4 bg-[#09090B]/50 overscroll-contain">
              {loadingMessages ? (
                <ChatSkeleton items={4} />
              ) : messages.length === 0 ? (
                <div className="text-center py-16 text-[#A1A1AA] text-xs">
                  Belum ada pesan pada topik ini. Mulai percakapan pertama sekarang!
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = Number(msg.user_id) === Number(user?.user_id);
                  const canDelMsg = isModerator || isMe;
                  const isCoordRole = String(msg.author_role || '').toLowerCase().includes('koordinator') || String(msg.author_role || '').toLowerCase().includes('admin');

                  return (
                    <div key={msg.message_id} className={`flex gap-2.5 sm:gap-3 ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {!isMe && (
                        <div className={`w-8 h-8 rounded-full border flex items-center justify-center font-bold text-xs shadow-sm shrink-0 ${
                          isCoordRole
                            ? 'bg-[#8B5CF6]/20 border-[#8B5CF6]/40 text-[#A78BFA]'
                            : 'bg-[#10B981]/15 border-[#10B981]/30 text-emerald-300'
                        }`}>
                          {msg.author_name ? msg.author_name.charAt(0).toUpperCase() : 'U'}
                        </div>
                      )}
                      <div className={`group max-w-[85%] sm:max-w-md lg:max-w-lg min-w-0 rounded-[20px] p-3.5 sm:p-4 space-y-1.5 shadow-sm ${
                        isMe
                          ? 'bg-[#008F4C]/25 border border-[#10B981]/40 text-white rounded-tr-none'
                          : 'bg-[#18181D] text-white border border-white/[0.08] rounded-tl-none'
                      }`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <span className="font-bold flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{msg.author_name}</span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${
                              isCoordRole ? 'bg-[#8B5CF6]/25 text-[#C4B5FD]' : 'bg-white/[0.08] text-[#D4D4D8]'
                            }`}>
                              {msg.author_role || 'Peserta'}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[#A1A1AA] tabular-nums">{formatTimeId(msg.created_at)}</span>
                            {canDelMsg && (
                              <button
                                type="button"
                                disabled={deletingMessageId === msg.message_id}
                                onClick={() => handleDeleteMessage(msg)}
                                title="Hapus pesan"
                                className="text-[#71717A] hover:text-rose-300 cursor-pointer p-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {deletingMessageId === msg.message_id ? (
                                  <Loader2 className="w-3 h-3 animate-spin text-rose-300" />
                                ) : (
                                  <Trash2 className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {msg.message_content}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply Input Box */}
            <form onSubmit={handleSendReply} className="shrink-0 p-3 sm:p-4 border-t border-white/[0.08] flex gap-2.5 bg-[#121216]">
              <input
                type="text"
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder={isModerator ? 'Ketik arahan atau jawaban Anda...' : 'Ketik tanggapan atau pertanyaan Anda...'}
                className="flex-1 min-w-0 px-4 py-2.5 text-xs sm:text-sm bg-[#18181D] text-white placeholder-[#63636E] border border-white/[0.08] rounded-full focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
              />
              <button
                type="submit"
                disabled={sendingReply || !replyContent.trim()}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold shadow-sm transition-colors shrink-0 hover:text-[#09090B] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {sendingReply ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Send className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">{sendingReply ? 'Mengirim...' : 'Kirim Balasan'}</span>
              </button>
            </form>
          </div>
        ) : (
          /* Topics Grid View */
          <div className="space-y-4">
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 shadow-sm flex flex-col md:flex-row gap-3 md:items-center justify-between">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari judul topik, deskripsi, atau pembuat diskusi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs sm:text-sm text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 shrink-0">
                {[
                  { id: 'all', label: `Semua (${topics.length})` },
                  { id: 'pinned', label: `Disematkan (${topics.filter((t) => t.is_sticky).length})` },
                  { id: 'mine', label: 'Topik Saya' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTopicFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      topicFilter === tab.id
                        ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {loading ? (
                <ForumTopicCardsSkeleton count={6} />
              ) : filteredTopics.length === 0 ? (
                <div className="col-span-full text-center py-12 bg-[#121216] rounded-[20px] border border-white/[0.08] text-[#A1A1AA] text-xs">
                  Belum ada topik diskusi yang sesuai filter. Klik tombol di atas untuk memulai diskusi baru.
                </div>
              ) : (
                filteredTopics.map((topic) => {
                  const canDel = isModerator || Number(topic.created_by) === Number(user?.user_id);
                  return (
                    <div
                      key={topic.topic_id}
                      onClick={() => handleOpenTopic(topic)}
                      className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] hover:border-white/[0.16] hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between min-w-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-sm sm:text-base text-white break-words min-w-0">
                            {topic.topic_name}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0">
                            {isModerator && (
                              <button
                                type="button"
                                disabled={pinningTopicId === topic.topic_id}
                                onClick={(e) => handleTogglePin(topic, e)}
                                title={topic.is_sticky ? 'Lepas Sematan' : 'Sematkan Topik'}
                                className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                  topic.is_sticky
                                    ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                                    : 'bg-[#18181D] text-[#71717A] border-white/[0.06] hover:text-white'
                                }`}
                              >
                                {pinningTopicId === topic.topic_id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Pin className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            {!isModerator && topic.is_sticky && (
                              <span className="p-1.5 bg-[#F59E0B]/15 text-[#F59E0B] rounded-lg">
                                <Pin className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {canDel && (
                              <button
                                type="button"
                                disabled={deletingTopicId === topic.topic_id}
                                onClick={(e) => handleDeleteTopic(topic, e)}
                                title="Hapus Topik"
                                className="p-1.5 rounded-lg bg-[#18181D] border border-white/[0.06] text-[#71717A] hover:text-rose-300 hover:border-rose-500/30 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {deletingTopicId === topic.topic_id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#A1A1AA] mt-2 line-clamp-2 leading-relaxed">
                          {topic.description || 'Klik untuk membuka percakapan diskusi.'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA] mt-4 pt-3 border-t border-white/[0.08]">
                        <span className="flex items-center gap-1.5 font-medium min-w-0 truncate">
                          <User className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                          <span className="truncate">{topic.author || 'Pengguna'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#18181D] border border-white/[0.06] text-[11px] font-bold text-white shrink-0 tabular-nums">
                          <MessageSquare className="w-3 h-3 text-emerald-400" />
                          {topic.replies || 0}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Topic Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Mulai Topik Diskusi Baru"
        subtitle="Diskusi dapat dibaca dan dibalas langsung oleh peserta magang serta koordinator."
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2.5 rounded-full bg-[#121216] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="forum-create-topic-form"
              disabled={creatingTopic || !newTopicTitle.trim()}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {creatingTopic && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              <span>{creatingTopic ? 'Menerbitkan...' : 'Terbitkan Topik'}</span>
            </button>
          </>
        }
      >
        <form id="forum-create-topic-form" onSubmit={handleCreateTopic} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Judul Topik *</label>
            <input
              type="text"
              required
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              placeholder="Contoh: Kendala Verifikasi Bukti Pembayaran BPU di Lapangan"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Pesan Pembuka / Penjelasan</label>
            <textarea
              rows={4}
              value={newTopicDesc}
              onChange={(e) => setNewTopicDesc(e.target.value)}
              placeholder="Tuliskan pertanyaan, pengalaman lapangan, atau arahan awal agar diskusi lebih terarah..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>
          {isModerator && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#18181D] border border-white/[0.08] cursor-pointer">
              <input
                type="checkbox"
                checked={newTopicPinned}
                onChange={(e) => setNewTopicPinned(e.target.checked)}
                className="accent-emerald-500 w-4 h-4 rounded"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">Sematkan di Urutan Teratas (Pin)</p>
                <p className="text-[11px] text-[#A1A1AA]">Topik penting dari Koordinator/Admin akan selalu muncul paling atas.</p>
              </div>
            </label>
          )}
        </form>
      </Modal>
    </Layout>
  );
};

export default ForumWorkspace;
