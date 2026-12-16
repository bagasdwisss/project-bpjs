import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { eventService } from '../../services/eventService';
import batchService from '../../services/batchService';
import api from '../../services/api';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import HolidayDetailCard from '../Common/HolidayDetailCard';
import { ParticipantCalendarSkeleton } from '../Common/PageSkeletons';
import { 
  Calendar as CalendarIcon, 
  CalendarOff,
  Clock, 
  MapPin, 
  Users, 
  Bell, 
  FileText, 
  Award, 
  ClipboardList, 
  RefreshCw, 
  AlertCircle, 
  ChevronLeft, 
  ChevronRight,
  Plus,
  Trash2,
  Edit2,
  X,
  Loader2
} from 'lucide-react';

const Calendar = () => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [holidayScopeFilter, setHolidayScopeFilter] = useState('upcoming'); // 'upcoming' | 'all'
  const [selectedHoliday, setSelectedHoliday] = useState(null);
  const [batches, setBatches] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [view, setView] = useState('month');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [formData, setFormData] = useState({
    event_title: '',
    event_description: '',
    start_datetime: '',
    end_datetime: '',
    batch_id: ''
  });

  const isAdmin = Boolean(user?.role_id === 3 || user?.role === 'Administrator' || user?.role === 'Admin');
  const isPrivileged = Boolean(
    isAdmin ||
    user?.role_id === 2 || 
    user?.role === 'Koordinator'
  );

  const canModifyEvent = (ev) => {
    if (!ev || !isPrivileged || ev.source === 'leave' || ev.source === 'pu_assignment') return false;
    if (isAdmin) return true;
    return Number(ev.created_by) === Number(user?.user_id);
  };

  const toLocalDateTimeInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openEditEventModal = (ev) => {
    setEditingEventId(ev.event_id);
    setFormData({
      event_title: ev.event_title || '',
      event_description: ev.event_description || '',
      start_datetime: toLocalDateTimeInput(ev.start_datetime),
      end_datetime: toLocalDateTimeInput(ev.end_datetime),
      batch_id: ev.batch_id ? String(ev.batch_id) : ''
    });
    setSelectedEvent(null);
    setShowCreateModal(true);
  };

  const toWibDateStr = (d) => {
    const dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedEvent(null);
        setSelectedHoliday(null);
        setShowCreateModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fetchHolidays = async () => {
    try {
      const res = await api.get('/participant/attendance/holidays');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setHolidays(res.data.data);
      }
    } catch {
      // ignore non-fatal holiday fetch error
    }
  };

  // Fetch events + participant leaves + PU visit schedules into a unified calendar
  const fetchEvents = async () => {
    try {
      setError(null);
      const isPeserta = user?.role_id === 1 || String(user?.role || '').toLowerCase() === 'peserta';
      const [result, leavesRes, puRes] = await Promise.all([
        eventService.getEvents(),
        api.get(isPeserta ? '/leaves/my' : '/leaves', { skipCache: true }).catch(() => ({ data: { data: [] } })),
        api.get('/pu-assignments', { skipCache: true }).catch(() => ({ data: { data: [] } }))
      ]);

      if (result.success && Array.isArray(result.data)) {
        const processedEvents = result.data
          .filter(event => {
            if (!event.event_id || !event.event_title || !event.start_datetime) return false;
            const startDate = new Date(event.start_datetime);
            const endDate = new Date(event.end_datetime || event.start_datetime);
            return !isNaN(startDate.getTime()) && !isNaN(endDate.getTime());
          })
          .map(event => ({
            ...event,
            source: 'event',
            start_datetime: new Date(event.start_datetime).toISOString(),
            end_datetime: new Date(event.end_datetime || event.start_datetime).toISOString()
          }));

        const leaveItems = (Array.isArray(leavesRes.data?.data) ? leavesRes.data.data : [])
          .filter((l) => ['Disetujui', 'Pending'].includes(l.status) && l.start_date)
          .map((l) => {
            const startIso = String(l.start_date).slice(0, 10);
            const endIso = String(l.end_date || l.start_date).slice(0, 10);
            return {
              event_id: `leave-${l.id || l.leave_id}`,
              source: 'leave',
              event_title: `${l.leave_type || 'Izin'}${l.participant_name ? ` — ${l.participant_name}` : ''} (${l.status})`,
              event_description: `${l.reason || 'Permohonan izin/cuti'} • Periode ${startIso} s.d. ${endIso}`,
              start_datetime: `${startIso}T08:00:00+07:00`,
              end_datetime: `${endIso}T17:00:00+07:00`,
              batch_name: 'Cuti / Izin'
            };
          });

        const puItems = (Array.isArray(puRes.data?.data) ? puRes.data.data : [])
          .filter((pu) => pu.visit_date)
          .map((pu) => {
            const visitIso = String(pu.visit_date).slice(0, 10);
            return {
              event_id: `pu-${pu.id}`,
              source: 'pu_assignment',
              event_title: `Kunjungan PU: ${pu.company_name}`,
              event_description: `${pu.subject || 'Penugasan Kunjungan Pemberi Upah'} — ${pu.company_address || ''}`,
              start_datetime: `${visitIso}T09:00:00+07:00`,
              end_datetime: `${visitIso}T16:00:00+07:00`,
              batch_name: 'Penugasan PU'
            };
          });

        setEvents([...processedEvents, ...puItems, ...leaveItems]);
      } else {
        throw new Error(result.message || 'Failed to load events - invalid response format');
      }
    } catch (err) {
      console.error('Error loading calendar events:', err);
      setError(err.message || 'Terjadi kesalahan saat memuat events');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    fetchHolidays();
    if (isPrivileged) {
      batchService.getAll()
        .then((res) => {
          if (res.data?.success && Array.isArray(res.data.data)) {
            setBatches(res.data.data);
          }
        })
        .catch((err) => console.error('Failed to load batches:', err));
    }
  }, [isPrivileged]);

  const handleRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    fetchEvents();
    fetchHolidays();
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!formData.event_title || !formData.start_datetime || !formData.end_datetime) {
      toast.error('Judul agenda, waktu mulai, dan waktu selesai wajib diisi.');
      return;
    }
    if (new Date(formData.end_datetime) < new Date(formData.start_datetime)) {
      toast.error('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        event_title: formData.event_title,
        event_description: formData.event_description,
        start_datetime: formData.start_datetime,
        end_datetime: formData.end_datetime,
        batch_id: formData.batch_id ? Number(formData.batch_id) : (batches[0]?.batch_id || null)
      };
      const res = editingEventId
        ? await eventService.updateEvent(editingEventId, payload)
        : await eventService.createEvent(payload);
      if (res.success) {
        toast.success(
          editingEventId
            ? 'Agenda kegiatan berhasil diperbarui.'
            : 'Agenda kegiatan berhasil ditambahkan dan disiarkan ke semua peserta.'
        );
        setShowCreateModal(false);
        setEditingEventId(null);
        setFormData({
          event_title: '',
          event_description: '',
          start_datetime: '',
          end_datetime: '',
          batch_id: ''
        });
        fetchEvents();
      } else {
        toast.error(res.message || 'Gagal menyimpan agenda.');
      }
    } catch (err) {
      toast.error(err.message || 'Terjadi kesalahan saat menyimpan agenda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEvent = async (eventId, eventTitle) => {
    if (isDeleting) return;
    const ok = await confirm({
      title: 'Hapus Agenda Kegiatan',
      message: `Apakah Anda yakin ingin menghapus agenda "${eventTitle}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    setIsDeleting(true);
    try {
      const res = await eventService.deleteEvent(eventId);
      if (res.success) {
        toast.success('Agenda kegiatan berhasil dihapus.');
        setSelectedEvent(null);
        fetchEvents();
      } else {
        toast.error(res.message || 'Gagal menghapus agenda.');
      }
    } catch (err) {
      toast.error(err.message || 'Terjadi kesalahan saat menghapus agenda.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Navigation functions
  const goToPreviousMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const getEventTypeColor = (event) => {
    const title = event.event_title?.toLowerCase() || '';

    if (title.includes('ujian') || title.includes('test') || title.includes('assessment')) {
      return 'bg-[#F59E0B]/15 text-white border border-[#F59E0B]/30';
    } else if (title.includes('workshop') || title.includes('pelatihan')) {
      return 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/40';
    } else if (title.includes('deadline') || title.includes('pengumpulan')) {
      return 'bg-[#E85432]/15 text-[#FCA5A5] border border-[#E85432]/40';
    } else if (title.includes('seminar') || title.includes('sharing')) {
      return 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40';
    } else if (title.includes('kuis') || title.includes('quiz')) {
      return 'bg-[#F59E0B]/15 text-white border border-[#F59E0B]/30';
    } else {
      return 'bg-[#18181D] text-white border border-white/[0.08]';
    }
  };

  const getEventTypeIcon = (event) => {
    const title = event.event_title?.toLowerCase() || '';

    if (title.includes('ujian') || title.includes('test') || title.includes('assessment')) {
      return <FileText className="w-4 h-4" />;
    } else if (title.includes('workshop') || title.includes('pelatihan')) {
      return <Users className="w-4 h-4" />;
    } else if (title.includes('deadline') || title.includes('pengumpulan')) {
      return <Clock className="w-4 h-4" />;
    } else if (title.includes('seminar') || title.includes('sharing')) {
      return <Award className="w-4 h-4" />;
    } else if (title.includes('kuis') || title.includes('quiz')) {
      return <ClipboardList className="w-4 h-4" />;
    } else {
      return <Bell className="w-4 h-4" />;
    }
  };

  const getEventTypeLabel = (event) => {
    const title = event.event_title?.toLowerCase() || '';

    if (title.includes('ujian') || title.includes('test') || title.includes('assessment')) {
      return 'Ujian';
    } else if (title.includes('workshop') || title.includes('pelatihan')) {
      return 'Workshop';
    } else if (title.includes('deadline') || title.includes('pengumpulan')) {
      return 'Deadline';
    } else if (title.includes('seminar') || title.includes('sharing')) {
      return 'Seminar';
    } else if (title.includes('kuis') || title.includes('quiz')) {
      return 'Kuis';
    } else {
      return 'Kegiatan';
    }
  };

  const getEventsForDate = (date) => {
    const targetDateStr = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toWibDateStr(new Date(date));
    return events.filter((event) => {
      if (!event.start_datetime) return false;
      const startStr = toWibDateStr(new Date(event.start_datetime));
      const endStr = event.end_datetime ? toWibDateStr(new Date(event.end_datetime)) : startStr;
      if (event.source === 'leave' && endStr >= startStr) {
        return targetDateStr >= startStr && targetDateStr <= endStr;
      }
      return startStr === targetDateStr;
    });
  };

  const getUpcomingEvents = (limit = null) => {
    const todayWib = toWibDateStr(new Date());
    const upcoming = events
      .filter((event) => {
        const endIso = toWibDateStr(new Date(event.end_datetime || event.start_datetime));
        return endIso >= todayWib;
      })
      .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime));
    return limit ? upcoming.slice(0, limit) : upcoming;
  };

  const formatDate = (dateString) => {
    try {
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      return new Date(dateString).toLocaleDateString('id-ID', options);
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Tanggal tidak valid';
    }
  };

  const formatTime = (datetimeString) => {
    try {
      return new Date(datetimeString).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (error) {
      console.error('Error formatting time:', error);
      return 'Waktu tidak valid';
    }
  };

  const formatDateForDisplay = (datetimeString) => {
    try {
      const date = new Date(datetimeString);
      return date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch (error) {
      console.error('Error formatting date for display:', error);
      return 'Tanggal tidak valid';
    }
  };

  const getHolidayForDate = (isoDate) => {
    return holidays.find((h) => {
      const hIso = typeof h.holiday_date === 'string'
        ? h.holiday_date.slice(0, 10)
        : toWibDateStr(h.holiday_date);
      return hIso === isoDate;
    }) || null;
  };

  const MonthView = () => {
    const today = toWibDateStr(new Date());
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    // Monday-first grid (Sen..Min) matching Indonesian work week
    const startOffset = (firstDay.getDay() + 6) % 7;
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - startOffset);

    const weeks = [];
    let currentWeek = [];

    for (let i = 0; i < 42; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);

      const pad = (n) => String(n).padStart(2, '0');
      const dateString = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const dayEvents = getEventsForDate(dateString);
      const holiday = getHolidayForDate(dateString);
      const dow = date.getDay();

      currentWeek.push({
        date: dateString,
        display: date.getDate(),
        isCurrentMonth: date.getMonth() === currentDate.getMonth(),
        isToday: dateString === today,
        isWeekend: dow === 0 || dow === 6,
        holiday,
        events: dayEvents,
      });

      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    return (
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden shadow-sm">
        {/* Responsive Table Wrapper */}
        <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Kalender Kegiatan Bulanan">
          <div className="min-w-[660px]">
            {/* Calendar Header (Indonesian Mon-Sun) */}
            <div className="grid grid-cols-7 bg-[#18181D] border-b border-white/[0.08]">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((day, idx) => (
                <div
                  key={day}
                  className={`py-3 text-center text-xs font-black uppercase tracking-wider ${
                    idx >= 5 ? 'text-[#FCA5A5]' : 'text-[#A1A1AA]'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-white/[0.06]">
              {weeks.flat().map((day, index) => (
                <div 
                  key={index} 
                  onClick={() => {
                    if (day.holiday) setSelectedHoliday(day.holiday);
                  }}
                  className={`min-h-24 sm:min-h-28 p-2 flex flex-col justify-start gap-1.5 transition-colors ${
                    day.holiday ? 'cursor-pointer' : ''
                  } ${
                    day.isToday
                      ? 'bg-[#10B981]/10 ring-1 ring-inset ring-[#10B981]/35'
                      : day.holiday && day.isCurrentMonth
                        ? 'bg-[#E85432]/[0.08] hover:bg-[#E85432]/15'
                        : day.isWeekend && day.isCurrentMonth
                          ? 'bg-[#18181D]/55'
                          : !day.isCurrentMonth
                            ? 'bg-[#18181D]/40 opacity-40'
                            : 'bg-[#121216] hover:bg-[#18181D]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`inline-flex items-center justify-center text-xs font-bold w-6 h-6 rounded-full tabular-nums ${
                      day.isToday 
                        ? 'bg-[#10B981] text-[#09090B] shadow-sm font-black' 
                        : (day.holiday || day.isWeekend) && day.isCurrentMonth
                          ? 'text-[#FCA5A5]'
                          : !day.isCurrentMonth 
                            ? 'text-[#63636E]' 
                            : 'text-white'
                    }`}>
                      {day.display}
                    </span>
                    <div className="flex items-center gap-1">
                      {day.holiday && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E85432]" title={day.holiday.holiday_name} />
                      )}
                      {day.events.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    {day.holiday && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedHoliday(day.holiday);
                        }}
                        title={`${day.holiday.holiday_type || 'Hari Libur'}: ${day.holiday.holiday_name}`}
                        className="w-full text-left text-[10px] px-1.5 py-1 rounded-lg bg-[#E85432]/15 text-[#FCA5A5] border border-[#E85432]/35 font-bold truncate hover:bg-[#E85432]/25 transition-colors cursor-pointer"
                      >
                        {day.holiday.holiday_name}
                      </button>
                    )}
                    {day.events.slice(0, day.holiday ? 1 : 2).map((event) => (
                      <div 
                        key={event.event_id} 
                        className={`text-[10px] px-1.5 py-1 rounded-lg ${getEventTypeColor(event)} cursor-pointer font-semibold truncate hover:opacity-80 transition-opacity`} 
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEvent(event);
                        }}
                        title={event.event_title}
                      >
                        {event.event_title}
                      </div>
                    ))}
                    {day.events.length > (day.holiday ? 1 : 2) && (
                      <div className="text-[9px] font-bold text-[#A1A1AA] text-center">
                        +{day.events.length - (day.holiday ? 1 : 2)} lagi
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* Legend Bar */}
        <div className="px-4 py-2.5 bg-[#18181D] border-t border-white/[0.08] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Hari Ini / Agenda</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#E85432]" /> Hari Libur Nasional &amp; Cuti Bersama (Klik untuk detail resmi)</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-[#18181D] border border-[#FCA5A5]/40" /> Akhir Pekan (Sabtu &amp; Minggu)</span>
        </div>
      </div>
    );
  };

  const upcomingHolidaysList = holidays.filter((h) => {
    const todayWib = toWibDateStr(new Date());
    const hIso = typeof h.holiday_date === 'string' ? h.holiday_date.slice(0, 10) : toWibDateStr(h.holiday_date);
    return hIso >= todayWib;
  });

  const HolidaysView = () => {
    const displayed = holidayScopeFilter === 'upcoming' ? upcomingHolidaysList : holidays;
    return (
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center shrink-0">
              <CalendarOff className="w-4 h-4 text-[#FCA5A5]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white uppercase tracking-wider truncate">
                Hari Libur Nasional &amp; Cuti Bersama Resmi
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Terintegrasi otomatis dari SKB 3 Menteri (Kemnaker) dan ketetapan tambahan Administrator
              </p>
            </div>
          </div>
          <div className="inline-flex items-center bg-[#18181D] p-1 rounded-full border border-white/[0.08] gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setHolidayScopeFilter('upcoming')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                holidayScopeFilter === 'upcoming' ? 'bg-[#008F4C] text-white' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Akan Datang ({upcomingHolidaysList.length})
            </button>
            <button
              type="button"
              onClick={() => setHolidayScopeFilter('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                holidayScopeFilter === 'all' ? 'bg-[#008F4C] text-white' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Semua ({holidays.length})
            </button>
          </div>
        </div>
        {displayed.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#A1A1AA]">Tidak ada jadwal hari libur untuk filter ini.</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {displayed.map((h) => (
              <HolidayDetailCard key={h.holiday_id || h.holiday_date} holiday={h} />
            ))}
          </div>
        )}
      </div>
    );
  };

  const ListView = () => {
    const upcomingEvents = getUpcomingEvents();

    return (
      <div className="space-y-3">
        {upcomingEvents.length > 0 ? (
          upcomingEvents.map((event) => (
            <div 
              key={event.event_id} 
              className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 shadow-sm hover:border-white/[0.14] transition-all cursor-pointer" 
              onClick={() => setSelectedEvent(event)}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start space-x-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#18181D] border border-white/[0.08] flex items-center justify-center shrink-0 text-white font-bold">
                    {getEventTypeIcon(event)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full ${getEventTypeColor(event)}`}>
                        {getEventTypeLabel(event)}
                      </span>
                      {event.batch_name && (
                        <span className="text-[10px] font-semibold text-[#A1A1AA] bg-[#18181D] px-2 py-0.5 rounded-full border border-white/[0.08]">
                          {event.batch_name}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-white truncate">{event.event_title}</h3>
                    {event.event_description && (
                      <p className="text-xs text-[#A1A1AA] mt-0.5 line-clamp-1">
                        {event.event_description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:self-center">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-3 py-1.5 rounded-full">
                    <Clock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    {formatDateForDisplay(event.start_datetime)} • {formatTime(event.start_datetime)}
                  </span>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-12 bg-[#121216] rounded-[20px] border border-white/[0.08] p-6">
            <CalendarIcon className="w-10 h-10 text-[#63636E] mx-auto mb-3" />
            <p className="text-sm font-bold text-white">Tidak ada kegiatan mendatang</p>
            <p className="text-xs text-[#A1A1AA] mt-1">Semua agenda pelatihan telah diselesaikan.</p>
          </div>
        )}
      </div>
    );
  };

  // Loading State
  if (loading) {
    return (
      <Layout>
        <ParticipantCalendarSkeleton />
      </Layout>
    );
  }

  // Error State
  if (error) {
    return (
      <Layout>
        <div className="bg-[#121216] rounded-[20px] border border-[#E85432]/25 p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-sm">
          <AlertCircle className="w-10 h-10 text-[#E85432] mx-auto" />
          <h3 className="text-base font-bold text-white">Gagal Memuat Kalender</h3>
          <p className="text-xs text-[#A1A1AA]">{error}</p>
          <button 
            onClick={handleRefresh} 
            className="px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B]"
          >
            Coba Lagi
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Kalender Kegiatan &amp; Agenda
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Jadwal pelaksanaan sosialisasi, evaluasi ujian, dan agenda bimbingan koordinator
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isPrivileged && (
              <button 
                type="button"
                onClick={() => {
                  setEditingEventId(null);
                  setFormData({ event_title: '', event_description: '', start_datetime: '', end_datetime: '', batch_id: '' });
                  setShowCreateModal(true);
                }} 
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#008F4C] text-white border border-white/[0.08] rounded-full text-xs font-bold hover:bg-[#10B981] transition-all cursor-pointer hover:text-[#09090B]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Tambah Agenda
              </button>
            )}
            <button 
              type="button"
              onClick={handleRefresh} 
              disabled={refreshing} 
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] shadow-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          </div>
        </div>

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">●</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Agenda</span>
            <div className="text-2xl sm:text-3xl font-black text-white my-1 tabular-nums">{events.length}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Kegiatan Terdaftar</span>
          </div>

          <div className="rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">◆</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Akan Datang</span>
            <div className="text-2xl sm:text-3xl font-black text-white my-1 tabular-nums">
              {events.filter((e) => new Date(e.start_datetime) >= new Date()).length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Kegiatan Mendatang</span>
          </div>

          <div className="rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">★</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Ujian &amp; Evaluasi</span>
            <div className="text-2xl sm:text-3xl font-black text-white my-1 tabular-nums">
              {events.filter((e) => 
                e.event_title?.toLowerCase().includes('ujian') || 
                e.event_title?.toLowerCase().includes('test')
              ).length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Tes Kompetensi</span>
          </div>

          <div className="rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">✦</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Libur Mendatang</span>
            <div className="text-2xl sm:text-3xl font-black text-white my-1 tabular-nums">{upcomingHolidaysList.length}</div>
            <span className="text-[10px] font-bold text-[#FCA5A5]">SKB 3 Menteri &amp; Admin</span>
          </div>
        </div>

        {/* Calendar Controls Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* View Switcher Pills */}
            <div className="inline-flex flex-wrap items-center bg-[#18181D] p-1 rounded-2xl sm:rounded-full border border-white/[0.08] self-start md:self-auto gap-1">
              <button 
                type="button"
                onClick={() => setView('month')} 
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  view === 'month' 
                    ? 'bg-[#008F4C] text-white shadow-sm' 
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Tampilan Bulan
              </button>
              <button 
                type="button"
                onClick={() => setView('list')} 
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  view === 'list' 
                    ? 'bg-[#008F4C] text-white shadow-sm' 
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Daftar Kegiatan
              </button>
              <button 
                type="button"
                onClick={() => setView('holidays')} 
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  view === 'holidays' 
                    ? 'bg-[#E85432] text-white shadow-sm' 
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Hari Libur ({upcomingHolidaysList.length})
              </button>
            </div>

            {/* Month Navigation */}
            {view === 'month' && (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button 
                  type="button"
                  onClick={goToPreviousMonth} 
                  aria-label="Bulan sebelumnya"
                  className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center transition-colors text-white touch-target cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Signature Intelly Pink Month Pill */}
                <span className="px-3.5 sm:px-4 py-1.5 bg-[#E85432]/15 text-white font-bold text-xs rounded-full shadow-sm">
                  {currentDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                </span>

                <button 
                  type="button"
                  onClick={goToNextMonth} 
                  aria-label="Bulan berikutnya"
                  className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center transition-colors text-white touch-target cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button 
                  type="button"
                  onClick={goToToday} 
                  className="px-3.5 py-1.5 bg-[#008F4C] text-white text-xs font-bold rounded-full hover:bg-[#10B981] transition-colors shadow-sm sm:ml-1 cursor-pointer hover:text-[#09090B]"
                >
                  Hari Ini
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Calendar Content */}
        {view === 'month' ? <MonthView /> : view === 'holidays' ? <HolidaysView /> : <ListView />}

        {/* Official Holiday Detail Modal (Portaled) */}
        {selectedHoliday && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Detail Hari Libur Nasional"
            onClick={(e) => { if (e.target === e.currentTarget) setSelectedHoliday(null); }}
          >
            <div className="bg-[#121216] rounded-[22px] border border-white/[0.1] w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 py-4 sm:px-6 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <h3 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                  Keterangan Resmi Hari Libur
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedHoliday(null)}
                  aria-label="Tutup detail hari libur"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <HolidayDetailCard holiday={selectedHoliday} />
              </div>
              <div className="shrink-0 px-4 py-3.5 sm:px-6 bg-[#18181D] border-t border-white/[0.08] flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedHoliday(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] hover:text-[#09090B] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Event Detail Modal (Portaled) */}
        {selectedEvent && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Detail Agenda Kegiatan"
            onClick={(e) => { if (e.target === e.currentTarget) setSelectedEvent(null); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`px-3 py-1 text-xs font-bold rounded-full ${getEventTypeColor(selectedEvent)}`}>
                    {getEventTypeLabel(selectedEvent)}
                  </span>
                  {selectedEvent.batch_name && (
                    <span className="text-xs font-semibold text-[#A1A1AA] bg-[#18181D] px-2.5 py-1 rounded-full border border-white/[0.08]">
                      {selectedEvent.batch_name}
                    </span>
                  )}
                </div>
                <button 
                  type="button"
                  onClick={() => setSelectedEvent(null)} 
                  aria-label="Tutup detail agenda"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">{selectedEvent.event_title}</h3>
                
                {selectedEvent.event_description && (
                  <div className="mt-3 p-4 bg-[#18181D] rounded-2xl border border-white/[0.08] text-xs text-white leading-relaxed">
                    <p className="font-bold mb-1 text-white">Deskripsi Acara:</p>
                    <p className="whitespace-pre-wrap">{selectedEvent.event_description}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/[0.08] text-xs">
                  <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white">Waktu Mulai</p>
                      <p className="text-[#A1A1AA] break-words">{formatDate(selectedEvent.start_datetime)} • {formatTime(selectedEvent.start_datetime)}</p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white">Waktu Selesai</p>
                      <p className="text-[#A1A1AA] break-words">{formatDate(selectedEvent.end_datetime)} • {formatTime(selectedEvent.end_datetime)}</p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white">Target Batch</p>
                      <p className="text-[#A1A1AA] truncate">{selectedEvent.batch_name || 'Semua Batch'}</p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white">Penyelenggara</p>
                      <p className="text-[#A1A1AA] truncate">{selectedEvent.creator_name || selectedEvent.created_by_name || 'Koordinator BPJSTK'}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row items-stretch sm:items-center ${canModifyEvent(selectedEvent) ? 'justify-between' : 'justify-end'} gap-2.5`}>
                {canModifyEvent(selectedEvent) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditEventModal(selectedEvent)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 rounded-full text-xs font-bold hover:bg-[#8B5CF6]/25 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5 shrink-0" />
                      Edit Agenda
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(selectedEvent.event_id, selectedEvent.event_title)}
                      disabled={isDeleting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/30 rounded-full text-xs font-bold hover:bg-[#E85432]/20 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{isDeleting ? 'Menghapus...' : 'Hapus Agenda'}</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B] cursor-pointer"
                >
                  Tutup Informasi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Create Event Modal (Portaled) */}
        {showCreateModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Agenda Kegiatan"
            onClick={(e) => { if (e.target === e.currentTarget && !isSubmitting) { setShowCreateModal(false); setEditingEventId(null); } }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-start sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black text-white tracking-tight truncate">
                    {editingEventId ? 'Edit Agenda Kegiatan' : 'Tambah Agenda Kegiatan'}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {editingEventId
                      ? 'Perbarui judul, deskripsi, atau jadwal pelaksanaan kegiatan'
                      : 'Agenda baru otomatis memicu notifikasi ke akun peserta dan koordinator'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowCreateModal(false); setEditingEventId(null); }}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateEvent} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Judul Agenda <span className="text-[#E85432]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.event_title}
                      onChange={(e) => setFormData({ ...formData, event_title: e.target.value })}
                      placeholder="Contoh: Evaluasi Tengah Periode / Ujian Kompetensi"
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Deskripsi Kegiatan
                    </label>
                    <textarea
                      rows={3}
                      value={formData.event_description}
                      onChange={(e) => setFormData({ ...formData, event_description: e.target.value })}
                      placeholder="Instruksi, ruangan, atau link virtual meeting..."
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <NeoDatePicker
                      label="Waktu Mulai"
                      required
                      type="datetime-local"
                      value={formData.start_datetime}
                      onChange={(e) => setFormData({ ...formData, start_datetime: e.target.value })}
                      placeholder="Pilih tanggal & waktu mulai"
                    />
                    <NeoDatePicker
                      label="Waktu Selesai"
                      required
                      type="datetime-local"
                      value={formData.end_datetime}
                      onChange={(e) => setFormData({ ...formData, end_datetime: e.target.value })}
                      placeholder="Pilih tanggal & waktu selesai"
                    />
                  </div>

                  <div>
                    <NeoSelect
                      label="Target Batch Magang"
                      value={formData.batch_id}
                      onChange={(e) => setFormData({ ...formData, batch_id: e.target.value })}
                      placeholder="Pilih batch (default: batch pertama)"
                      options={batches.map((b) => ({
                        value: String(b.batch_id),
                        label: `${b.batch_name} (${b.status || 'Aktif'})`
                      }))}
                    />
                  </div>
                </div>

                <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => { setShowCreateModal(false); setEditingEventId(null); }}
                    className="w-full sm:w-auto px-4 py-2.5 bg-[#121216] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] transition-all cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] text-white border border-white/[0.08] rounded-full text-xs font-bold hover:bg-[#10B981] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:text-[#09090B] cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{isSubmitting ? 'Menyimpan...' : editingEventId ? 'Simpan Perubahan' : 'Simpan & Siarkan Agenda'}</span>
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

export default Calendar;