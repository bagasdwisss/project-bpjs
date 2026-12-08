// src/components/Admin/OfficeLocation.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { FormPageSkeleton } from '../Common/Skeleton';
import { 
  MapPin, 
  ShieldCheck, 
  Save, 
  RefreshCw, 
  Sparkles, 
  Info, 
  Compass, 
  ExternalLink,
  Navigation
} from 'lucide-react';

const OfficeLocation = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [officeGeofence, setOfficeGeofence] = useState({
    name: 'Kantor Cabang BPJSTK Medan Kota',
    address: 'BPJSTK, Jl. Kapten Patimura No.334 Lantai 1, Darat, Kec. Medan Baru, Kota Medan, Sumatera Utara 20153',
    latitude: 3.575556,
    longitude: 98.665278,
    radius_meters: 150
  });

  const fetchOfficeGeofence = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/geofence/office');
      if (res.data?.success && res.data.data) {
        setOfficeGeofence({
          name: res.data.data.name || 'Kantor Cabang BPJSTK Medan Kota',
          address: res.data.data.address || '',
          latitude: Number(res.data.data.latitude) || 3.575556,
          longitude: Number(res.data.data.longitude) || 98.665278,
          radius_meters: Number(res.data.data.radius_meters) || 150
        });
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

  const handleSave = async (e) => {
    e.preventDefault();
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
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="bg-[#10B981]/15 border border-white/[0.08] rounded-2xl p-6 relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-[11px] font-black uppercase tracking-wider mb-2 hover:text-[#09090B]">
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                Geofence GPS Dinamis BPJSTK
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Lokasi Kantor Resmi & Radius Presensi
              </h1>
              <p className="text-xs sm:text-sm text-[#E4E4E7] font-semibold mt-1 max-w-2xl">
                Tentukan titik koordinat GPS kantor operasional dan toleransi radius validasi absensi (dalam meter). Sistem menghitung jarak peserta menggunakan rumus Haversine secara real-time saat presensi selfie dilakukan.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={fetchOfficeGeofence}
                disabled={loading}
                className="px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] active:scale-95 text-xs font-black text-white transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Muat Ulang Koordinat"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content Form & Guide */}
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
            
            {/* Kolom Kiri: Form Koordinat & Radius (50%) */}
            <div className="space-y-6">
              <div className="bg-[#121216] border border-white/[0.08] rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#10B981]/15 border border-white/[0.08] flex items-center justify-center text-white">
                      <Navigation className="w-4 h-4" />
                    </div>
                    <div>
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
                    className="text-[11px] font-black text-white bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-white/[0.08] px-2.5 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    Preset Medan Kota
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Nama Kantor */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-white">
                      Nama Titik Kantor Presensi
                    </label>
                    <input
                      type="text"
                      required
                      value={officeGeofence.name}
                      onChange={(e) => setOfficeGeofence({ ...officeGeofence, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:bg-[#1E1E24] focus:outline-none"
                    />
                  </div>

                  {/* Alamat Lengkap */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-white">
                      Alamat Lengkap Kantor
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={officeGeofence.address}
                      onChange={(e) => setOfficeGeofence({ ...officeGeofence, address: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white focus:bg-[#1E1E24] focus:outline-none"
                    />
                  </div>

                  {/* Lat, Lon, Radius */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-white">
                        Latitude (Garis Lintang)
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={officeGeofence.latitude}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, latitude: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:bg-[#1E1E24] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-white">
                        Longitude (Garis Bujur)
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={officeGeofence.longitude}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, longitude: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:bg-[#1E1E24] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-white">
                        Radius Validasi (Meter)
                      </label>
                      <input
                        type="number"
                        min="10"
                        max="2000"
                        required
                        value={officeGeofence.radius_meters}
                        onChange={(e) => setOfficeGeofence({ ...officeGeofence, radius_meters: parseInt(e.target.value, 10) || 150 })}
                        className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:bg-[#1E1E24] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Radius Slider Range Helper */}
                  <div className="space-y-1 bg-[#18181D] p-3 rounded-xl border border-white/[0.08]">
                    <div className="flex justify-between items-center text-[11px] font-bold text-[#D4D4D8]">
                      <span>Rentang Toleransi Radius:</span>
                      <span className="text-white font-black">{officeGeofence.radius_meters} Meter</span>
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
                    <div className="flex justify-between gap-1 text-[10px] text-[#63636E]">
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
                    className="w-full py-3 px-4 rounded-xl border border-white/[0.08] bg-[#008F4C] hover:bg-[#10B981] active:scale-95 text-xs font-black text-white transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 hover:text-[#09090B]"
                  >
                    {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Simpan Perubahan Koordinat & Radius Kantor
                  </button>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Live Info Box & Visual Card (50%) */}
            <div className="space-y-5">
              
              {/* Preview Status Card */}
              <div className="bg-[#121216] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                  <Compass className="w-4 h-4 text-white" />
                  <h3 className="text-xs font-black text-white uppercase tracking-wide">
                    Status Titik Acuan Aktif
                  </h3>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="p-3 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-1">
                    <p className="font-bold text-white">{officeGeofence.name}</p>
                    <p className="text-[#A1A1AA] text-[11px] leading-relaxed">{officeGeofence.address}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 bg-[#18181D] border border-white/[0.08] rounded-lg">
                      <span className="text-[#A1A1AA] block font-medium">Latitude:</span>
                      <span className="font-mono font-black text-white">{officeGeofence.latitude}</span>
                    </div>
                    <div className="p-2.5 bg-[#18181D] border border-white/[0.08] rounded-lg">
                      <span className="text-[#A1A1AA] block font-medium">Longitude:</span>
                      <span className="font-mono font-black text-white">{officeGeofence.longitude}</span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-[#10B981]/10 border border-[#10B981]/25 rounded-lg flex items-center justify-between text-[11px]">
                    <span className="text-[#10B981] font-bold">Radius Toleransi Presensi:</span>
                    <span className="font-black text-[#10B981] bg-emerald-200/70 px-2 py-0.5 rounded border border-[#10B981]/40">
                      {officeGeofence.radius_meters} meter
                    </span>
                  </div>
                </div>

                <div className="pt-1">
                  <a
                    href={`https://www.google.com/maps?q=${officeGeofence.latitude},${officeGeofence.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-black text-white hover:bg-[#F59E0B]/25 transition-all cursor-pointer active:scale-95"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Koordinat di Google Maps
                  </a>
                </div>
              </div>

              {/* Petunjuk Geofence Dinamis */}
              <div className="bg-[#18181D] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-white" />
                  <h3 className="text-xs font-black text-white uppercase tracking-wide">
                    Petunjuk Validasi Geofence Dinamis
                  </h3>
                </div>
                <ul className="text-xs text-[#D4D4D8] font-medium space-y-2 list-disc list-inside">
                  <li>Peserta diwajibkan berada dalam lingkaran radius <strong className="font-black text-white">{officeGeofence.radius_meters} meter</strong> dari titik koordinat resmi ini saat menekan tombol presensi selfie.</li>
                  <li>Sistem secara otomatis menghitung jarak *Haversine* langsung dari sensor GPS perangkat peserta ke titik ini.</li>
                  <li>Jika kantor berpindah lokasi atau ada kendala sinyal GPS lemah di dalam gedung beton/lantai basement, Administrator cukup menaikkan radius toleransi menjadi 200m–300m secara langsung dari panel ini.</li>
                </ul>
              </div>

            </div>

          </div>
        </form>
      </div>
    </Layout>
  );
};

export default OfficeLocation;
