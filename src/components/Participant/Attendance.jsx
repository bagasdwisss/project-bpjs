import React, { useState, useEffect, useContext, useRef, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useDashboard } from '../../context/DashboardContext';
import { useToast } from '../../context/ToastContext';
import { 
  Calendar, Clock, MapPin, CheckCircle, 
  XCircle, AlertCircle, RefreshCw, X, ShieldCheck,
  Camera, Upload, FileText, QrCode, Calculator, Navigation,
  Sparkles, Check, AlertTriangle, Eye, ArrowRight, CalendarOff,
  WifiOff, CloudUpload, Shield, ZoomIn, Loader2
} from 'lucide-react';
import api from '../../services/api';
import CalculatorModal from '../Common/CalculatorModal';
import QRCodeModal from '../Common/QRCodeModal';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import HolidayDetailCard from '../Common/HolidayDetailCard';
import { ParticipantAttendanceSkeleton } from '../Common/PageSkeletons';
import { sanitizeAndWatermarkSelfie, SensorMotionChecker } from '../../utils/photoSanitizer';
import { analyzeVideoFrameForFace } from '../../utils/faceValidator';
import { saveOfflineAttendance, getOfflineAttendances, syncOfflineAttendanceQueue } from '../../utils/offlineQueue';
import { signRequest } from '../../utils/requestSigner';
import { getAuthoritativeTime } from '../../utils/trueTime';
import { captureNetworkProximityTelemetry } from '../../utils/networkProximity';

// Haversine distance calculator in meters (using standard ASCII identifiers)
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3; // metres
  const radLat1 = (lat1 * Math.PI) / 180;
  const radLat2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
};

// Distance formatter: if < 1000m display in meters, if >= 1000m display in km
const formatDistance = (meters) => {
  if (meters === null || meters === undefined || isNaN(meters)) return '-';
  const num = Number(meters);
  if (num < 1000) {
    return `${Math.round(num)} meter`;
  }
  const km = num / 1000;
  return `${km < 10 ? km.toFixed(2) : km.toFixed(1)} km`;
};

// Titik Default Kantor Resmi BPJSTK
const DEFAULT_OFFICE_LOCATION = {
  id: 1,
  name: 'Kantor Cabang BPJSTK Medan Kota',
  address: 'BPJSTK, Jl. Kapten Patimura No.334 Lantai 1, Darat, Kec. Medan Baru, Kota Medan, Sumatera Utara 20153',
  lat: 3.575556,
  lon: 98.665278,
  radiusMeters: 150
};

