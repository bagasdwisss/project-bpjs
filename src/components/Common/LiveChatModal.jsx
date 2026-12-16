// src/components/Common/LiveChatModal.jsx
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  MessageSquare, 
  X, 
  Send, 
  User, 
  Clock, 
  Sparkles, 
  ArrowLeft, 
  ShieldCheck, 
  GraduationCap, 
  UserCheck,
  Loader2 
} from 'lucide-react';
import api from '../../services/api';
import authService from '../../services/authService';
import { ListSkeleton, ChatSkeleton } from './Skeleton';

const LiveChatModal = ({ isOpen, onClose, defaultRecipientId = null }) => {
  const [contacts, setContacts] = useState([]);
  const [activeContact, setActiveContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [showMobileChat, setShowMobileChat] = useState(false);
  
  const messagesEndRef = useRef(null);
  const pollIntervalRef = useRef(null);

  const currentUser = authService.getCurrentUser() || {};

  // Fetch contacts
  const fetchContacts = async () => {
    try {
      const res = await api.get('/messages/contacts', { skipCache: true });
      if (res.data?.success) {
        const contactList = res.data.data || [];
        setContacts(contactList);
        
        if (defaultRecipientId) {
          const found = contactList.find(c => c.user_id === Number(defaultRecipientId));
          if (found) {
            setActiveContact(found);
            setShowMobileChat(true);
          }
        } else if (!activeContact && contactList.length > 0 && window.innerWidth >= 640) {
          setActiveContact(contactList[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching chat contacts:', err);
    } finally {
      setLoadingContacts(false);
    }
  };

  // Fetch messages with active contact
  const fetchMessages = async (contactId, isBackground = false) => {
    if (!contactId) return;
    if (!isBackground) setLoadingMessages(true);
    try {
      const res = await api.get(`/messages/${contactId}`, { skipCache: true });
      if (res.data?.success) {
        setMessages(res.data.data || []);
        if (!isBackground) {
          window.dispatchEvent(new Event('notifications-updated'));
        }
      }
    } catch (err) {
      console.error('Error fetching messages:', err);
    } finally {
      if (!isBackground) setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchContacts();
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, defaultRecipientId]);

  useEffect(() => {
    if (!isOpen || !activeContact) {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      return;
    }

    fetchMessages(activeContact.user_id);

    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(() => {
      fetchMessages(activeContact.user_id, true);
    }, 3000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [isOpen, activeContact]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, messages]);

  if (!isOpen) return null;

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageInput.trim() || !activeContact || sending) return;

    const text = messageInput.trim();
    setSendError('');
    setSending(true);

    try {
      const res = await api.post('/messages', {
        receiver_id: activeContact.user_id,
        message_text: text
      });

      if (res.data?.success) {
        setMessageInput('');
        setMessages(prev => [...prev, res.data.data]);
        fetchContacts();
      } else {
        setSendError(res.data?.message || 'Gagal mengirim pesan.');
      }
    } catch (err) {
      console.error('Error sending message:', err);
      setSendError(err.response?.data?.message || 'Gagal mengirim pesan, coba lagi.');
    } finally {
      setSending(false);
    }
  };

  const getContactBadge = (contact) => {
    if (contact.role_name === 'Administrator') {
      return (
        <span className="text-[9px] bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/35 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
          <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
          Admin
        </span>
      );
    }
    if (currentUser.role === 'Koordinator' && contact.role_name === 'Peserta') {
      return (
        <span className="text-[9px] bg-[#10B981]/15 text-[#10B981] px-1.5 py-0.5 rounded border border-[#10B981]/30 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
          <GraduationCap className="w-2.5 h-2.5 shrink-0" />
          Anak Didik
        </span>
      );
    }
    if (currentUser.role === 'Peserta' && contact.role_name === 'Koordinator') {
      return (
        <span className="text-[9px] bg-[#8B5CF6]/15 text-[#A78BFA] px-1.5 py-0.5 rounded border border-[#8B5CF6]/30 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
          <UserCheck className="w-2.5 h-2.5 shrink-0" />
          Pembimbing
        </span>
      );
    }
    return (
      <span className="text-[9px] bg-[#1E1E24] px-1.5 py-0.5 rounded border border-white/[0.08] font-medium text-[#A1A1AA] shrink-0 whitespace-nowrap">
        {contact.role_name}
      </span>
    );
  };

  const modalNode = (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overflow-hidden overscroll-contain animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Chat Bimbingan BPJSTK"
    >
      <div className="bg-[#121216] text-white border border-white/[0.1] rounded-[20px] shadow-2xl w-full max-w-4xl h-[92dvh] sm:h-[620px] sm:max-h-[88dvh] flex flex-col overflow-hidden overscroll-contain">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 p-3.5 sm:p-4 border-b border-white/[0.08] bg-[#18181D]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#008F4C]/20 border border-[#10B981]/35 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-semibold text-sm sm:text-base text-white truncate">Chat Bimbingan BPJSTK</h3>
                <span className="hidden sm:inline bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0">Jalur Resmi</span>
              </div>
              <p className="text-[11px] sm:text-xs font-normal text-[#A1A1AA] truncate">
                {currentUser.role === 'Koordinator' 
                  ? 'Saluran khusus komunikasi dengan anak didik & admin'
                  : currentUser.role === 'Peserta'
                  ? 'Saluran konsultasi dengan koordinator pembimbing & admin'
                  : 'Pusat bantuan & komunikasi seluruh pengguna'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup chat bimbingan"
            className="w-9 h-9 rounded-xl border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer shrink-0 touch-target"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Content Layout */}
        <div className="flex-1 flex min-h-0 bg-[#09090B] overflow-hidden">
          <div className={`w-full sm:w-64 md:w-72 shrink-0 min-h-0 border-r-0 sm:border-r border-white/[0.08] bg-[#121216] flex flex-col ${
            showMobileChat ? 'hidden sm:flex' : 'flex'
          }`}>
            <div className="shrink-0 p-3 border-b border-white/[0.08] bg-[#18181D] font-semibold text-xs uppercase tracking-wider text-[#A1A1AA] flex justify-between items-center gap-2">
              <span className="truncate">Kontak Terhubung</span>
              <span className="text-[10px] bg-[#1E1E24] text-white px-2 py-0.5 rounded-full border border-white/[0.08] font-semibold tabular-nums shrink-0">
                {contacts.length} Orang
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-white/[0.06]">
              {loadingContacts ? (
                <div className="p-2">
                  <ListSkeleton items={4} className="border-0 bg-transparent" />
                </div>
              ) : contacts.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#63636E] leading-relaxed">
                  Belum ada kontak yang tersedia untuk akun Anda.
                </div>
              ) : (
                contacts.map((contact) => {
                  const isSelected = activeContact?.user_id === contact.user_id;
                  return (
                    <button
                      type="button"
                      key={contact.user_id}
                      onClick={() => {
                        setActiveContact(contact);
                        setShowMobileChat(true);
                      }}
                      className={`w-full p-3 text-left transition-colors flex items-center space-x-2.5 cursor-pointer ${
                        isSelected ? 'bg-[#008F4C]/20 border-l-2 border-[#10B981]' : 'hover:bg-[#18181D]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#18181D] border border-white/[0.1] flex items-center justify-center font-semibold text-xs text-[#10B981] shrink-0">
                        {contact.full_name?.charAt(0) || 'U'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-semibold text-white truncate">{contact.full_name}</p>
                          {getContactBadge(contact)}
                        </div>
                        <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
                          {contact.last_message || 'Belum ada riwayat pesan'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className={`flex-1 flex flex-col min-w-0 min-h-0 bg-[#09090B] ${
            !showMobileChat ? 'hidden sm:flex' : 'flex'
          }`}>
            {activeContact ? (
              <>
                <div className="shrink-0 p-2.5 sm:p-3 bg-[#121216] border-b border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setShowMobileChat(false)}
                      className="sm:hidden p-1.5 rounded-lg border border-white/[0.1] bg-[#18181D] text-white shrink-0 touch-target cursor-pointer"
                      title="Kembali ke Kontak"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <div className="w-8 h-8 rounded-lg bg-[#008F4C]/20 border border-[#10B981]/35 flex items-center justify-center font-semibold text-xs text-[#10B981] shrink-0">
                      {activeContact.full_name?.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h4 className="font-semibold text-xs sm:text-sm text-white truncate">{activeContact.full_name}</h4>
                        {getContactBadge(activeContact)}
                      </div>
                      <p className="text-[10px] text-[#63636E] font-mono tabular-nums truncate">
                        {activeContact.unique_id || activeContact.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#10B981] font-medium bg-[#10B981]/10 px-2.5 py-1 rounded-full border border-[#10B981]/30 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
                    <span className="hidden sm:inline">Tersambung</span>
                  </div>
                </div>

                <div className="flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto overscroll-contain space-y-3">
                  {loadingMessages ? (
                    <ChatSkeleton items={4} />
                  ) : messages.length === 0 ? (
                    <div className="text-center py-12 space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-[#18181D] border border-white/[0.1] flex items-center justify-center mx-auto">
                        <Sparkles className="w-5 h-5 text-[#A78BFA]" />
                      </div>
                      <p className="text-xs font-semibold text-white">Mulai percakapan langsung</p>
                      <p className="text-[11px] text-[#A1A1AA] max-w-xs mx-auto">
                        Kirim pesan seputar bimbingan tugas, konsultasi kendala presensi, atau pengumuman bimbingan.
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const isMe = m.sender_id === currentUser.user_id;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[78%] p-3 rounded-2xl text-xs leading-relaxed ${
                              isMe
                                ? 'bg-[#008F4C] text-white font-medium rounded-br-xs '
                                : 'bg-[#18181D] border border-white/[0.08] text-[#E4E4E7] rounded-bl-xs'
                            }`}
                          >
                            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.message_text}</p>
                          </div>
                          <span className="text-[9px] text-[#63636E] mt-1 flex items-center gap-1 px-1 tabular-nums">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {sendError && (
                  <div className="shrink-0 px-3 py-1.5 bg-[#E85432]/15 border-t border-[#E85432]/35 text-[#FCA5A5] text-[11px] font-medium">
                    {sendError}
                  </div>
                )}
                <form
                  onSubmit={handleSendMessage}
                  className="shrink-0 p-2.5 sm:p-3 bg-[#121216] border-t border-white/[0.08] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder={`Kirim pesan ke ${activeContact.full_name}...`}
                    className="flex-1 min-w-0 bg-[#18181D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Send className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="hidden sm:inline">{sending ? 'Mengirim...' : 'Kirim'}</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-[#63636E] space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA]">
                  <User className="w-6 h-6" />
                </div>
                <p>Pilih salah satu kontak untuk memulai percakapan bimbingan.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default LiveChatModal;
