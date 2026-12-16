// src/components/Admin/OfficeLocation.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { FormPageSkeleton } from '../Common/Skeleton';
import NeoSelect from '../Common/NeoSelect';
import { 
  MapPin, 
  ShieldCheck, 
  Save, 
  RefreshCw, 
  Sparkles, 
  Info, 
  Compass, 
  ExternalLink,
  Navigation,
  Plus,
  Edit3,
  Trash2,
  Power,
  X,
  Loader2
} from 'lucide-react';

const GEOFENCE_CATEGORIES = [
  { value: 'kantor', label: 'Kantor Cabang', description: 'Gedung kantor operasional BPJSTK' },
  { value: 'cabang', label: 'Kantor Cabang Perintis / KCP', description: 'Unit cabang pembantu / layanan daerah' },
  { value: 'lapangan', label: 'Titik Lapangan Binaan', description: 'Lokasi penugasan akuisisi & edukasi BPU' },
  { value: 'pasar', label: 'Pasar / Sentra Ekonomi', description: 'Kawasan pedagang & pekerja mandiri' },
  { value: 'umkm', label: 'Sentra UMKM', description: 'Klaster usaha mikro dan kecil binaan' },
  { value: 'kawasan_industri', label: 'Kawasan Industri / PU', description: 'Lokasi perusahaan & penerima upah' }
];

