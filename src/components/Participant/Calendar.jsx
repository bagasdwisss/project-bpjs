import React, { useState, useEffect, useContext } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { eventService } from '../../services/eventService';
import batchService from '../../services/batchService';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { 
  Calendar as CalendarIcon, 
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
  X
} from 'lucide-react';

const Calendar = () => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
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

  const isPrivileged = Boolean(
    user?.role_id === 2 || 
    user?.role_id === 3 || 
    user?.role === 'Koordinator' || 
    user?.role === 'Administrator' || 
    user?.role === 'Admin'
  );

  const toWibDateStr = (d) => {
    const dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedEvent(null);
        setShowCreateModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Fetch events
  const fetchEvents = async () => {
    try {
      setError(null);
      const result = await eventService.getEvents();
      
      console.log('Calendar component received:', result);
      
      if (result.success && Array.isArray(result.data)) {
        // Process events dengan validasi yang lebih baik
        const processedEvents = result.data
          .filter(event => {
            // Validasi data event
            if (!event.event_id || !event.event_title || !event.start_datetime) {
              console.warn('Invalid event data:', event);
              return false;
            }
            
            // Pastikan tanggal valid
            const startDate = new Date(event.start_datetime);
            const endDate = new Date(event.end_datetime);
            
            if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
              console.warn('Invalid date in event:', event);
              return false;
            }
            
            return true;
          })
          .map(event => ({
            ...event,
            // Pastikan format tanggal konsisten
            start_datetime: new Date(event.start_datetime).toISOString(),
            end_datetime: new Date(event.end_datetime).toISOString()
          }));
        
        console.log('Processed events:', processedEvents);
        setEvents(processedEvents);
      } else {
        console.error('Invalid response format:', result);
        throw new Error(result.message || 'Failed to load events - invalid response format');
      }
    } catch (err) {
      console.error('Error details:', err);
      setError(err.message || 'Terjadi kesalahan saat memuat events');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEvents();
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
    setRefreshing(true);
    fetchEvents();
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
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
        batch_id: formData.batch_id ? Number(formData.batch_id) : (batches[0]?.batch_id || 1)
      };
      const res = await eventService.createEvent(payload);
      if (res.success) {
        toast.success('Agenda kegiatan berhasil ditambahkan dan disiarkan ke semua peserta.');
        setShowCreateModal(false);
        setFormData({
          event_title: '',
          event_description: '',
          start_datetime: '',
          end_datetime: '',
          batch_id: ''
        });
        fetchEvents();
      } else {
        toast.error(res.message || 'Gagal menambahkan agenda.');
      }
    } catch (err) {
      toast.error(err.message || 'Terjadi kesalahan saat menambahkan agenda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEvent = async (eventId, eventTitle) => {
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
    console.log('Checking events for date:', date);
    
    const dayEvents = events.filter((event) => {
      if (!event.start_datetime) return false;
      
      const eventDate = new Date(event.start_datetime);
      const targetDate = new Date(date);
      
      // Bandingkan tanggal saja (WIB Asia/Jakarta, abaikan waktu)
      const eventDateStr = toWibDateStr(eventDate);
      const targetDateStr = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toWibDateStr(targetDate);
      
      return eventDateStr === targetDateStr;
    });
    
    return dayEvents;
  };

  const getUpcomingEvents = () => {
    const now = new Date();
    return events
      .filter((event) => {
        const eventDate = new Date(event.start_datetime);
        return eventDate >= now;
      })
      .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
      .slice(0, 5);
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

  const MonthView = () => {
    const today = toWibDateStr(new Date());
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const lastDay = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - firstDay.getDay());

    const weeks = [];
    let currentWeek = [];

    for (let i = 0; i < 42; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);

      const pad = (n) => String(n).padStart(2, '0');
      const dateString = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const dayEvents = getEventsForDate(dateString);

      currentWeek.push({
        date: dateString,
        display: date.getDate(),
        isCurrentMonth: date.getMonth() === currentDate.getMonth(),
        isToday: dateString === today,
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
        <div className="overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Kalender Kegiatan Bulanan">
          <div className="min-w-[640px]">
            {/* Calendar Header */}
            <div className="grid grid-cols-7 bg-[#18181D] border-b border-white/[0.08]">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((day) => (
                <div key={day} className="py-3 text-center text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-white/[0.06]">
              {weeks.flat().map((day, index) => (
                <div 
                  key={index} 
                  className={`min-h-24 sm:min-h-28 p-2 flex flex-col justify-between transition-colors ${
                    !day.isCurrentMonth ? 'bg-[#18181D] opacity-40' : 'bg-[#121216]'
                  } ${day.isToday ? 'bg-[#E85432]/10' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center justify-center text-xs font-bold w-6 h-6 rounded-full ${
                      day.isToday 
                        ? 'bg-[#18181D] text-white shadow-sm' 
                        : !day.isCurrentMonth 
                          ? 'text-[#63636E]' 
                          : 'text-white'
                    }`}>
                      {day.display}
                    </span>
                    {day.events.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                    )}
                  </div>

                  <div className="mt-1 space-y-1 overflow-y-auto max-h-16">
                    {day.events.slice(0, 2).map((event) => (
                      <div 
                        key={event.event_id} 
                        className={`text-[10px] p-1 rounded-lg ${getEventTypeColor(event)} cursor-pointer font-semibold truncate hover:opacity-80 transition-opacity`} 
                        onClick={() => setSelectedEvent(event)}
                        title={event.event_title}
                      >
                        {event.event_title}
                      </div>
                    ))}
                    {day.events.length > 2 && (
                      <div className="text-[9px] font-bold text-[#A1A1AA] text-center">
                        +{day.events.length - 2} lagi
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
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
        <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
          <div className="w-10 h-10 border-3 border-[#10B981] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-bold text-white">Memuat jadwal kegiatan...</p>
        </div>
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
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Kalender Kegiatan & Agenda
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Jadwal pelaksanaan sosialisasi, evaluasi ujian, dan agenda bimbingan koordinator
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isPrivileged && (
              <button 
                onClick={() => setShowCreateModal(true)} 
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#008F4C] text-white border border-white/[0.08] rounded-full text-xs font-bold hover:bg-[#10B981] transition-all cursor-pointer hover:text-[#09090B]"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Agenda
              </button>
            )}
            <button 
              onClick={handleRefresh} 
              disabled={refreshing} 
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] shadow-sm transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          </div>
        </div>

        {/* 3 Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-[20px] bg-[#F59E0B]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">●</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Agenda</span>
            <div className="text-3xl font-black text-white my-1">{events.length}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Kegiatan Terdaftar</span>
          </div>

          <div className="rounded-[20px] bg-[#E85432]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">♥</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Akan Datang</span>
            <div className="text-3xl font-black text-white my-1">
              {events.filter((e) => new Date(e.start_datetime) >= new Date()).length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Kegiatan Mendatang</span>
          </div>

          <div className="rounded-[20px] bg-[#8B5CF6]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">★</div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Ujian & Evaluasi</span>
            <div className="text-3xl font-black text-white my-1">
              {events.filter((e) => 
                e.event_title?.toLowerCase().includes('ujian') || 
                e.event_title?.toLowerCase().includes('test')
              ).length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Tes Kompetensi</span>
          </div>
        </div>

        {/* Calendar Controls Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* View Switcher Pills */}
            <div className="inline-flex items-center bg-[#18181D] p-1 rounded-full border border-white/[0.08]">
              <button 
                onClick={() => setView('month')} 
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                  view === 'month' 
                    ? 'bg-[#18181D] text-white shadow-sm' 
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Tampilan Bulan
              </button>
              <button 
                onClick={() => setView('list')} 
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                  view === 'list' 
                    ? 'bg-[#18181D] text-white shadow-sm' 
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Daftar Kegiatan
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
        {view === 'month' ? <MonthView /> : <ListView />}

        {/* Event Detail Modal (Intelly Design) */}
        {selectedEvent && (
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Detail Agenda Kegiatan"
            onClick={(e) => { if (e.target === e.currentTarget) setSelectedEvent(null); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-6 sm:p-7 w-full max-w-xl max-h-[90vh] overflow-y-auto overscroll-contain shadow-2xl">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2">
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
                  onClick={() => setSelectedEvent(null)} 
                  className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors"
                >
                  ✕
                </button>
              </div>

              <h3 className="text-xl font-bold text-white tracking-tight">{selectedEvent.event_title}</h3>
              
              {selectedEvent.event_description && (
                <div className="mt-3 p-4 bg-[#18181D] rounded-2xl border border-white/[0.08] text-xs text-white leading-relaxed">
                  <p className="font-bold mb-1 text-white">Deskripsi Acara:</p>
                  <p className="whitespace-pre-wrap">{selectedEvent.event_description}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/[0.08] text-xs">
                <div className="p-3 bg-[#121216] rounded-xl border border-white/[0.08] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#18181D] flex items-center justify-center text-white">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Waktu Mulai</p>
                    <p className="text-[#A1A1AA]">{formatDate(selectedEvent.start_datetime)} • {formatTime(selectedEvent.start_datetime)}</p>
                  </div>
                </div>

                <div className="p-3 bg-[#121216] rounded-xl border border-white/[0.08] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#18181D] flex items-center justify-center text-white">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Waktu Selesai</p>
                    <p className="text-[#A1A1AA]">{formatDate(selectedEvent.end_datetime)} • {formatTime(selectedEvent.end_datetime)}</p>
                  </div>
                </div>

                <div className="p-3 bg-[#121216] rounded-xl border border-white/[0.08] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#18181D] flex items-center justify-center text-white">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Target Batch</p>
                    <p className="text-[#A1A1AA]">{selectedEvent.batch_name || 'Semua Batch'}</p>
                  </div>
                </div>

                <div className="p-3 bg-[#121216] rounded-xl border border-white/[0.08] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#18181D] flex items-center justify-center text-white">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Penyelenggara</p>
                    <p className="text-[#A1A1AA]">{selectedEvent.created_by_name || 'Koordinator BPJSTK'}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                {isPrivileged ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(selectedEvent.event_id, selectedEvent.event_title)}
                    disabled={isDeleting}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/30 rounded-full text-xs font-bold hover:bg-[#E85432]/20 transition-colors shadow-sm disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isDeleting ? 'Menghapus...' : 'Hapus Agenda'}
                  </button>
                ) : <div />}
                <div>
                  <button
                    onClick={() => setSelectedEvent(null)}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B]"
                  >
                    Tutup Informasi
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create Event Modal (Intelly Soft Neo-Brutalist) */}
        {showCreateModal && (
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Agenda Kegiatan"
            onClick={(e) => { if (e.target === e.currentTarget && !isSubmitting) setShowCreateModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-6 sm:p-7 w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-lg font-black text-white tracking-tight">
                    Tambah Agenda Kegiatan
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Agenda baru otomatis memicu notifikasi ke akun peserta dan koordinator
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateEvent} className="space-y-4">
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
                    className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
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
                    className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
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

                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2.5 bg-[#121216] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] transition-all"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 bg-[#008F4C] text-white border border-white/[0.08] rounded-full text-xs font-bold hover:bg-[#10B981] transition-all disabled:opacity-50 flex items-center gap-2 hover:text-[#09090B]"
                  >
                    {isSubmitting ? 'Menyimpan...' : 'Simpan & Siarkan Agenda'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Calendar;