const Attendance = () => {
  const location = useLocation();
  const { user } = useContext(AuthContext);
  const { setRefreshNeeded } = useDashboard();
  const [historySearch, setHistorySearch] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setHistorySearch(q);
  }, [location.search]);

  // Navigation Tabs: 'presensi' or 'izin'
  const [activeTab, setActiveTab] = useState('presensi');

  // Modals
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  // Attendance State
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [notes, setNotes] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => getAuthoritativeTime());
  const { showToast } = useToast();
  const [attendanceHistory, setAttendanceHistory] = useState([]);

  // Time-Bank Overtime & Comp-Time Leave State (#48)
  const [timeBankBalance, setTimeBankBalance] = useState(0);
  const [timeBankTransactions, setTimeBankTransactions] = useState([]);
  const [claimHours, setClaimHours] = useState('');
  const [claimReason, setClaimReason] = useState('');
  const [claimingTimeBank, setClaimingTimeBank] = useState(false);

  const loadMyTimeBank = async () => {
    if (!user?.user_id) return;
    try {
      const [balRes, ledRes] = await Promise.all([
        api.get('/time-bank/my-balance', { skipCache: true }).catch(() => null),
        api.get(`/time-bank/ledger/${user.user_id}`, { skipCache: true }).catch(() => null)
      ]);
      if (balRes?.data?.success) {
        setTimeBankBalance(Number(balRes.data.balanceHours || 0));
      }
      if (ledRes?.data?.success) {
        setTimeBankTransactions(ledRes.data.transactions || []);
        if (ledRes.data.currentBalanceHours !== undefined) {
          setTimeBankBalance(Number(ledRes.data.currentBalanceHours || 0));
        }
      }
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    if (activeTab === 'izin' && user?.user_id) {
      loadMyTimeBank();
    }
  }, [activeTab, user?.user_id]);

  const handleClaimTimeBankLeave = async (e) => {
    e.preventDefault();
    if (claimingTimeBank) return;
    const parsed = parseFloat(claimHours);
    if (!Number.isFinite(parsed) || parsed <= 0 || !claimReason.trim()) {
      showToast('Masukkan jumlah jam klaim dan alasan cuti kompensasi.', 'warning');
      return;
    }
    try {
      setClaimingTimeBank(true);
      const res = await api.post('/time-bank/claim-leave', {
        hours: parsed,
        reason: claimReason.trim()
      });
      if (res.data?.success) {
        showToast(`Klaim cuti kompensasi ${parsed} jam berhasil! Sisa saldo: ${res.data.newBalance} jam.`, 'success');
        setClaimHours('');
        setClaimReason('');
        loadMyTimeBank();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal mengajukan klaim Time-Bank.', 'error');
    } finally {
      setClaimingTimeBank(false);
    }
  };

  // Dynamic Attendance Settings & Schedule State from Server
  const [dynamicSettings, setDynamicSettings] = useState(null);
  const [scheduleStatus, setScheduleStatus] = useState(null);
  const [holidaysList, setHolidaysList] = useState([]);

  // Dynamic Office Location(s) from Backend
  const [officeLocation, setOfficeLocation] = useState(DEFAULT_OFFICE_LOCATION);
  const [geofencesList, setGeofencesList] = useState([]);

  // Geofencing & Office Location State
  const [currentCoords, setCurrentCoords] = useState(null);
  const [distanceToOffice, setDistanceToOffice] = useState(null);
  const [isWithinRadius, setIsWithinRadius] = useState(false);
  const [isMockLocation, setIsMockLocation] = useState(false);
  const [locationAddress, setLocationAddress] = useState('');

  // Selfie Camera State
  const [cameraActive, setCameraActive] = useState(false);
  const [selfieImage, setSelfieImage] = useState(null);
  const [selfieZoomOpen, setSelfieZoomOpen] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceFeedback, setFaceFeedback] = useState({ status: 'initializing', message: 'Menyiapkan tampilan kamera...' });
  const [watermarkSig, setWatermarkSig] = useState(null);
  const [offlineCount, setOfflineCount] = useState(0);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const faceLoopRef = useRef(null);
  const validFrameStreakRef = useRef(0);
  const sensorCheckerRef = useRef(new SensorMotionChecker());

  // Leave / Cuti / Sakit Form State
  const [leaveType, setLeaveType] = useState('Sakit');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveProofUrl, setLeaveProofUrl] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [leaveHistory, setLeaveHistory] = useState([]);
  const [leaveSettings, setLeaveSettings] = useState({
    max_leave_days: 3,
    used_leave_days: 0,
    remaining_leave_days: 3,
    allowed_types: ['Sakit', 'Izin', 'Cuti', 'Keperluan Mendesak']
  });

  const loadLeaveSettings = async () => {
    try {
      const res = await api.get('/leaves/settings');
      if (res.data?.success && res.data.data) {
        setLeaveSettings(res.data.data);
      }
    } catch (err) {
      console.warn('Could not load leave settings:', err);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(getAuthoritativeTime());
    }, 1000);
    loadInitialData();

    getOfflineAttendances().then(items => setOfflineCount(items.length)).catch(() => {});
    const handleOnline = async () => {
      setIsOnline(true);
      try {
        const res = await syncOfflineAttendanceQueue(api);
        const remaining = await getOfflineAttendances();
        setOfflineCount(remaining.length);
        if (res?.synced > 0) {
          showToast(`${res.synced} presensi offline otomatis disinkronkan.`, 'success');
          loadAttendanceData();
          setRefreshNeeded();
        }
      } catch (_) {}
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);



  const loadOfficeLocation = async () => {
    try {
      const [geoRes, offRes] = await Promise.all([
        api.get('/geofences', { skipCache: true }).catch(() => ({ data: { data: [] } })),
        api.get('/participant/attendance/office', { skipCache: true }).catch(() => ({ data: {} }))
      ]);

      const activeGeos = (Array.isArray(geoRes.data?.data) ? geoRes.data.data : [])
        .filter((g) => g.is_active !== false)
        .map((g) => ({
          id: g.id,
          name: g.name || DEFAULT_OFFICE_LOCATION.name,
          address: g.address || DEFAULT_OFFICE_LOCATION.address,
          category: g.category || 'Kantor',
          lat: Number(g.latitude) || DEFAULT_OFFICE_LOCATION.lat,
          lon: Number(g.longitude) || DEFAULT_OFFICE_LOCATION.lon,
          radiusMeters: Number(g.radius_meters) || DEFAULT_OFFICE_LOCATION.radiusMeters
        }));

      if (activeGeos.length > 0) {
        setGeofencesList(activeGeos);
        const preferred =
          activeGeos.find((g) => String(g.category || '').toLowerCase() === 'kantor') ||
          activeGeos[0];
        setOfficeLocation(preferred);
        return;
      }

      const off = offRes.data?.data || offRes.data?.office;
      if (offRes.data?.success && off) {
        const single = {
          id: off.id || DEFAULT_OFFICE_LOCATION.id,
          name: off.name || DEFAULT_OFFICE_LOCATION.name,
          address: off.address || DEFAULT_OFFICE_LOCATION.address,
          category: off.category || 'Kantor',
          lat: Number(off.latitude) || DEFAULT_OFFICE_LOCATION.lat,
          lon: Number(off.longitude) || DEFAULT_OFFICE_LOCATION.lon,
          radiusMeters: Number(off.radius_meters) || DEFAULT_OFFICE_LOCATION.radiusMeters
        };
        setGeofencesList([single]);
        setOfficeLocation(single);
      }
    } catch (err) {
      console.warn('Could not load dynamic office location, using default:', err);
    }
  };

  const handleSelectGeofence = (selectedId) => {
    const found = geofencesList.find((g) => String(g.id) === String(selectedId));
    if (!found) return;
    setOfficeLocation(found);
    if (currentCoords) {
      const dist = calculateDistance(currentCoords.lat, currentCoords.lon, found.lat, found.lon);
      setDistanceToOffice(dist);
      setIsWithinRadius(dist <= found.radiusMeters);
    }
  };

  const loadAttendanceSettings = async () => {
    try {
      const res = await api.get('/participant/attendance/settings');
      if (res.data?.success && res.data.data) {
        setDynamicSettings(res.data.data.settings);
        setScheduleStatus({
          isAllowedToday: res.data.data.isAllowedToday,
          blockReason: res.data.data.blockReason,
          blockMessage: res.data.data.blockMessage,
          isWeekend: res.data.data.isWeekend,
          holiday: res.data.data.holiday
        });
      }
    } catch (err) {
      console.warn('Could not load attendance settings:', err);
    }
  };

  const loadHolidaysList = async () => {
    try {
      const res = await api.get('/participant/attendance/holidays');
      if (res.data?.success) {
        setHolidaysList(res.data.data || []);
      }
    } catch (err) {
      console.warn('Could not load holidays:', err);
    }
  };

  const loadInitialData = async () => {
    try {
      await Promise.all([
        loadOfficeLocation(),
        loadAttendanceSettings(),
        loadHolidaysList(),
        loadAttendanceData(),
        loadLeaveSettings(),
        loadLeaveHistory()
      ]);
    } finally {
      setInitialLoading(false);
    }
  };

  const loadAttendanceData = async () => {
    try {
      const res = await api.get('/participant/attendance');
      if (res.data?.success) {
        const records = res.data.data || [];
        setAttendanceHistory(records);

        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
        const todayRec = records.find(r => {
          const recDate = r.attendance_date
            ? (typeof r.attendance_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.attendance_date)
              ? r.attendance_date
              : new Date(r.attendance_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
            : '';
          return recDate === todayStr;
        });

        if (todayRec) {
          setAttendanceStatus({
            id: todayRec.attendance_id,
            status: todayRec.status,
            checkIn: todayRec.check_in_time,
            notes: todayRec.notes,
            location: todayRec.location_address || todayRec.location_coordinates,
            selfie: todayRec.selfie_image_url
          });
        } else {
          setAttendanceStatus({ status: 'pending' });
        }
      }
    } catch (error) {
      console.error('Error loading attendance records:', error);
    }
  };

  const loadLeaveHistory = async () => {
    try {
      const res = await api.get('/leaves/my');
      if (res.data?.success) {
        setLeaveHistory(res.data.data || []);
      }
    } catch (err) {
      console.error('Error loading leave history:', err);
    }
  };

  // GPS & Anti-Fake GPS Detection
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Perangkat tidak mendukung geolokasi GPS.', 'error');
      return;
    }

    setCheckingLocation(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;
        const speed = pos.coords.speed;
        const altitude = pos.coords.altitude;

        // Anti-Fake GPS Heuristic Check:
        const mockDetected = accuracy < 1 || (speed === 0 && altitude === 0 && accuracy === 0);
        setIsMockLocation(mockDetected);

        setCurrentCoords({ lat, lon, accuracy });

        // Calculate distance to active BPJS office
        const dist = calculateDistance(lat, lon, officeLocation.lat, officeLocation.lon);
        setDistanceToOffice(dist);
        setIsWithinRadius(dist <= officeLocation.radiusMeters);

        // Reverse Geocode
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=id&zoom=18`);
          if (res.ok) {
            const data = await res.json();
            setLocationAddress(data.display_name || `${lat.toFixed(6)}, ${lon.toFixed(6)}`);
          } else {
            setLocationAddress(`${lat.toFixed(6)}, ${lon.toFixed(6)}`);
          }
        } catch {
          setLocationAddress(`${lat.toFixed(6)}, ${lon.toFixed(6)}`);
        }

        setCheckingLocation(false);
        showToast('Lokasi GPS berhasil dikonfirmasi.', 'success');
      },
      (err) => {
        setCheckingLocation(false);
        showToast('Gagal mendeteksi GPS: Pastikan izin lokasi perangkat telah diaktifkan.', 'error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  };

  const stopCamera = () => {
    if (faceLoopRef.current) {
      clearInterval(faceLoopRef.current);
      faceLoopRef.current = null;
    }
    validFrameStreakRef.current = 0;
    sensorCheckerRef.current.stop();
    const video = videoRef.current;
    if (video && video.srcObject) {
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
    setCameraActive(false);
    setFaceDetected(false);
  };

  useEffect(() => {
    return () => {
      if (faceLoopRef.current) clearInterval(faceLoopRef.current);
      sensorCheckerRef.current.stop();
      const video = videoRef.current;
      if (video && video.srcObject) {
        video.srcObject.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Camera Selfie (HD Non-Mirror) & Real Pixel/Face Validation Loop
  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Browser atau perangkat Anda tidak mendukung akses kamera langsung.', 'error');
      return;
    }

    stopCamera();
    setCameraActive(true);
    setFaceDetected(false);
    setFaceFeedback({ status: 'initializing', message: 'Mengaktifkan kamera HD...' });
    validFrameStreakRef.current = 0;
    sensorCheckerRef.current.start();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 960, min: 480 },
          facingMode: 'user'
        },
        audio: false
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});

        // Live 250ms real face & anti-black-screen validator loop
        let busy = false;
        faceLoopRef.current = setInterval(async () => {
          if (busy || !videoRef.current) return;
          busy = true;
          try {
            const res = await analyzeVideoFrameForFace(videoRef.current);
            setFaceFeedback({ status: res.status, message: res.message });
            if (res.valid) {
              validFrameStreakRef.current = Math.min(validFrameStreakRef.current + 1, 5);
              if (validFrameStreakRef.current >= 2) {
                setFaceDetected(true);
              }
            } else {
              validFrameStreakRef.current = 0;
              setFaceDetected(false);
            }
          } catch {
            validFrameStreakRef.current = 0;
            setFaceDetected(false);
          } finally {
            busy = false;
          }
        }, 250);
      }
    } catch (err) {
      console.warn('Camera stream error:', err);
      stopCamera();
      showToast('Gagal mengakses kamera. Pastikan izin kamera pada browser telah diaktifkan.', 'error');
    }
  };

  const capturePhoto = async () => {
    if (capturingPhoto) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth || video.readyState < 2) {
      showToast('Stream kamera belum siap. Mohon tunggu sebentar.', 'warning');
      return;
    }

    setCapturingPhoto(true);
    try {
      // Final synchronous frame check right at capture moment (blocks dark/covered lens!)
      const finalCheck = await analyzeVideoFrameForFace(video);
      if (!finalCheck.valid) {
        setFaceDetected(false);
        setFaceFeedback({ status: finalCheck.status, message: finalCheck.message });
        showToast(finalCheck.message || 'Wajah belum terdeteksi dengan jelas di kamera.', 'warning');
        return;
      }

      const sanitized = await sanitizeAndWatermarkSelfie({
        imageSource: video,
        userName: user?.full_name || 'Peserta',
        userNim: user?.unique_id || '',
        coordinates: currentCoords ? `${currentCoords.lat.toFixed(6)}, ${currentCoords.lon.toFixed(6)}` : null,
        distanceMeters: distanceToOffice,
        maxDimension: 1280
      });

      setSelfieImage(sanitized.dataUri);
      setWatermarkSig(sanitized.watermarkSignature);
      stopCamera();
      showToast('Foto wajah HD (non-mirror) berhasil diambil & diberi watermark resmi!', 'success');
    } catch (e) {
      console.error('Sanitization error:', e);
      showToast('Gagal memproses frame kamera.', 'error');
    } finally {
      setCapturingPhoto(false);
    }
  };

  // Check In Execution with Anti-Mock & Offline Sync Support (Features 1 & 20)
  const handleCheckIn = async () => {
    if (loading) return;
    if (attendanceStatus && attendanceStatus.status !== 'pending' && attendanceStatus.status !== 'Alfa') {
      showToast('Anda sudah melakukan absensi hari ini.', 'error');
      return;
    }

    if (!currentCoords) {
      showToast('Wajib mendeteksi lokasi GPS terlebih dahulu.', 'error');
      return;
    }

    if (scheduleStatus && !scheduleStatus.isAllowedToday) {
      showToast(scheduleStatus.blockMessage || 'Presensi tidak dapat dilakukan saat ini.', 'error');
      return;
    }

    if (!selfieImage) {
      showToast('Wajib mengambil foto selfie verifikasi wajah.', 'error');
      return;
    }

    const isLapanganPlacement = String(user?.penempatan || '').trim().toLowerCase() === 'lapangan';
    if (!isLapanganPlacement && !isWithinRadius) {
      showToast(
        `Lokasi Anda (${formatDistance(distanceToOffice)}) berada di luar radius sah ${officeLocation.name} (maksimal ${officeLocation.radiusMeters || 150} meter).`,
        'error'
      );
      return;
    }

    setLoading(true);
    let checkInPayload = null;

    try {
      const authoritativeNow = getAuthoritativeTime();
      let status = 'Hadir';
      if (dynamicSettings) {
        const ontimeLimitStr = String(dynamicSettings.work_ontime_limit || '08:00').substring(0, 5);
        const [oH, oM] = ontimeLimitStr.split(':').map(Number);
        const limitMinutes = oH * 60 + oM + (parseInt(dynamicSettings.late_tolerance_minutes, 10) || 0);

        const nowMinutes = authoritativeNow.getHours() * 60 + authoritativeNow.getMinutes();
        status = nowMinutes > limitMinutes ? 'Terlambat' : 'Hadir';
      } else {
        const currentHour = authoritativeNow.getHours();
        const currentMinute = authoritativeNow.getMinutes();
        status = (currentHour > 8 || (currentHour === 8 && currentMinute > 0)) ? 'Terlambat' : 'Hadir';
      }

      // Feature 1: Anti-Mock Sensor Telemetry Cross-Check
      const telemetry = sensorCheckerRef.current.getTelemetry(currentCoords);
      // Feature: Network BSSID & Wi-Fi Proximity Triangulation Validator
      let netTelemetry = null;
      try {
        netTelemetry = await captureNetworkProximityTelemetry();
      } catch (netErr) {
        console.warn('Network proximity telemetry error:', netErr);
      }

      const payload = {
        status,
        notes: notes || (isWithinRadius ? `Presensi dalam radius ${officeLocation.name}` : 'Presensi di luar radius kantor resmi (Verifikasi Koordinator)'),
        coordinates: `${currentCoords.lat},${currentCoords.lon}`,
        address: locationAddress || officeLocation.address,
        device_info: navigator.userAgent,
        selfie_image_url: selfieImage,
        geofence_id: officeLocation.id || 1,
        distance_meters: distanceToOffice !== null ? distanceToOffice : 0,
        is_mock_location: isMockLocation || telemetry.mock_detected,
        watermark_signature: watermarkSig,
        sensor_telemetry: telemetry,
        network_telemetry: netTelemetry,
        client_timestamp: authoritativeNow.toISOString()
      };
      checkInPayload = payload;

      // Feature 20: PWA Offline Attendance Queue
      if (!navigator.onLine) {
        await saveOfflineAttendance(payload);
        const items = await getOfflineAttendances();
        setOfflineCount(items.length);
        showToast('Luar Jaringan: Presensi tersimpan di antrean PWA Offline. Akan tersinkron otomatis saat internet kembali tersambung.', 'info');
        setLoading(false);
        return;
      }

      // Feature 2: Time-Stamped HMAC Request Signing (Anti-Replay Attack)
      const signedHeaders = await signRequest('POST', '/api/participant/attendance/check-in', payload);
      const res = await api.post('/participant/attendance/check-in', payload, { headers: signedHeaders });

      if (res.data?.success) {
        showToast('Presensi selfie & GPS berhasil dicatat!', 'success');
        setAttendanceStatus({
          id: res.data.data.attendance_id,
          status: res.data.data.status || status,
          checkIn: res.data.data.check_in_time,
          notes: res.data.data.notes,
          location: locationAddress || officeLocation.address,
          selfie: selfieImage
        });
        await loadAttendanceData();
        setRefreshNeeded();
      } else {
        throw new Error(res.data?.message || 'Gagal menyimpan absensi');
      }
    } catch (err) {
      // Fallback to offline queue if network disconnected midway — preserve full telemetry, status & authoritative client_timestamp
      if (!navigator.onLine || err.message === 'Network Error' || !err.response) {
        try {
          await saveOfflineAttendance(
            checkInPayload || {
              status: 'Hadir',
              notes,
              coordinates: `${currentCoords.lat},${currentCoords.lon}`,
              address: locationAddress || officeLocation.address,
              device_info: navigator.userAgent,
              selfie_image_url: selfieImage,
              geofence_id: officeLocation.id || 1,
              distance_meters: distanceToOffice !== null ? distanceToOffice : 0,
              is_mock_location: isMockLocation,
              watermark_signature: watermarkSig,
              client_timestamp: getAuthoritativeTime().toISOString()
            }
          );
          const items = await getOfflineAttendances();
          setOfflineCount(items.length);
          showToast('Koneksi terputus: Presensi Anda aman tersimpan di antrean lokal (PWA Offline Queue).', 'info');
          return;
        } catch (e) {
          // ignore
        }
      }
      showToast(err.response?.data?.message || err.message || 'Terjadi kesalahan check-in', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Map of dates where the user already has valid attendance (blocks leave submission on those dates)
  const attendedDatesMap = useMemo(() => {
    const map = {};
    (attendanceHistory || []).forEach((rec) => {
      const st = String(rec.status || '').toLowerCase();
      if (!st || st === 'alfa' || st === 'alpa' || st === 'ditolak') return;
      const iso = typeof rec.attendance_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.attendance_date)
        ? rec.attendance_date
        : (rec.attendance_date ? new Date(rec.attendance_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '');
      if (iso) {
        map[iso] = `Anda sudah melakukan presensi (${rec.status}) pada tanggal ini`;
      }
    });
    return map;
  }, [attendanceHistory]);

  // Fast holiday lookup map by ISO date (full list for calendar & validation)
  const holidaysByIso = useMemo(() => {
    const map = new Map();
    (holidaysList || []).forEach((h) => {
      const iso = typeof h.holiday_date === 'string'
        ? h.holiday_date.slice(0, 10)
        : (h.holiday_date ? new Date(h.holiday_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '');
      if (iso) map.set(iso, h);
    });
    return map;
  }, [holidaysList]);

  // Only upcoming holidays (today and future in Asia/Jakarta WIB) for the Presensi Holiday Card
  const upcomingHolidays = useMemo(() => {
    const todayWib = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    return (holidaysList || []).filter((h) => {
      const iso = typeof h.holiday_date === 'string'
        ? h.holiday_date.slice(0, 10)
        : (h.holiday_date ? new Date(h.holiday_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '');
      return iso >= todayWib;
    });
  }, [holidaysList]);

  // Live frontend validation for leave date range (weekends, national holidays, already attended, overlap)
  const leaveValidationError = useMemo(() => {
    if (!leaveStartDate || !leaveEndDate) return null;
    if (leaveEndDate < leaveStartDate) {
      return 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
    }

    const allowWeekend = Boolean(dynamicSettings?.allow_weekend);
    const [sy, sm, sd] = leaveStartDate.split('-').map(Number);
    const [ey, em, ed] = leaveEndDate.split('-').map(Number);
    const cur = new Date(Date.UTC(sy, sm - 1, sd));
    const end = new Date(Date.UTC(ey, em - 1, ed));

    let count = 0;
    while (cur <= end && count < 61) {
      const iso = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}-${String(cur.getUTCDate()).padStart(2, '0')}`;
      const dow = cur.getUTCDay();
      const labelIndo = cur.toLocaleDateString('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      });

      if (!allowWeekend && (dow === 0 || dow === 6)) {
        return `Tidak dapat mengajukan cuti/izin pada ${labelIndo} karena merupakan akhir pekan (batas hari kerja Senin–Jumat).`;
      }
      if (holidaysByIso.has(iso)) {
        const hol = holidaysByIso.get(iso);
        return `Tidak dapat mengajukan cuti/izin pada ${labelIndo} karena merupakan ${hol.holiday_type || 'Hari Libur'} (${hol.holiday_name}). Kehadiran dan laporan harian tidak perlu diisi.`;
      }
      if (attendedDatesMap[iso]) {
        return `Tidak dapat mengajukan cuti/izin pada ${labelIndo}: ${attendedDatesMap[iso]}.`;
      }

      cur.setUTCDate(cur.getUTCDate() + 1);
      count++;
    }

    if (count > 60) {
      return 'Rentang tanggal pengajuan maksimal 60 hari.';
    }

    const overlapping = (leaveHistory || []).find((lv) => {
      if (!['Pending', 'Disetujui'].includes(lv.status)) return false;
      const lvStart = typeof lv.start_date === 'string' ? lv.start_date.slice(0, 10) : new Date(lv.start_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      const lvEnd = typeof lv.end_date === 'string' ? lv.end_date.slice(0, 10) : new Date(lv.end_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      return lvStart <= leaveEndDate && lvEnd >= leaveStartDate;
    });
    if (overlapping) {
      return `Anda sudah memiliki pengajuan ${overlapping.leave_type} berstatus ${overlapping.status} pada rentang tanggal tersebut.`;
    }

    return null;
  }, [leaveStartDate, leaveEndDate, dynamicSettings, holidaysByIso, attendedDatesMap, leaveHistory]);

  // Leave submission handler
  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (submittingLeave) return;
    if (!leaveStartDate || !leaveEndDate || !leaveReason.trim()) {
      showToast('Mohon lengkapi semua kolom permohonan.', 'error');
      return;
    }

    if (leaveValidationError) {
      showToast(leaveValidationError, 'error');
      return;
    }

    if (leaveType === 'Sakit' && !leaveProofUrl) {
      showToast('Untuk pengajuan izin Sakit, wajib melampirkan foto atau PDF surat keterangan dokter.', 'error');
      return;
    }

    const isCutiOrIzin = leaveType === 'Cuti' || leaveType === 'Izin';
    const maxMonthlyQuota = leaveSettings.max_monthly_quota ?? leaveSettings.max_leave_days ?? 3;
    const remainingQuota = leaveSettings.remaining_monthly_quota !== undefined ? leaveSettings.remaining_monthly_quota : leaveSettings.remaining_leave_days;
    if (isCutiOrIzin && remainingQuota <= 0) {
      showToast(`Batas kuota pengajuan cuti/izin Anda untuk bulan ini telah habis (Maksimal ${maxMonthlyQuota} kali per bulan).`, 'error');
      return;
    }

    setSubmittingLeave(true);

    try {
      const res = await api.post('/leaves', {
        leave_type: leaveType,
        start_date: leaveStartDate,
        end_date: leaveEndDate,
        reason: leaveReason,
        proof_file_url: leaveProofUrl || null
      });

      if (res.data?.success) {
        showToast('Permohonan izin/sakit berhasil diajukan ke Koordinator!', 'success');
        setLeaveStartDate('');
        setLeaveEndDate('');
        setLeaveReason('');
        setLeaveProofUrl('');
        loadLeaveHistory();
        loadLeaveSettings();
        setRefreshNeeded();
      } else {
        throw new Error(res.data?.message || 'Gagal mengirim permohonan');
      }
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Gagal mengirim permohonan', 'error');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const getStatusBadge = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'hadir') return <span className="text-[11px] font-black bg-[#10B981]/15 text-white px-3 py-1 rounded-full border border-white/[0.08]">Hadir</span>;
    if (s === 'terlambat') return <span className="text-[11px] font-black bg-[#F59E0B]/15 text-white px-3 py-1 rounded-full border border-white/[0.08]">Terlambat</span>;
    if (s === 'izin') return <span className="text-[11px] font-black bg-[#8B5CF6]/15 text-white px-3 py-1 rounded-full border border-white/[0.08]">Izin</span>;
    if (s === 'sakit') return <span className="text-[11px] font-black bg-[#E85432]/15 text-white px-3 py-1 rounded-full border border-white/[0.08]">Sakit</span>;
    if (s === 'alfa') return <span className="text-[11px] font-black bg-[#E85432]/20 text-[#FCA5A5] px-3 py-1 rounded-full border border-white/[0.08]">Alfa</span>;
    return <span className="text-[11px] font-black bg-[#1E1E24] text-[#D4D4D8] px-3 py-1 rounded-full border border-white/[0.08]">Belum Absen</span>;
  };

  if (initialLoading) {
    return (
      <Layout>
        <ParticipantAttendanceSkeleton />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Top Header with Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Presensi &amp; Manajemen Kehadiran
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-medium max-w-2xl leading-relaxed">
              Geofencing Multi-Titik Kantor &amp; Lapangan Binaan BPJSTK
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCalcModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 font-black text-xs text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>Kalkulator Iuran</span>
            </button>
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 font-black text-xs text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>QR Referral BPU</span>
            </button>
          </div>
        </div>

        {/* Offline Queue Notification Bar (Feature 20) */}
        {(!isOnline || offlineCount > 0) && (
          <div className="bg-[#F59E0B]/15 border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#18181D] text-white flex items-center justify-center shrink-0">
                {!isOnline ? <WifiOff className="w-5 h-5 text-rose-400" /> : <CloudUpload className="w-5 h-5 text-[#9AE636]" />}
              </div>
              <div>
                <p className="font-black text-xs sm:text-sm text-white">
                  {!isOnline ? 'Mode Luar Jaringan (Offline PWA) Aktif' : 'Antrean Presensi Offline Tersimpan'}
                </p>
                <p className="text-[11px] text-[#D4D4D8]">
                  {offlineCount > 0 
                    ? `Terdapat ${offlineCount} data presensi tersimpan di perangkat lokal Anda.` 
                    : 'Anda tetap dapat melakukan presensi selfie di daerah pelosok tanpa internet.'}
                </p>
              </div>
            </div>
            {offlineCount > 0 && isOnline && (
              <button
                onClick={async () => {
                  if (syncingOffline) return;
                  setSyncingOffline(true);
                  try {
                    const res = await syncOfflineAttendanceQueue(api);
                    if (res.synced > 0) {
                      showToast(`${res.synced} presensi offline berhasil disinkronkan!`, 'success');
                      await loadAttendanceData();
                    }
                    const pending = await getOfflineAttendances();
                    setOfflineCount(pending.length);
                  } finally {
                    setSyncingOffline(false);
                  }
                }}
                disabled={syncingOffline}
                className="w-full sm:w-auto px-4 py-2 bg-[#008F4C] hover:bg-[#10B981] border border-white/[0.08] rounded-xl font-black text-xs text-white flex items-center justify-center gap-2 active:scale-95 transition hover:text-[#09090B]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                <span>{syncingOffline ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
              </button>
            )}
          </div>
        )}

        {/* Tab Switcher - Fully Responsive on Mobile */}
        <div className="flex flex-col sm:flex-row gap-2 border-b border-white/[0.08] pb-1.5">
          <button
            onClick={() => setActiveTab('presensi')}
            className={`w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/[0.08] font-black text-xs transition-all text-center ${
              activeTab === 'presensi'
                ? 'bg-[#10B981]/15 text-white'
                : 'bg-[#121216] text-[#A1A1AA] hover:bg-[#1E1E24]'
            }`}
          >
            Presensi Masuk & Geofencing
          </button>
          <button
            onClick={() => setActiveTab('izin')}
            className={`w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/[0.08] font-black text-xs transition-all text-center ${
              activeTab === 'izin'
                ? 'bg-[#E85432]/15 text-white'
                : 'bg-[#121216] text-[#A1A1AA] hover:bg-[#1E1E24]'
            }`}
          >
            Pengajuan Izin, Cuti & Sakit
          </button>
        </div>

        {/* TAB 1: PRESENSI MASUK & GEOFENCING — Balanced 2-Row Bento Grid */}
        {activeTab === 'presensi' && (
          <div className="space-y-5 sm:space-y-6">
            {/* Row 1: Clock/GPS Check-in + Selfie Biometric Verification (Aligned Height) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
              {/* Left Card: Clock & Check-in Bento */}
              <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white p-4 sm:p-6 flex flex-col justify-between gap-4 min-w-0 h-full">
                <div className="space-y-4">
                  {/* Dynamic Schedule Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#18181D]/90 border border-white/[0.08] text-[11px] font-black text-white">
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      Jam Masuk: {dynamicSettings?.work_start_time?.substring(0, 5) || '07:00'} - {dynamicSettings?.work_ontime_limit?.substring(0, 5) || '08:00'} WIB
                    </span>
                    <span className="bg-[#10B981]/15 text-[#10B981] px-2 py-0.5 rounded-md border border-[#10B981]/30 text-[10px] shrink-0">
                      Senin - Jumat
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-[#A1A1AA]">
                        Waktu Server Resmi
                      </span>
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10B981] opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10B981]"></span>
                      </span>
                    </div>

                    <p className="text-4xl sm:text-5xl font-black tracking-tight text-white tabular-nums">
                      {currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </p>
                    <p className="text-xs font-bold text-[#E4E4E7] mt-1">
                      {currentTime.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                  </div>

                  {/* Holiday or Weekend Lock Alert Banner */}
                  {scheduleStatus && !scheduleStatus.isAllowedToday && (
                    <div className="bg-[#E85432]/15 p-3.5 rounded-xl border border-[#E85432]/30 space-y-1">
                      <div className="flex items-center gap-2">
                        <CalendarOff className="w-4 h-4 text-[#FCA5A5] shrink-0" />
                        <span className="text-xs font-black uppercase tracking-wider text-white">
                          {scheduleStatus.blockReason === 'weekend' 
                            ? 'Libur Akhir Pekan (Sabtu/Minggu)' 
                            : scheduleStatus.blockReason === 'holiday' 
                            ? `Hari Libur: ${scheduleStatus.holiday?.holiday_name}` 
                            : scheduleStatus.blockReason === 'before_start' 
                            ? 'Presensi Belum Dibuka' 
                            : 'Presensi Ditutup'}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#E4E4E7] leading-snug">
                        {scheduleStatus.blockMessage}
                      </p>
                    </div>
                  )}

                  {/* Status Hari Ini Card */}
                  <div className="bg-[#121216] p-4 rounded-xl border border-white/[0.08] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span>Status Hari Ini:</span>
                      <div>{getStatusBadge(attendanceStatus?.status)}</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#D4D4D8]">
                      <span>Waktu Check-in:</span>
                      <span className="font-mono font-black text-white tabular-nums">{attendanceStatus?.checkIn || '-'}</span>
                    </div>
                    {attendanceStatus?.location && (
                      <div className="text-[11px] text-[#A1A1AA] truncate pt-1.5 border-t border-white/[0.06] flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-[#10B981] shrink-0" />
                        <span className="truncate">{attendanceStatus.location}</span>
                      </div>
                    )}
                  </div>

                  {/* Lokasi Kantor Acuan Presensi Resmi */}
                  <div className="bg-[#121216] p-4 rounded-xl border border-white/[0.08] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-lg bg-[#8B5CF6]/15 border border-white/[0.08] flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4 text-[#A78BFA]" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] block">Titik Kantor Presensi</span>
                          <h3 className="text-xs font-black text-white truncate">{officeLocation.name}</h3>
                        </div>
                      </div>
                      <span className="text-[10px] font-black bg-[#10B981]/15 text-[#10B981] px-2.5 py-0.5 rounded-full border border-[#10B981]/30 shrink-0 tabular-nums">
                        Radius {officeLocation.radiusMeters}m
                      </span>
                    </div>
                    {geofencesList.length > 1 && (
                      <div className="pt-1">
                        <NeoSelect
                          label="Pilih Titik Lokasi Geofence"
                          value={String(officeLocation.id)}
                          onChange={(e) => handleSelectGeofence(e.target.value)}
                          placeholder=""
                          searchable={geofencesList.length > 5}
                          options={geofencesList.map((g) => ({
                            value: String(g.id),
                            label: `${g.name} (${g.radiusMeters}m)`
                          }))}
                        />
                      </div>
                    )}
                    <p className="text-[11px] text-[#D4D4D8] font-medium leading-relaxed bg-[#18181D] p-2.5 rounded-lg border border-white/[0.06]">
                      {officeLocation.address}
                    </p>
                  </div>

                  {/* GPS Detection Bar */}
                  <div className="bg-[#121216] p-3.5 rounded-xl border border-white/[0.08] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">Verifikasi Koordinat GPS</span>
                      <button
                        type="button"
                        onClick={handleDetectLocation}
                        disabled={checkingLocation}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/[0.08] bg-[#008F4C] hover:bg-[#10B981] font-black text-[11px] text-white cursor-pointer hover:text-[#09090B] transition-colors shrink-0"
                      >
                        <RefreshCw className={`w-3 h-3 shrink-0 ${checkingLocation ? 'animate-spin' : ''}`} />
                        <span>{checkingLocation ? 'Mencari...' : 'Deteksi GPS'}</span>
                      </button>
                    </div>

                    {currentCoords ? (
                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[#A1A1AA] font-bold">Jarak ke Kantor BPJSTK:</span>
                          <strong className={`font-black text-xs tabular-nums ${isWithinRadius ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                            {formatDistance(distanceToOffice)}
                          </strong>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[#A1A1AA] font-bold">Status Keberadaan:</span>
                          <span className={`px-2 py-0.5 rounded font-black border border-white/[0.08] text-[10px] ${
                            isWithinRadius ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-[#F59E0B]/15 text-[#F59E0B]'
                          }`}>
                            {isWithinRadius ? 'Dalam Radius Kantor (Valid)' : 'Di Luar Radius Kantor'}
                          </span>
                        </div>
                        {isMockLocation && (
                          <div className="p-2 bg-[#E85432]/15 border border-[#E85432]/40 rounded-lg text-[#FCA5A5] font-bold text-[10px] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#E85432] shrink-0" />
                            <span>Peringatan: Terdeteksi kemungkinan Mock Location / Fake GPS!</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#A1A1AA] font-medium">Klik &quot;Deteksi GPS&quot; untuk mengukur jarak keberadaan Anda ke kantor BPJSTK Medan.</p>
                    )}
                  </div>
                </div>

                {/* Smart Submit Button — Gray & Disabled until both GPS & Selfie are fulfilled */}
                {(() => {
                  const alreadyCheckedIn = Boolean(attendanceStatus && attendanceStatus.status !== 'pending' && attendanceStatus.status !== 'Alfa');
                  const isScheduleBlocked = Boolean(scheduleStatus && !scheduleStatus.isAllowedToday);
                  const missingGps = !currentCoords;
                  const missingSelfie = !selfieImage;
                  const isDisabled = loading || alreadyCheckedIn || isScheduleBlocked || missingGps || missingSelfie;

                  let buttonText = 'Konfirmasi Presensi Selfie & GPS';
                  if (loading) {
                    buttonText = 'Memproses Presensi...';
                  } else if (alreadyCheckedIn) {
                    buttonText = 'Sudah Melakukan Presensi Hari Ini';
                  } else if (isScheduleBlocked) {
                    buttonText = scheduleStatus.blockReason === 'weekend'
                      ? 'Presensi Tutup (Akhir Pekan)'
                      : scheduleStatus.blockReason === 'holiday'
                        ? `Presensi Tutup (${scheduleStatus.holiday?.holiday_name})`
                        : 'Presensi Tutup (Di Luar Jam Kerja)';
                  } else if (missingGps && missingSelfie) {
                    buttonText = 'Ambil Foto Selfie & Deteksi GPS Terlebih Dahulu';
                  } else if (missingGps) {
                    buttonText = 'Tekan Tombol Deteksi GPS Terlebih Dahulu';
                  } else if (missingSelfie) {
                    buttonText = 'Ambil Foto Selfie Terlebih Dahulu';
                  }

                  return (
                    <button
                      type="button"
                      onClick={handleCheckIn}
                      disabled={isDisabled}
                      className={`multiline whitespace-normal text-center w-full py-3.5 px-4 font-black rounded-xl text-xs transition-all flex items-center justify-center gap-2 border ${
                        isDisabled
                          ? 'bg-[#27272A] text-[#A1A1AA] border-white/[0.1] cursor-not-allowed'
                          : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] border-[#10B981]/40 shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer active:scale-[0.99]'
                      }`}
                    >
                      {loading ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-current shrink-0" />
                      ) : isDisabled ? (
                        <AlertCircle className="w-4 h-4 text-current shrink-0" />
                      ) : (
                        <CheckCircle className="w-4 h-4 text-current shrink-0" />
                      )}
                      <span>{buttonText}</span>
                    </button>
                  );
                })()}
              </div>

              {/* Right Card: Selfie Camera & Field Notes */}
              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4 min-w-0 h-full">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4 text-[#A78BFA]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-sm text-white truncate">Presensi Selfie &amp; Deteksi Wajah</h3>
                      <p className="text-[11px] text-[#A1A1AA] truncate">Kamera HD Non-Mirror (Anti-Layar Gelap &amp; Fake GPS)</p>
                    </div>
                  </div>
                  {selfieImage && (
                    <span className="text-[10px] font-black bg-[#10B981]/15 text-[#10B981] px-2.5 py-1 rounded-full border border-[#10B981]/30 shrink-0">
                      Wajah Terverifikasi
                    </span>
                  )}
                </div>

                {/* Camera Viewport or Snapshot Preview */}
                <div className="flex-1 flex flex-col items-center justify-center p-4 bg-[#18181D] border border-dashed border-white/[0.1] rounded-xl relative min-h-[260px]">
                  {cameraActive ? (
                    <div className="relative w-full max-w-[360px] aspect-[4/3] rounded-xl overflow-hidden border border-white/[0.12] bg-[#09090B]">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {/* Real Face & Anti-Darkness Guide Overlay */}
                      <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-between p-3">
                        <div className={`w-40 sm:w-44 h-48 sm:h-52 my-auto border-2 border-dashed rounded-full transition-colors duration-200 ${
                          faceDetected
                            ? 'border-[#10B981] shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                            : faceFeedback.status === 'dark'
                              ? 'border-[#E85432]'
                              : 'border-[#F59E0B]/70'
                        }`} />
                        <span className={`text-[10px] font-black px-3 py-1 rounded-full backdrop-blur-md border text-center max-w-full truncate ${
                          faceDetected
                            ? 'bg-[#008F4C]/90 text-white border-[#10B981]'
                            : faceFeedback.status === 'dark'
                              ? 'bg-[#E85432]/90 text-white border-[#FCA5A5]/40'
                              : 'bg-[#09090B]/85 text-[#FDE68A] border-[#F59E0B]/40'
                        }`}>
                          {faceDetected ? 'Wajah Terdeteksi ✓' : faceFeedback.message}
                        </span>
                      </div>
                      <canvas ref={canvasRef} className="hidden" />
                    </div>
                  ) : selfieImage ? (
                    <div className="flex flex-col items-center gap-2.5 w-full">
                      <button
                        type="button"
                        onClick={() => setSelfieZoomOpen(true)}
                        title="Klik untuk memperbesar foto"
                        className="group relative w-full max-w-[360px] aspect-[4/3] rounded-xl overflow-hidden border border-white/[0.12] bg-[#09090B] cursor-pointer"
                      >
                        <img src={selfieImage} alt="Selfie Presensi HD" decoding="async" className="w-full h-full object-contain bg-[#09090B]" />
                        <div className="absolute top-2 right-2 bg-[#09090B]/75 backdrop-blur-sm text-white p-1.5 rounded-lg border border-white/[0.12] opacity-85 group-hover:opacity-100 transition">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </div>
                        <div className="absolute bottom-2 right-2 bg-[#008F4C] text-white p-1 rounded-full border border-[#10B981]">
                          <Check className="w-3 h-3" />
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[10px] font-black text-white">
                        <Shield className="w-3 h-3 text-[#A78BFA] shrink-0" />
                        <span>HD Non-Mirror &amp; Watermark Tersemat</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center space-y-2 py-4">
                      <Camera className="w-10 h-10 text-[#63636E] mx-auto" />
                      <p className="text-xs font-bold text-[#A1A1AA]">Kamera belum diaktifkan</p>
                      <p className="text-[11px] text-[#A1A1AA] max-w-xs mx-auto">
                        Wajib mengambil foto selfie langsung (HD, non-mirror) saat berada di lokasi penugasan.
                      </p>
                    </div>
                  )}

                  {/* Camera Control Buttons */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {cameraActive ? (
                      <>
                        <button
                          type="button"
                          onClick={capturePhoto}
                          disabled={!faceDetected || capturingPhoto}
                          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 font-black text-xs border rounded-xl transition-colors ${
                            faceDetected && !capturingPhoto
                              ? 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] border-[#10B981]/40 cursor-pointer'
                              : 'bg-[#27272A] text-[#A1A1AA] border-white/[0.08] cursor-not-allowed'
                          }`}
                        >
                          {capturingPhoto && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                          <span>{capturingPhoto ? 'Memproses Foto...' : faceDetected ? 'Ambil Foto Sekarang' : 'Menunggu Deteksi Wajah...'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] font-bold text-xs text-[#A1A1AA] hover:text-white border border-white/[0.08] rounded-xl transition-colors cursor-pointer"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={startCamera}
                        className="px-4 py-2 bg-[#121216] hover:bg-[#F59E0B]/25 font-black text-xs text-white border border-white/[0.08] rounded-xl transition-colors cursor-pointer"
                      >
                        {selfieImage ? 'Foto Ulang' : 'Buka Kamera Selfie'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Notes Input */}
                <div>
                  <label className="block text-xs font-black uppercase text-white mb-1.5">
                    Catatan Kegiatan / Penugasan Lapangan:
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows="3"
                    placeholder="Contoh: Edukasi sosialisasi 15 pedagang Pasar Beringharjo bersama koordinator..."
                    className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] focus:bg-[#1E1E24] resize-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Full Scrollable Attendance History + Upcoming Official National Holidays (Symmetrical Equal-Height Row) */}
            <div className={`grid grid-cols-1 ${upcomingHolidays.length > 0 ? 'lg:grid-cols-2' : ''} gap-4 sm:gap-6 items-stretch`}>
              {/* Full Scrollable History Card */}
              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col min-w-0 h-full">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4 text-[#10B981]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-xs uppercase tracking-wider text-white truncate">
                        Riwayat Presensi Anda
                      </h3>
                      <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Seluruh catatan kehadiran (gulir untuk melihat semua)</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {historySearch.trim() && (
                      <button
                        type="button"
                        onClick={() => setHistorySearch('')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-[10px] font-bold cursor-pointer"
                        title="Hapus filter pencarian"
                      >
                        <span>Filter: "{historySearch}"</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <span className="text-[10px] font-black bg-[#18181D] text-[#A1A1AA] px-2.5 py-1 rounded-full border border-white/[0.08] shrink-0 tabular-nums">
                      {attendanceHistory.length} Total
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.06] flex-1 max-h-[380px] overflow-y-auto overscroll-contain pr-1.5 pt-1">
                  {(() => {
                    const q = historySearch.trim().toLowerCase();
                    const visibleHistory = !q
                      ? attendanceHistory
                      : attendanceHistory.filter((rec) => {
                          const dateText = rec.attendance_date
                            ? new Date(rec.attendance_date).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase()
                            : '';
                          return (
                            String(rec.status || '').toLowerCase().includes(q) ||
                            String(rec.geofence_name || '').toLowerCase().includes(q) ||
                            String(rec.notes || '').toLowerCase().includes(q) ||
                            dateText.includes(q)
                          );
                        });
                    if (visibleHistory.length === 0) {
                      return (
                        <div className="py-10 text-center text-xs text-[#A1A1AA]">
                          {q ? `Tidak ada riwayat kehadiran yang cocok dengan "${historySearch}".` : 'Belum ada riwayat kehadiran.'}
                        </div>
                      );
                    }
                    return visibleHistory.map((record) => (
                      <div key={record.attendance_id} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-white truncate">
                            {new Date(record.attendance_date).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] truncate tabular-nums">
                            Pukul: {record.check_in_time || '-'} • {record.geofence_name || 'Kantor Cabang'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {record.distance_meters !== null && record.distance_meters !== undefined && (
                            <span className="text-[10px] font-mono text-[#A1A1AA] bg-[#18181D] px-2 py-0.5 rounded border border-white/[0.08] tabular-nums">
                              {formatDistance(record.distance_meters)}
                            </span>
                          )}
                          {getStatusBadge(record.status)}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              {/* Official Auto-Integrated Upcoming National Holidays Card */}
              {upcomingHolidays.length > 0 && (
                <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col min-w-0 h-full">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center shrink-0">
                        <CalendarOff className="w-4 h-4 text-[#F59E0B]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-black text-xs uppercase tracking-wider text-white truncate">
                          Hari Libur Nasional &amp; Cuti Bersama
                        </h3>
                        <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Jadwal libur mendatang — terintegrasi otomatis SKB 3 Menteri (Kemnaker)</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black bg-[#8B5CF6]/15 text-[#A78BFA] px-2.5 py-1 rounded-full border border-[#8B5CF6]/30 shrink-0 whitespace-nowrap tabular-nums">
                      {upcomingHolidays.length} Mendatang
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 max-h-[380px] overflow-y-auto overscroll-contain pr-1.5 pt-3">
                    {upcomingHolidays.map((h) => (
                      <HolidayDetailCard key={h.holiday_id || h.id || h.holiday_date} holiday={h} compact />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PENGAJUAN IZIN, CUTI & SAKIT (APPROVAL WORKFLOW) */}
        {activeTab === 'izin' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
            
            {/* Form Column (50%) */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4 min-w-0 flex flex-col">
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <div className="w-10 h-10 rounded-xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-[#FCA5A5]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-sm text-white truncate">Formulir Permohonan Izin / Sakit</h3>
                  <p className="text-[11px] text-[#A1A1AA] font-medium truncate">Alur persetujuan berjenjang ke Koordinator</p>
                </div>
              </div>

              <form onSubmit={handleLeaveSubmit} className="space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-black uppercase text-white">
                        Jenis Permohonan:
                      </label>
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border tabular-nums ${
                        (leaveSettings.remaining_monthly_quota ?? leaveSettings.remaining_leave_days) > 0
                          ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                          : 'bg-[#E85432]/20 text-[#FCA5A5] border-rose-500'
                      }`}>
                        Sisa Kuota Cuti &amp; Izin Bulan Ini: {leaveSettings.remaining_monthly_quota ?? leaveSettings.remaining_leave_days ?? 3} / {leaveSettings.max_monthly_quota ?? 3} kali
                      </span>
                    </div>

                    {/* Quota Exhausted Warning Message */}
                    {(leaveType === 'Cuti' || leaveType === 'Izin') && (leaveSettings.remaining_monthly_quota ?? leaveSettings.remaining_leave_days) <= 0 && (
                      <div className="mb-2.5 p-3 bg-[#E85432]/10 border border-[#E85432]/40 rounded-xl text-[#E85432] text-xs font-bold flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-[#E85432] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-black uppercase tracking-wide text-[10px] text-[#FCA5A5]">Batas Kuota Tercapai</div>
                          <p className="mt-0.5 text-[11px] leading-relaxed">
                            Anda telah menggunakan batas maksimal 3 kali pengajuan cuti/izin untuk bulan ini. Kuota akan diperbarui kembali di awal bulan berikutnya.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(leaveSettings.allowed_types || ['Sakit', 'Izin', 'Cuti']).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setLeaveType(t)}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-black transition-all text-center truncate cursor-pointer ${
                            leaveType === t
                              ? 'bg-[#008F4C] border-[#10B981] text-white'
                              : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <NeoDatePicker
                      label="Dari Tanggal"
                      required
                      value={leaveStartDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setLeaveStartDate(next);
                        if (next && (!leaveEndDate || leaveEndDate < next)) {
                          setLeaveEndDate(next);
                        }
                      }}
                      quickChips={true}
                      holidays={holidaysList}
                      disableWeekends={!dynamicSettings?.allow_weekend}
                      disableHolidays={true}
                      disabledDatesMap={attendedDatesMap}
                    />
                    <NeoDatePicker
                      label="Sampai Tanggal"
                      required
                      value={leaveEndDate}
                      min={leaveStartDate || undefined}
                      onChange={(e) => setLeaveEndDate(e.target.value)}
                      quickChips={true}
                      holidays={holidaysList}
                      disableWeekends={!dynamicSettings?.allow_weekend}
                      disableHolidays={true}
                      disabledDatesMap={attendedDatesMap}
                    />
                  </div>

                  {/* Live Conflict Validation Alert (Weekends / National Holidays / Already Attended) */}
                  {leaveValidationError && (
                    <div className="p-3 bg-[#E85432]/15 border border-[#E85432]/40 rounded-xl text-xs font-bold text-[#FCA5A5] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{leaveValidationError}</p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-black uppercase text-white mb-1.5">
                      Alasan / Keterangan Lengkap:
                    </label>
                    <textarea
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      rows="3"
                      placeholder="Sebutkan alasan atau diagnosa dokter secara singkat..."
                      className="w-full p-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] resize-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black uppercase text-white mb-1.5">
                      Unggah Bukti / Surat Dokter Digital:
                    </label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (event) => setLeaveProofUrl(event.target.result);
                          reader.readAsDataURL(file);
                        }
                      }}
                      className="w-full text-xs text-[#A1A1AA] file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border file:border-[#8B5CF6]/30 file:text-xs file:font-bold file:bg-[#8B5CF6]/15 file:text-[#A78BFA] hover:file:bg-[#8B5CF6]/25"
                    />
                    <p className="text-[10px] text-[#A1A1AA] mt-1">
                      *Wajib melampirkan Surat Keterangan Dokter bagi yang mengajukan Sakit.
                    </p>
                  </div>
                </div>

                {(() => {
                  const quotaExhausted = (leaveType === 'Cuti' || leaveType === 'Izin') && (leaveSettings.remaining_monthly_quota ?? leaveSettings.remaining_leave_days) <= 0;
                  const missingFields = !leaveStartDate || !leaveEndDate || !leaveReason.trim();
                  const isLeaveSubmitDisabled = submittingLeave || quotaExhausted || Boolean(leaveValidationError) || missingFields;

                  let submitLabel = 'Kirim Permohonan ke Koordinator';
                  if (submittingLeave) submitLabel = 'Mengirim Pengajuan...';
                  else if (quotaExhausted) submitLabel = 'Batas Kuota Bulan Ini Telah Habis (0/3)';
                  else if (leaveValidationError) submitLabel = 'Tanggal Pengajuan Tidak Valid (Hari Libur / Akhir Pekan / Sudah Presensi)';
                  else if (missingFields) submitLabel = 'Lengkapi Tanggal & Alasan Permohonan Terlebih Dahulu';

                  return (
                    <button
                      type="submit"
                      disabled={isLeaveSubmitDisabled}
                      className={`multiline whitespace-normal text-center inline-flex items-center justify-center gap-2 w-full py-3 px-4 font-black rounded-xl text-xs border transition-all ${
                        isLeaveSubmitDisabled
                          ? 'bg-[#27272A] text-[#A1A1AA] border-white/[0.1] cursor-not-allowed'
                          : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] border-[#10B981]/40 cursor-pointer'
                      }`}
                    >
                      {submittingLeave && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span>{submitLabel}</span>
                    </button>
                  );
                })()}
              </form>
            </div>

            {/* History Column (50%) */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4 min-w-0 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <h3 className="font-black text-sm uppercase tracking-wider text-white">
                  Status &amp; Riwayat Pengajuan Izin Anda
                </h3>
                <span className="text-[10px] font-black bg-[#18181D] text-[#A1A1AA] px-2.5 py-1 rounded-full border border-white/[0.08] shrink-0 tabular-nums">
                  {leaveHistory.length} Riwayat
                </span>
              </div>

              <div className="divide-y divide-white/[0.06] flex-1">
                {leaveHistory.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#A1A1AA]">
                    Belum ada pengajuan izin atau sakit yang diajukan.
                  </div>
                ) : (
                  leaveHistory.map((leave) => {
                    const statusClass = 
                      leave.status === 'Disetujui' ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30' :
                      leave.status === 'Ditolak' ? 'bg-[#E85432]/20 text-[#FCA5A5] border-[#E85432]/35' :
                      'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30';

                    return (
                      <div key={leave.id} className="py-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-black text-xs text-white">{leave.leave_type}</span>
                            <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                              ({new Date(leave.start_date).toLocaleDateString('id-ID')} s.d. {new Date(leave.end_date).toLocaleDateString('id-ID')})
                            </span>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black shrink-0 ${statusClass}`}>
                            {leave.status}
                          </span>
                        </div>

                        <p className="text-xs text-[#D4D4D8] bg-[#18181D] p-3 rounded-xl border border-white/[0.08]">
                          {leave.reason}
                        </p>

                        {leave.coordinator_notes && (
                          <div className="text-[11px] text-[#A78BFA] bg-[#8B5CF6]/10 p-2.5 rounded-lg border border-[#8B5CF6]/25">
                            <strong>Catatan Koordinator:</strong> {leave.coordinator_notes}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Time-Bank Overtime Balance & Comp-Time Leave Claim Panel (#48) */}
            <div className="lg:col-span-2 bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="min-w-0">
                  <h3 className="font-black text-sm uppercase tracking-wider text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Time-Bank Lembur &amp; Klaim Cuti Pengganti</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Kredit jam lembur yang dicatat Koordinator dapat diklaim sebagai jam cuti kompensasi resmi.
                  </p>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-black tabular-nums">
                  Saldo Tersedia: {timeBankBalance} Jam
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <form onSubmit={handleClaimTimeBankLeave} className="lg:col-span-5 p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] space-y-3">
                  <p className="text-xs font-extrabold text-white">Klaim Saldo Time-Bank</p>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-[#A1A1AA] block">Jumlah Jam Klaim</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max={Math.max(0.5, timeBankBalance)}
                      disabled={timeBankBalance <= 0}
                      value={claimHours}
                      onChange={(e) => setClaimHours(e.target.value)}
                      placeholder={timeBankBalance > 0 ? `Maks. ${timeBankBalance} jam` : 'Saldo belum tersedia'}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#121216] border border-white/[0.08] text-xs font-mono font-bold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-[#A1A1AA] block">Alasan / Jadwal Cuti Pengganti</label>
                    <input
                      type="text"
                      disabled={timeBankBalance <= 0}
                      value={claimReason}
                      onChange={(e) => setClaimReason(e.target.value)}
                      placeholder="Contoh: Kompensasi lembur sosialisasi Sabtu..."
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#121216] border border-white/[0.08] text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={claimingTimeBank || timeBankBalance <= 0 || !claimHours || !claimReason.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {claimingTimeBank && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{claimingTimeBank ? 'Memproses Klaim...' : timeBankBalance <= 0 ? 'Saldo Time-Bank 0 Jam' : 'Ajukan Klaim Cuti Pengganti'}</span>
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-2 max-h-56 overflow-y-auto pr-1">
                  {timeBankTransactions.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center text-xs text-[#A1A1AA]">
                      Belum ada catatan jam lembur atau klaim Time-Bank.
                    </div>
                  ) : (
                    timeBankTransactions.map((tx) => {
                      const isEarned = tx.transaction_type === 'EARNED_OVERTIME';
                      return (
                        <div key={tx.ledger_id} className="p-3 rounded-xl bg-[#18181D] border border-white/[0.08] flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-white truncate">{tx.event_description}</p>
                            <p className="text-[10px] text-[#A1A1AA]">
                              {tx.created_at ? new Date(tx.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span className={`font-black ${isEarned ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                              {isEarned ? '+' : '-'}{tx.hours_amount} jam
                            </span>
                            <p className="text-[10px] text-[#63636E]">Saldo: {tx.balance_after} jam</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* Global Modals */}
        <CalculatorModal isOpen={calcModalOpen} onClose={() => setCalcModalOpen(false)} />
        <QRCodeModal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} user={user} />
        {selfieZoomOpen && selfieImage && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/85 backdrop-blur-md overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Foto Selfie Presensi"
            onClick={(e) => { if (e.target === e.currentTarget) setSelfieZoomOpen(false); }}
          >
            <div className="relative bg-[#121216] border border-white/[0.12] rounded-[22px] max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-white">Pratinjau Foto Selfie HD (Non-Mirror)</span>
                <button
                  type="button"
                  onClick={() => setSelfieZoomOpen(false)}
                  aria-label="Tutup pratinjau foto"
                  className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4 bg-[#09090B] flex items-center justify-center">
                <img src={selfieImage} alt="Selfie HD Full" className="max-w-full max-h-[75dvh] rounded-xl object-contain" />
              </div>
            </div>
          </div>,
          document.body
        )}

      </div>
    </Layout>
  );
};

export default Attendance;