const OfficeLocation = () => {
  const { toast, confirm } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [officeGeofence, setOfficeGeofence] = useState({
    name: 'Kantor Cabang BPJSTK Medan Kota',
    address: 'BPJSTK, Jl. Kapten Patimura No.334 Lantai 1, Darat, Kec. Medan Baru, Kota Medan, Sumatera Utara 20153',
    latitude: 3.575556,
    longitude: 98.665278,
    radius_meters: 150
  });

  // Multi-Geofence State (#40)
  const [geofences, setGeofences] = useState([]);
  const [geoModalOpen, setGeoModalOpen] = useState(false);
  const [editingGeo, setEditingGeo] = useState(null);
  const [savingGeo, setSavingGeo] = useState(false);
  const [togglingGeoId, setTogglingGeoId] = useState(null);
  const [deletingGeoId, setDeletingGeoId] = useState(null);
  const [geoForm, setGeoForm] = useState({
    name: '',
    category: 'lapangan',
    address: '',
    latitude: '',
    longitude: '',
    radius_meters: 150,
    is_active: true
  });

  const fetchOfficeGeofence = async () => {
    try {
      setLoading(true);
      const [officeRes, listRes] = await Promise.all([
        api.get('/admin/geofence/office'),
        api.get('/admin/geofences', { skipCache: true }).catch(() => ({ data: { success: false, data: [] } }))
      ]);
      if (officeRes.data?.success && officeRes.data.data) {
        setOfficeGeofence({
          name: officeRes.data.data.name || 'Kantor Cabang BPJSTK Medan Kota',
          address: officeRes.data.data.address || '',
          latitude: Number(officeRes.data.data.latitude) || 3.575556,
          longitude: Number(officeRes.data.data.longitude) || 98.665278,
          radius_meters: Number(officeRes.data.data.radius_meters) || 150
        });
      }
      if (listRes.data?.success) {
        setGeofences(listRes.data.data || []);
      }
    } catch (err) {
      console.warn('Gagal memuat data koordinat kantor:', err);
      toast.error('Gagal memuat data koordinat kantor: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOfficeGeofence();
  }, []);

  const openCreateGeoModal = () => {
    setEditingGeo(null);
    setGeoForm({
      name: '',
      category: 'lapangan',
      address: '',
      latitude: officeGeofence.latitude || 3.575556,
      longitude: officeGeofence.longitude || 98.665278,
      radius_meters: 150,
      is_active: true
    });
    setGeoModalOpen(true);
  };

  const openEditGeoModal = (g) => {
    setEditingGeo(g);
    setGeoForm({
      name: g.name || '',
      category: g.category || 'lapangan',
      address: g.address || '',
      latitude: g.latitude ?? '',
      longitude: g.longitude ?? '',
      radius_meters: Number(g.radius_meters) || 150,
      is_active: g.is_active !== false
    });
    setGeoModalOpen(true);
  };

  const handleSaveGeoPoint = async (e) => {
    e.preventDefault();
    if (savingGeo) return;
    if (!geoForm.name.trim()) {
      toast.warning('Nama titik lokasi geofence wajib diisi.');
      return;
    }
    try {
      setSavingGeo(true);
      const payload = {
        ...geoForm,
        latitude: Number(geoForm.latitude),
        longitude: Number(geoForm.longitude),
        radius_meters: Number(geoForm.radius_meters) || 150
      };
      if (editingGeo) {
        const res = await api.put(`/admin/geofences/${editingGeo.id}`, payload);
        if (res.data?.success) {
          toast.success(res.data.message || 'Titik lokasi berhasil diperbarui.');
        }
      } else {
        const res = await api.post('/admin/geofences', payload);
        if (res.data?.success) {
          toast.success(res.data.message || 'Titik lokasi geofence baru berhasil ditambahkan.');
        }
      }
      setGeoModalOpen(false);
      await fetchOfficeGeofence();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan titik lokasi geofence.');
    } finally {
      setSavingGeo(false);
    }
  };

  const handleToggleGeoActive = async (g) => {
    if (togglingGeoId) return;
    try {
      setTogglingGeoId(g.id);
      const res = await api.put(`/admin/geofences/${g.id}`, { is_active: !g.is_active });
      if (res.data?.success) {
        toast.success(`Status "${g.name}" diubah menjadi ${!g.is_active ? 'Aktif' : 'Nonaktif'}.`);
        await fetchOfficeGeofence();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengubah status titik geofence.');
    } finally {
      setTogglingGeoId(null);
    }
  };

  const handleDeleteGeoPoint = async (g) => {
    if (deletingGeoId) return;
    const ok = await confirm({
      title: 'Hapus Titik Geofence',
      message: `Hapus titik lokasi "${g.name}" dari daftar geofence presensi? Peserta tidak lagi dapat memilih lokasi ini saat presensi.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setDeletingGeoId(g.id);
      const res = await api.delete(`/admin/geofences/${g.id}`);
      if (res.data?.success) {
        toast.success(res.data.message || 'Titik lokasi berhasil dihapus.');
        await fetchOfficeGeofence();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus titik lokasi.');
    } finally {
      setDeletingGeoId(null);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!officeGeofence.name.trim()) {
      toast.warning('Nama kantor wajib diisi!');
      return;
    }
    if (!officeGeofence.latitude || !officeGeofence.longitude) {
      toast.warning('Koordinat Latitude & Longitude wajib diisi dengan benar!');
      return;
    }

    try {
      setSaving(true);
      const res = await api.put('/admin/geofence/office', officeGeofence);
      if (res.data?.success) {
        toast.success('Pengaturan lokasi & radius kantor berhasil diperbarui!');
        fetchOfficeGeofence();
      }
    } catch (err) {
      console.error('Error saving geofence:', err);
      toast.error('Gagal menyimpan koordinat kantor: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleFillMedanKota = () => {
    setOfficeGeofence({
      name: 'Kantor Cabang BPJSTK Medan Kota',
      address: 'BPJSTK, Jl. Kapten Patimura No.334 Lantai 1, Darat, Kec. Medan Baru, Kota Medan, Sumatera Utara 20153',
      latitude: 3.575556,
      longitude: 98.665278,
      radius_meters: 150
    });
    toast.info('Formulir diisi dengan koordinat resmi Kantor Cabang Medan Kota.');
  };

  if (loading) {
    return (
      <Layout>
        <FormPageSkeleton sections={2} fieldsPerSection={4} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header Banner */}
        <div className="bg-[#10B981]/12 border border-[#10B981]/30 rounded-[20px] p-4 sm:p-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-[11px] font-black uppercase tracking-wider mb-2">
                <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>Geofence GPS Dinamis BPJSTK</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Lokasi Kantor Resmi & Radius Presensi
              </h1>
              <p className="text-xs sm:text-sm text-[#D4D4D8] font-medium mt-1 max-w-2xl leading-relaxed">
                Tentukan titik koordinat GPS kantor operasional dan toleransi radius validasi absensi (dalam meter). Sistem menghitung jarak peserta menggunakan rumus Haversine secara real-time saat presensi selfie dilakukan.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={fetchOfficeGeofence}
                disabled={loading}
                className="px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] active:scale-95 text-xs font-bold text-white transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Muat Ulang Koordinat"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content Form & Guide */}
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
            
            {/* Kolom Kiri: Form Koordinat & Radius (50%) */}
            <div className="space-y-6 min-w-0">
              <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                      <Navigation className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Titik Pusat Kantor BPJSTK
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Titik koordinat yang menjadi acuan validasi presensi selfie peserta.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleFillMedanKota}
                    className="text-[11px] font-bold text-[#F59E0B] bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/30 px-3 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Preset Medan Kota</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Nama Kantor */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-white">
                      Nama Titik Kantor Presensi
                    </label>
                    <input
                      type="text"
                      required
                      value={officeGeofence.name}
                      onChange={(e) => setOfficeGeofence({ ...officeGeofence, name: e.target.value })}
                      className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                    />
                  </div>

                  {/* Alamat Lengkap */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-white">
                      Alamat Lengkap Kantor
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={officeGeofence.address}
                      onChange={(e) => setOfficeGeofence({ ...officeGeofence, address: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                    />
                  </div>

                  {/* Lat, Lon, Radius */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">
                        Latitude (Garis Lintang)
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={officeGeofence.latitude}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, latitude: parseFloat(e.target.value) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold font-mono text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">
                        Longitude (Garis Bujur)
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={officeGeofence.longitude}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, longitude: parseFloat(e.target.value) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold font-mono text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">
                        Radius Validasi (Meter)
                      </label>
                      <input
                        type="number"
                        min="10"
                        max="2000"
                        required
                        value={officeGeofence.radius_meters}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, radius_meters: parseInt(e.target.value, 10) || 150 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold font-mono text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Radius Slider Range Helper */}
                  <div className="space-y-1.5 bg-[#18181D] p-3.5 rounded-xl border border-white/[0.08]">
                    <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] font-bold text-[#D4D4D8] tabular-nums">
                      <span>Rentang Toleransi Radius:</span>
                      <span className="text-[#10B981] font-black">{officeGeofence.radius_meters} Meter</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="1000"
                      step="25"
                      value={officeGeofence.radius_meters}
                      onChange={(e) => setOfficeGeofence({ ...officeGeofence, radius_meters: parseInt(e.target.value, 10) || 150 })}
                      className="w-full cursor-pointer accent-[#10B981]"
                    />
                    <div className="flex justify-between gap-1 text-[10px] text-[#63636E] tabular-nums">
                      <span>50m<span className="hidden sm:inline"> (Ketat)</span></span>
                      <span>150m<span className="hidden sm:inline"> (Standar Gedung)</span></span>
                      <span>500m<span className="hidden sm:inline"> (Longgar)</span></span>
                      <span>1000m</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-3 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-[0.99] text-xs font-black text-white transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 multiline whitespace-normal text-center"
                  >
                    {saving ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Save className="w-4 h-4 text-current shrink-0" />}
                    <span>Simpan Perubahan Koordinat & Radius Kantor</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Live Info Box & Visual Card (50%) */}
            <div className="space-y-6 min-w-0 lg:sticky lg:top-6">
              
              {/* Preview Status Card */}
              <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3.5">
                  <Compass className="w-4 h-4 text-[#10B981] shrink-0" />
                  <h3 className="text-xs font-black text-white uppercase tracking-wide">
                    Status Titik Acuan Aktif
                  </h3>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3.5 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-1">
                    <p className="font-bold text-white">{officeGeofence.name}</p>
                    <p className="text-[#A1A1AA] text-[11px] leading-relaxed break-words">{officeGeofence.address}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-[11px] tabular-nums">
                    <div className="p-3 bg-[#18181D] border border-white/[0.08] rounded-xl min-w-0">
                      <span className="text-[#A1A1AA] block font-medium">Latitude:</span>
                      <span className="font-mono font-black text-white break-all">{officeGeofence.latitude}</span>
                    </div>
                    <div className="p-3 bg-[#18181D] border border-white/[0.08] rounded-xl min-w-0">
                      <span className="text-[#A1A1AA] block font-medium">Longitude:</span>
                      <span className="font-mono font-black text-white break-all">{officeGeofence.longitude}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#10B981]/10 border border-[#10B981]/25 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="text-[#10B981] font-bold">Radius Toleransi Presensi:</span>
                    <span className="font-black text-[#10B981] bg-[#10B981]/20 px-2.5 py-0.5 rounded-full border border-[#10B981]/40 shrink-0">
                      {officeGeofence.radius_meters} meter
                    </span>
                  </div>
                </div>

                <div className="pt-1">
                  <a
                    href={`https://www.google.com/maps?q=${officeGeofence.latitude},${officeGeofence.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition-all cursor-pointer active:scale-95"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                    <span>Buka Koordinat di Google Maps</span>
                  </a>
                </div>
              </div>

              {/* Petunjuk Geofence Dinamis */}
              <div className="bg-[#18181D] border border-white/[0.08] rounded-[20px] p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-[#10B981] shrink-0" />
                  <h3 className="text-xs font-black text-white uppercase tracking-wide">
                    Petunjuk Validasi Geofence Dinamis
                  </h3>
                </div>
                <ul className="text-xs text-[#D4D4D8] font-medium space-y-2 list-disc list-inside leading-relaxed">
                  <li>Peserta diwajibkan berada dalam lingkaran radius <strong className="font-black text-white tabular-nums">{officeGeofence.radius_meters} meter</strong> dari titik koordinat resmi ini saat menekan tombol presensi selfie.</li>
                  <li>Sistem secara otomatis menghitung jarak <em>Haversine</em> langsung dari sensor GPS perangkat peserta ke titik ini.</li>
                  <li>Jika kantor berpindah lokasi atau ada kendala sinyal GPS lemah di dalam gedung beton/lantai basement, Administrator cukup menaikkan radius toleransi menjadi 200m–300m secara langsung dari panel ini.</li>
                </ul>
              </div>

            </div>

          </div>
        </form>

        {/* Multi-Geofence Checkpoints Manager (#40) */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#10B981] shrink-0" />
                <h2 className="text-sm sm:text-base font-black text-white">
                  Daftar Multi-Titik Geofence (Cabang &amp; Lapangan Binaan)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[11px] font-bold text-[#A1A1AA] tabular-nums">
                  {geofences.length} Lokasi
                </span>
              </div>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Semua titik berstatus <strong className="text-[#10B981]">Aktif</strong> otomatis muncul di pilihan lokasi halaman Presensi Peserta.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateGeoModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Tambah Titik Geofence</span>
            </button>
          </div>

          <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08]">
            <table className="w-full min-w-[720px] text-left text-xs divide-y divide-white/[0.06]">
              <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Nama Lokasi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Kategori</th>
                  <th className="px-4 py-3 whitespace-nowrap">Koordinat GPS</th>
                  <th className="px-4 py-3 whitespace-nowrap">Radius</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                {geofences.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-[#A1A1AA] font-medium">
                      Belum ada titik geofence terdaftar.
                    </td>
                  </tr>
                ) : (
                  geofences.map((g) => {
                    const isPrimary = Number(g.id) === 1;
                    return (
                      <tr key={g.id} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">{g.name}</span>
                            {isPrimary && (
                              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                                Utama
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#A1A1AA] truncate max-w-[260px]" title={g.address || ''}>
                            {g.address || '-'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[10px] font-bold text-[#D4D4D8] capitalize">
                            {(g.category || 'lapangan').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-mono text-[11px] text-[#D4D4D8] tabular-nums">
                          {Number(g.latitude).toFixed(5)}, {Number(g.longitude).toFixed(5)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-bold text-white tabular-nums">
                          {g.radius_meters} m
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            g.is_active !== false
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/30'
                          }`}>
                            {g.is_active !== false ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={`https://www.google.com/maps?q=${g.latitude},${g.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] text-[#10B981] inline-flex items-center justify-center transition"
                              title="Buka di Google Maps"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            {!isPrimary && (
                              <button
                                type="button"
                                disabled={togglingGeoId === g.id}
                                onClick={() => handleToggleGeoActive(g)}
                                className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#F59E0B]/20 text-[#F59E0B] inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                title={g.is_active !== false ? 'Nonaktifkan Lokasi' : 'Aktifkan Lokasi'}
                              >
                                {togglingGeoId === g.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Power className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditGeoModal(g)}
                              className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] text-white inline-flex items-center justify-center transition cursor-pointer"
                              title="Edit Titik Lokasi"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {!isPrimary && (
                              <button
                                type="button"
                                disabled={deletingGeoId === g.id}
                                onClick={() => handleDeleteGeoPoint(g)}
                                className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#E85432]/20 text-[#E85432] inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                title="Hapus Titik Lokasi"
                              >
                                {deletingGeoId === g.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add/Edit Geofence Modal */}
        {geoModalOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label={editingGeo ? 'Edit Titik Geofence' : 'Tambah Titik Geofence'}
            onClick={(e) => { if (e.target === e.currentTarget && !savingGeo) setGeoModalOpen(false); }}
          >
            <div className="bg-[#121216] border border-white/[0.1] rounded-[22px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    {editingGeo ? 'Edit Titik Geofence' : 'Tambah Titik Geofence Baru'}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">
                    Tambahkan kantor cabang pembantu, pasar binaan, atau lokasi lapangan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGeoModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form id="geo-point-form" onSubmit={handleSaveGeoPoint} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-white block">Nama Titik Lokasi</label>
                  <input
                    type="text"
                    required
                    value={geoForm.name}
                    onChange={(e) => setGeoForm({ ...geoForm, name: e.target.value })}
                    placeholder="Contoh: Pasar Petisah Medan / KCP Binjai"
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <NeoSelect
                  label="Kategori Lokasi"
                  value={geoForm.category}
                  onChange={(e) => setGeoForm({ ...geoForm, category: e.target.value })}
                  searchable={false}
                  options={GEOFENCE_CATEGORIES}
                />

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-white block">Alamat / Keterangan Wilayah</label>
                  <textarea
                    rows={2}
                    value={geoForm.address}
                    onChange={(e) => setGeoForm({ ...geoForm, address: e.target.value })}
                    placeholder="Alamat lengkap atau patokan wilayah binaan..."
                    className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-white block">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={geoForm.latitude}
                      onChange={(e) => setGeoForm({ ...geoForm, latitude: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-white block">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={geoForm.longitude}
                      onChange={(e) => setGeoForm({ ...geoForm, longitude: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-white block">Radius (m)</label>
                    <input
                      type="number"
                      min={20}
                      max={10000}
                      required
                      value={geoForm.radius_meters}
                      onChange={(e) => setGeoForm({ ...geoForm, radius_meters: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>
              </form>

              <div className="shrink-0 px-5 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingGeo}
                  onClick={() => setGeoModalOpen(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="geo-point-form"
                  disabled={savingGeo}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {savingGeo && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{savingGeo ? 'Menyimpan...' : (editingGeo ? 'Simpan Perubahan' : 'Tambahkan Lokasi')}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </Layout>
  );
};

export default OfficeLocation;
