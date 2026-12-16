import React, { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Table, Search, Download, Eye, AlertCircle, Upload, CheckCircle, Plus, Edit, X, Lock, ImagePlus, Loader2 } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { useDashboard } from '../../context/DashboardContext';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DataTableRowsSkeleton } from '../Common/PageSkeletons';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { extractReceiptData, prepareUploadFileDataUrl } from '../../utils/clientOcrExtractor';
import { beginBusyOperation, endBusyOperation } from '../../utils/busyOperationTracker';
import ProofPreviewModal from '../Common/ProofPreviewModal';

const EMPTY_FORM_DATA = {
  nama_peserta: '',
  program_terdaftar: '',
  nik: '',
  tanggal_pendaftaran: '',
  no_telepon: '',
  pekerjaan: '',
  email: '',
  status_pendaftaran: 'BARU DAFTAR',
  periode_pelatihan: '',
  biaya: ''
};

const PROOF_FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';
const MAX_IMAGE_RAW_BYTES = 15 * 1024 * 1024; // 15 MB raw photo (auto-compressed client-side)
const MAX_PDF_RAW_BYTES = 3 * 1024 * 1024;    // 3 MB raw PDF (~4 MB Base64, below Vercel 4.5 MB limit)

function validateSelectedProofFile(file, label = 'berkas') {
  if (!file) return { valid: false, error: '' };
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'];
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
  const isPdf = file.type === 'application/pdf' || ext === 'pdf';
  const isImage = (file.type && file.type.startsWith('image/')) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

  if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
    return { valid: false, error: `Format ${label} tidak didukung. Gunakan file JPG, PNG, WEBP, atau PDF.` };
  }
  if (isPdf && file.size > MAX_PDF_RAW_BYTES) {
    return {
      valid: false,
      error: `Ukuran PDF ${label} ${(file.size / (1024 * 1024)).toFixed(2)} MB melebihi batas maksimal 3 MB.`
    };
  }
  if (isImage && file.size > MAX_IMAGE_RAW_BYTES) {
    return {
      valid: false,
      error: `Ukuran foto ${label} ${(file.size / (1024 * 1024)).toFixed(2)} MB melebihi batas maksimal 15 MB.`
    };
  }
  return { valid: true, error: '' };
}

const AcquisitionResult = () => {
  const { confirm, showToast } = useToast();
  const { setRefreshNeeded } = useDashboard();
  const [acquisitionData, setAcquisitionData] = useState([]);
  const [bpuLock, setBpuLock] = useState({ locked: false });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [blindIndexMatches, setBlindIndexMatches] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadType, setUploadType] = useState(null); // 'payment' or 'socialization'
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewProof, setPreviewProof] = useState({ open: false, url: '', title: '', subtitle: '' });
  const [showFormModal, setShowFormModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState({ ...EMPTY_FORM_DATA });
  const [paymentProofFile, setPaymentProofFile] = useState(null);
  const [socializationProofFile, setSocializationProofFile] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const { user } = useContext(AuthContext);

  // Refs to force-clear native <input type="file"> DOM values on reset/cancel
  const paymentProofInputRef = useRef(null);
  const socializationProofInputRef = useRef(null);
  const uploadModalInputRef = useRef(null);

  // Client-Side OCR & Anti-Nota Palsu State (Feature 13)
  const [ocrAnalysis, setOcrAnalysis] = useState(null);
  const [isAnalyzingOcr, setIsAnalyzingOcr] = useState(false);

  // Format angka ke Rupiah dengan separator ribuan
  const formatRupiah = (angka) => {
    if (!angka && angka !== 0) return 'Rp 0';
    const num = typeof angka === 'string' ? parseFloat(angka) : angka;
    return `Rp ${num.toLocaleString('id-ID')}`;
  };

  // Handle input biaya dengan format
  const handleBiayaChange = (e) => {
    const { value } = e.target;
    // Hapus semua karakter non-digit
    const numericValue = value.replace(/\D/g, '');
    
    setFormData(prev => ({
      ...prev,
      biaya: numericValue
    }));

    // Clear error for this field when user types
    if (formErrors.biaya) {
      setFormErrors(prev => ({
        ...prev,
        biaya: ''
      }));
    }
  };

  // Ambil data acquisition dari API
  useEffect(() => {
    const fetchAcquisitionData = async () => {
      try {
        const response = await api.get('/participant/acquisition-result');

        if (response.data?.success) {
          setAcquisitionData(response.data.data || []);
          if (response.data.bpuLock) {
            setBpuLock(response.data.bpuLock);
          }
        } else {
          console.error('Error fetching acquisition data:', response.data?.message);
          showToast(`Gagal mengambil data: ${response.data?.message || 'Error'}`, 'error');
        }
      } catch (error) {
        console.error('Error fetching acquisition data:', error);
        showToast(`Terjadi kesalahan saat mengambil data: ${error.response?.data?.message || error.message}`, 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchAcquisitionData();
  }, [user]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setUploadError('');
    if (!file) {
      setUploadFile(null);
      return;
    }
    const label = uploadType === 'payment' ? 'bukti pembayaran' : 'bukti sosialisasi';
    const check = validateSelectedProofFile(file, label);
    if (!check.valid) {
      setUploadError(check.error);
      setUploadFile(null);
      showToast(check.error, 'error');
      e.target.value = '';
      return;
    }
    setUploadFile(file);
  };

  const handleUploadProof = async () => {
    if (uploading) return;
    if (!uploadFile || !selectedItem) {
      showToast('Pilih file terlebih dahulu', 'warning');
      return;
    }

    setUploading(true);
    setUploadError('');
    const busyId = beginBusyOperation(uploadType === 'payment' ? 'Mengunggah bukti pembayaran BPU' : 'Mengunggah bukti sosialisasi BPU');
    try {
      const dataUrl = await prepareUploadFileDataUrl(uploadFile, {
        maxImageBytes: MAX_IMAGE_RAW_BYTES,
        maxPdfBytes: MAX_PDF_RAW_BYTES
      });
      const endpoint = uploadType === 'payment' 
        ? `/participant/acquisition-result/${selectedItem.peserta_id}/upload-payment-proof`
        : `/participant/acquisition-result/${selectedItem.peserta_id}/upload-socialization-proof`;

      // Send a single compact copy of the Base64 file to stay well under Vercel's 4.5 MB payload ceiling
      const payload = {
        file_data: dataUrl,
        file_name: uploadFile.name
      };

      const response = await api.post(endpoint, payload, { timeout: 45000 });

      if (response.data?.success) {
        const updatedRow = response.data.data || {};
        setAcquisitionData(prev => prev.map(item => 
          item.peserta_id === selectedItem.peserta_id 
            ? { 
                ...item,
                ...updatedRow,
                status_pendaftaran: updatedRow.status_pendaftaran || (uploadType === 'payment' ? 'MENUNGGU VERIFIKASI' : item.status_pendaftaran),
                [uploadType === 'payment' ? 'bukti_pembayaran_link' : 'bukti_sosialisasi_link']: 
                  updatedRow[uploadType === 'payment' ? 'bukti_pembayaran_link' : 'bukti_sosialisasi_link'] || item[uploadType === 'payment' ? 'bukti_pembayaran_link' : 'bukti_sosialisasi_link']
              }
            : item
        ));
        
        showToast(
          response.data.message || (
            uploadType === 'payment'
              ? 'Bukti pembayaran diunggah! Status otomatis diperbarui ke Menunggu Verifikasi Koordinator.'
              : 'Bukti sosialisasi berhasil diunggah dan tersimpan permanen!'
          ),
          'success'
        );
        setRefreshNeeded();
        closeUploadModal();
      } else {
        const errMsg = response.data?.message || 'Gagal mengunggah bukti.';
        setUploadError(errMsg);
        showToast(`Gagal mengunggah bukti: ${errMsg}`, 'error');
      }
    } catch (error) {
      console.error('Error uploading proof:', error);
      const isPayloadTooLarge = error.response?.status === 413;
      const errMsg = isPayloadTooLarge
        ? 'Ukuran berkas melebihi batas unggahan server. Gunakan foto lebih kecil atau PDF maksimal 3 MB.'
        : (error.response?.data?.message || error.message || 'Terjadi kesalahan saat mengunggah bukti');
      if (error.response?.status === 423) {
        setBpuLock({ locked: true, ...(error.response?.data?.bpuLock || {}) });
        closeUploadModal();
        showToast(errMsg || 'Input Akuisisi BPU Anda dikunci oleh Koordinator.', 'warning');
      } else {
        setUploadError(errMsg);
        showToast(errMsg, 'error');
      }
    } finally {
      endBusyOperation(busyId);
      setUploading(false);
    }
  };

  const handleConfirmPayment = async (pesertaId) => {
    if (confirmingId) return;
    const ok = await confirm({
      title: 'Ajukan Verifikasi Pembayaran',
      message: 'Kirim bukti pembayaran peserta ini ke Koordinator untuk diverifikasi sebagai lunas?',
      confirmText: 'Ya, Ajukan Verifikasi',
      cancelText: 'Batal',
      type: 'info'
    });
    if (!ok) return;

    setConfirmingId(pesertaId);
    try {
      const response = await api.put(`/participant/acquisition-result/${pesertaId}/confirm-payment`);

      if (response.data?.success) {
        const nextStatus = response.data.data?.status_pendaftaran || 'MENUNGGU VERIFIKASI';
        setAcquisitionData(prev => prev.map(item =>
          item.peserta_id === pesertaId
            ? { ...item, status_pendaftaran: nextStatus }
            : item
        ));

        showToast(response.data.message || 'Permintaan verifikasi pembayaran dikirim ke Koordinator!', 'success');
      } else {
        showToast(`Gagal mengajukan verifikasi: ${response.data?.message}`, 'error');
      }
    } catch (error) {
      console.error('Error confirming payment:', error);
      showToast(error.response?.data?.message || 'Terjadi kesalahan saat mengajukan verifikasi pembayaran', 'error');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    // Jika field biaya, gunakan handler khusus
    if (name === 'biaya') {
      handleBiayaChange(e);
      return;
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Clear error for this field when user types
    if (formErrors[name]) {
      setFormErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const validateForm = () => {
    const errors = {};

    if (!formData.nama_peserta.trim()) {
      errors.nama_peserta = 'Nama peserta harus diisi';
    }

    const isMaskedNik = isEditMode && String(formData.nik || '').includes('*');
    if (!formData.nik.trim()) {
      errors.nik = 'NIK harus diisi';
    } else if (!isMaskedNik && formData.nik.length < 16) {
      errors.nik = 'NIK harus terdiri dari minimal 16 digit';
    }

    if (!formData.tanggal_pendaftaran) {
      errors.tanggal_pendaftaran = 'Tanggal pendaftaran harus diisi';
    }

    const isMaskedEmail = isEditMode && String(formData.email || '').includes('*');
    if (formData.email && !isMaskedEmail && !/^\S+@\S+\.\S+$/.test(formData.email)) {
      errors.email = 'Format email tidak valid';
    }

    const isMaskedPhone = isEditMode && String(formData.no_telepon || '').includes('*');
    if (formData.no_telepon && !isMaskedPhone && !/^\d{10,15}$/.test(formData.no_telepon)) {
      errors.no_telepon = 'Nomor telepon harus berupa angka 10-15 digit';
    }

    if (formData.biaya && isNaN(parseFloat(formData.biaya))) {
      errors.biaya = 'Biaya harus berupa angka';
    }

    setFormErrors(errors);
    
    if (Object.keys(errors).length > 0) {
      showToast('Harap periksa kembali form yang diisi', 'warning');
    }
    
    return Object.keys(errors).length === 0;
  };

  const handlePaymentProofChange = async (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPaymentProofFile(null);
      setOcrAnalysis(null);
      return;
    }

    const check = validateSelectedProofFile(file, 'bukti pembayaran');
    if (!check.valid) {
      showToast(check.error, 'error');
      setPaymentProofFile(null);
      setOcrAnalysis(null);
      e.target.value = '';
      return;
    }

    setPaymentProofFile(file);
    setOcrAnalysis(null);

    if (file.type && file.type.startsWith('image/')) {
      setIsAnalyzingOcr(true);
      try {
        const ocr = await extractReceiptData(file);
        setOcrAnalysis(ocr);

        // Auto-fill biaya ONLY if a valid positive numeric amount was detected
        if (typeof ocr?.nominal === 'number' && Number.isFinite(ocr.nominal) && ocr.nominal > 0) {
          if (!formData.biaya || parseFloat(formData.biaya) === 0) {
            setFormData(prev => ({
              ...prev,
              biaya: String(ocr.nominal)
            }));
          }
        }

        if (ocr?.isSuspectedFake && Array.isArray(ocr.warnings) && ocr.warnings.length > 0) {
          showToast(`Peringatan Kualitas Gambar: ${ocr.warnings.join(', ')}`, 'warning');
        } else if (ocr?.bank || typeof ocr?.nominal === 'number') {
          const bankTxt = ocr.bank || 'Bukti Transfer';
          const nomTxt = typeof ocr.nominal === 'number' ? ` - Rp ${ocr.nominal.toLocaleString('id-ID')}` : '';
          showToast(`Prapemeriksaan Berhasil: ${bankTxt}${nomTxt}`, 'success');
        } else {
          showToast('Bukti pembayaran siap diunggah untuk verifikasi Koordinator.', 'info');
        }
      } catch (err) {
        console.error('OCR Extraction error:', err);
      } finally {
        setIsAnalyzingOcr(false);
      }
    }
  };

  const handleSocializationProofChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSocializationProofFile(null);
      return;
    }
    const check = validateSelectedProofFile(file, 'bukti sosialisasi');
    if (!check.valid) {
      showToast(check.error, 'error');
      setSocializationProofFile(null);
      e.target.value = '';
      return;
    }
    setSocializationProofFile(file);
  };

  const handleProgramChange = (e) => {
    const { name, checked } = e.target;

    setFormData(prev => {
      const currentPrograms = prev.program_terdaftar ? prev.program_terdaftar.split(',') : [];
      let newPrograms = [...currentPrograms];

      if (checked) {
        // Add the selected program if not already in the list
        if (!newPrograms.includes(name.toUpperCase())) {
          newPrograms.push(name.toUpperCase());
        }
      } else {
        // Remove the unselected program
        newPrograms = newPrograms.filter(program => program !== name.toUpperCase());
      }

      // Sort the programs for consistent ordering
      newPrograms.sort();

      // Enforce the specific combinations: either JKK,JKM or JKK,JKM,JHT
      const jkkPresent = newPrograms.includes('JKK');
      const jkmPresent = newPrograms.includes('JKM');
      const jhtPresent = newPrograms.includes('JHT');

      // If JKK and JKM are not selected together, reset to empty
      if (jkkPresent && jkmPresent) {
        // If JHT is also selected, we have JKK,JKM,JHT combination
        if (jhtPresent) {
          return { ...prev, program_terdaftar: 'JKK,JKM,JHT' };
        } else {
          // Only JKK,JKM combination
          return { ...prev, program_terdaftar: 'JKK,JKM' };
        }
      } else if (!jkkPresent && !jkmPresent && !jhtPresent) {
        // All unchecked
        return { ...prev, program_terdaftar: '' };
      } else {
        // Invalid combination - reset checkboxes to valid state
        // If JHT is selected alone or with JHT only, only allow valid combinations
        if (jhtPresent) {
          // If JHT is selected, we need both JKK and JKM for valid combination
          return { ...prev, program_terdaftar: 'JKK,JKM,JHT' };
        } else if (jkkPresent || jkmPresent) {
          // If only one of JKK or JKM is selected, make sure both are selected
          return { ...prev, program_terdaftar: 'JKK,JKM' };
        } else {
          return { ...prev, program_terdaftar: '' };
        }
      }
    });
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    const busyId = beginBusyOperation(isEditMode ? 'Menyimpan perubahan data BPU' : 'Menyimpan data akuisisi BPU');

    try {
      const url = isEditMode
        ? `/participant/peserta/${selectedItem.peserta_id}`
        : '/participant/peserta';

      const requestData = {
        ...formData,
        periode_pelatihan: formData.periode_pelatihan || '1bulan',
        biaya: parseFloat(formData.biaya) || 0,
        user_id: user.user_id
      };
      if (isEditMode) {
        if (String(requestData.nik || '').includes('*')) delete requestData.nik;
        if (String(requestData.no_telepon || '').includes('*')) delete requestData.no_telepon;
        if (String(requestData.email || '').includes('*')) delete requestData.email;
      }

      // Send a single compressed Base64 copy per file (never duplicated across two fields)
      if (paymentProofFile) {
        const payData = await prepareUploadFileDataUrl(paymentProofFile, {
          maxImageBytes: MAX_IMAGE_RAW_BYTES,
          maxPdfBytes: MAX_PDF_RAW_BYTES
        });
        requestData.bukti_pembayaran_data = payData;
        requestData.bukti_pembayaran_name = paymentProofFile.name;
      }
      if (socializationProofFile) {
        const socData = await prepareUploadFileDataUrl(socializationProofFile, {
          maxImageBytes: MAX_IMAGE_RAW_BYTES,
          maxPdfBytes: MAX_PDF_RAW_BYTES
        });
        requestData.bukti_sosialisasi_data = socData;
        requestData.bukti_sosialisasi_name = socializationProofFile.name;
      }

      const response = await (isEditMode ? api.put(url, requestData, { timeout: 45000 }) : api.post(url, requestData, { timeout: 45000 }));

      if (response.data?.success) {
        if (isEditMode) {
          // Update data lokal
          setAcquisitionData(prev => prev.map(item =>
            item.peserta_id === selectedItem.peserta_id
              ? { ...item, ...response.data.data }
              : item
          ));
          showToast('Data peserta berhasil diperbarui!', 'success');
        } else {
          // Tambahkan data baru ke awal array
          setAcquisitionData(prev => [response.data.data, ...prev]);
          showToast('Data peserta berhasil ditambahkan!', 'success');
        }

        setRefreshNeeded();
        closeFormModal();
      } else {
        showToast(`Gagal ${isEditMode ? 'memperbarui' : 'menambahkan'} data: ${response.data?.message}`, 'error');
      }
    } catch (error) {
      console.error(`Error ${isEditMode ? 'updating' : 'creating'} data:`, error);
      if (error.response?.status === 423) {
        setBpuLock({ locked: true, ...(error.response?.data?.bpuLock || {}) });
        setRefreshNeeded();
        closeFormModal();
        showToast(error.response?.data?.message || 'Input Akuisisi BPU sedang dibekukan oleh Koordinator.', 'warning');
      } else if (error.response?.status === 413) {
        showToast('Ukuran gabungan berkas melebihi batas unggahan server. Unggah satu per satu atau gunakan PDF maksimal 3 MB.', 'error');
      } else {
        showToast(`Terjadi kesalahan saat ${isEditMode ? 'memperbarui' : 'menambahkan'} data: ${error.response?.data?.message || error.message}`, 'error');
      }
    } finally {
      endBusyOperation(busyId);
      setSubmitting(false);
    }
  };

  const resetForm = useCallback(() => {
    setFormData({ ...EMPTY_FORM_DATA });
    setPaymentProofFile(null);
    setSocializationProofFile(null);
    setOcrAnalysis(null);
    setIsAnalyzingOcr(false);
    setFormErrors({});
    setIsEditMode(false);
    setSelectedItem(null);
    if (paymentProofInputRef.current) paymentProofInputRef.current.value = '';
    if (socializationProofInputRef.current) socializationProofInputRef.current.value = '';
  }, []);

  const closeFormModal = useCallback(() => {
    setShowFormModal(false);
    resetForm();
  }, [resetForm]);

  const closeUploadModal = useCallback(() => {
    setShowUploadModal(false);
    setUploadFile(null);
    setUploadError('');
    setUploadType(null);
    setSelectedItem(null);
    if (uploadModalInputRef.current) uploadModalInputRef.current.value = '';
  }, []);

  // Ensure Escape ALWAYS closes and completely clears whichever modal is active
  useEffect(() => {
    if (!showFormModal && !showUploadModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (showUploadModal && !uploading) {
        closeUploadModal();
      } else if (showFormModal && !submitting) {
        setRefreshNeeded();
        closeFormModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFormModal, showUploadModal, uploading, submitting, closeFormModal, closeUploadModal]);

  const openAddForm = () => {
    if (bpuLock?.locked) {
      showToast('Input Akuisisi BPU Anda sedang dikunci (freeze) oleh Koordinator untuk penilaian.', 'warning');
      return;
    }
    resetForm();
    setIsEditMode(false);
    setShowFormModal(true);
  };

  const openEditForm = (item) => {
    if (bpuLock?.locked) {
      showToast('Perubahan data BPU dikunci sementara oleh Koordinator selama masa penilaian.', 'warning');
      return;
    }
    resetForm();
    setFormData({
      nama_peserta: item.nama_peserta || item.user?.full_name || '',
      program_terdaftar: item.program_terdaftar || '',
      nik: item.nik || '',
      tanggal_pendaftaran: item.tanggal_pendaftaran || '',
      no_telepon: item.no_telepon || '',
      pekerjaan: item.pekerjaan || '',
      email: item.email || '',
      status_pendaftaran: item.status_pendaftaran || 'BARU DAFTAR',
      periode_pelatihan: item.periode_pelatihan || '',
      biaya: item.biaya ? String(Math.round(Number(item.biaya))) : ''
    });
    setSelectedItem(item);
    setIsEditMode(true);
    setShowFormModal(true);
  };

  // UU PDP Blind-Index Exact NIK Lookup when user enters a full 16-digit NIK (since displayed NIK is masked)
  useEffect(() => {
    const cleanDigits = String(searchTerm || '').replace(/\D/g, '');
    if (cleanDigits.length !== 16) {
      setBlindIndexMatches(null);
      return;
    }
    let cancelled = false;
    api
      .get(`/participant/search-blind-index?nik=${encodeURIComponent(cleanDigits)}`, { skipCache: true })
      .then((res) => {
        if (!cancelled && res.data?.success && Array.isArray(res.data.data)) {
          setBlindIndexMatches(res.data.data);
        }
      })
      .catch(() => {
        if (!cancelled) setBlindIndexMatches(null);
      });
    return () => { cancelled = true; };
  }, [searchTerm]);

  // Filter data berdasarkan pencarian (menggunakan hasil Blind-Index PDP jika input 16 digit NIK)
  const safeData = Array.isArray(acquisitionData) ? acquisitionData : [];
  const filteredData = Array.isArray(blindIndexMatches)
    ? blindIndexMatches
    : safeData.filter(item => {
        const searchString = (searchTerm || '').toLowerCase();
        return (
          (item?.nama_peserta && item.nama_peserta.toLowerCase().includes(searchString)) ||
          (item?.nik && item.nik.toLowerCase().includes(searchString)) ||
          (item?.email && item.email.toLowerCase().includes(searchString)) ||
          (item?.pekerjaan && item.pekerjaan.toLowerCase().includes(searchString)) ||
          (item?.no_telepon && item.no_telepon.includes(searchString))
        );
      });

  // Format program terdaftar untuk display
  const formatProgramTerdaftar = (programs) => {
    if (!programs) return '-';
    return programs.split(',').map(program => 
      program === 'JKK' ? 'JKK ' :
      program === 'JKM' ? 'JKM ' :
      program === 'JHT' ? 'JHT ' : program
    ).join('');
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Hasil Akuisisi Kepesertaan BPU
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Catatan pendaftaran peserta BPU mandiri, verifikasi pembayaran, dan bukti sosialisasi lapangan.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAddForm}
              disabled={Boolean(bpuLock?.locked)}
              title={bpuLock?.locked ? 'Input Akuisisi BPU sedang dibekukan oleh Koordinator selama penilaian' : 'Tambah Data Hasil Akuisisi BPU'}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0 ${
                bpuLock?.locked
                  ? 'bg-[#27272A] border border-white/[0.1] text-[#71717A] cursor-not-allowed'
                  : 'bg-[#008F4C] text-white hover:bg-[#10B981] cursor-pointer hover:text-[#09090B]'
              }`}
            >
              {bpuLock?.locked ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
              <span>{bpuLock?.locked ? 'Akuisisi BPU Dikunci Koordinator' : 'Tambah Hasil Akuisisi'}</span>
            </button>
          </div>
        </div>

        {/* Freeze Warning Banner when Koordinator locks BPU acquisition input */}
        {bpuLock?.locked && (
          <div className="rounded-[20px] bg-rose-500/12 border border-rose-500/35 p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-rose-200">
                Input Akuisisi BPU Dibekukan Sementara (Freeze Mode)
              </p>
              <p className="text-xs text-rose-200/80 mt-0.5 leading-relaxed">
                Koordinator Pembimbing ({bpuLock.locked_by_name || 'Koordinator'}) sedang mengunci tombol penambahan &amp; unggah bukti Akuisisi BPU agar data perhitungan nilai akhir tetap sinkron.
              </p>
            </div>
          </div>
        )}

        {/* 4-Card Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-5 rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white shadow-sm flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider truncate">Total Kunjungan BPU</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">{acquisitionData.length}</h3>
              <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Seluruh prospek BPU tercatat</p>
            </div>
            <div className="w-11 h-11 bg-[#18181D] text-[#F59E0B] rounded-[14px] flex items-center justify-center font-bold shrink-0">
              <Table className="w-5 h-5" />
            </div>
          </div>

          <div className="p-5 rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] text-white shadow-sm flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider truncate">Sudah Daftar (Akuisisi)</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">
                {safeData.filter(p => p.status_pendaftaran === 'PEMBAYARAN BERHASIL' || p.status_pendaftaran === 'SUDAH DAFTAR' || p.status_pendaftaran === 'LENGKAP').length}
              </h3>
              <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Terverifikasi lunas oleh Koordinator</p>
            </div>
            <div className="w-11 h-11 bg-[#18181D] text-[#9AE636] rounded-[14px] flex items-center justify-center font-bold shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>

          <div className="p-5 rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] text-white shadow-sm flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider truncate">Menunggu Verifikasi</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">
                {safeData.filter(p =>
                  p.status_pendaftaran === 'MENUNGGU VERIFIKASI' ||
                  p.status_pendaftaran === 'MENUNGGU_VERIFIKASI_KOORDINATOR'
                ).length}
              </h3>
              <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Dalam antrean Koordinator</p>
            </div>
            <div className="w-11 h-11 bg-[#18181D] text-[#A78BFA] rounded-[14px] flex items-center justify-center font-bold shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>

          <div className="p-5 rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] text-white shadow-sm flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider truncate">Percobaan Daftar</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">
                {safeData.filter(p => p.status_pendaftaran === 'BARU DAFTAR' || p.status_pendaftaran === 'MENUNGGU PEMBAYARAN' || !p.status_pendaftaran).length}
              </h3>
              <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Upload bukti / hitung Kunjungan BPU</p>
            </div>
            <div className="w-11 h-11 bg-[#18181D] text-[#FCA5A5] rounded-[14px] flex items-center justify-center font-bold shrink-0">
              <Plus className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Search and Controls */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="relative flex-1 w-full sm:max-w-md min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#63636E] w-4 h-4 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari berdasarkan NIK, nama, atau email..."
              className="pl-9 pr-4 py-2.5 w-full bg-[#18181D] border border-white/[0.08] rounded-full text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button 
              type="button"
              disabled={exportingExcel}
              onClick={async () => {
                if (exportingExcel) return;
                setExportingExcel(true);
                try {
                  const XLSX = await import('xlsx');
                  const rows = filteredData.map(item => ({
                    'Nama Peserta': item.nama_peserta || '-',
                    'NIK': item.nik || '-',
                    'Tanggal Daftar': item.tanggal_pendaftaran
                      ? new Date(item.tanggal_pendaftaran).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })
                      : (item.tgl_daftar || '-'),
                    'Pekerjaan': item.pekerjaan || '-',
                    'No. Telepon': item.no_telepon || '-',
                    'Email': item.email || '-',
                    'Program': item.program_terdaftar || item.program_bpjs || '-',
                    'Status': item.status_pendaftaran || '-',
                    'Periode': item.periode_pelatihan || item.periode_bulan || '-',
                    'Iuran (Rp)': Number(item.biaya || 0)
                  }));
                  if (rows.length === 0) {
                    showToast('Tidak ada data untuk diekspor.', 'warning');
                    return;
                  }
                  const ws = XLSX.utils.json_to_sheet(rows);
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, ws, 'Akuisisi BPU');
                  const wibToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
                  XLSX.writeFile(wb, `Akuisisi_BPU_${wibToday}.xlsx`);
                  showToast('Data akuisisi BPU berhasil diekspor ke Excel!', 'success');
                } catch (err) {
                  showToast('Gagal mengekspor Excel: ' + err.message, 'error');
                } finally {
                  setExportingExcel(false);
                }
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#18181D] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportingExcel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{exportingExcel ? 'Mengekspor...' : 'Export Data'}</span>
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
        {loading ? (
          <DataTableRowsSkeleton rows={6} cols={10} minWidthClass="min-w-[1040px]" title="Memuat data akuisisi BPU..." />
        ) : (
          <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Tabel Hasil Akuisisi BPU">
            <table className="min-w-full divide-y divide-white/[0.06] text-xs">
              <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Nama Peserta</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">NIK</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Tgl Daftar</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Pekerjaan</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Email</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Program</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Status</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Periode</th>
                  <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">Iuran</th>
                  <th className="px-4 sm:px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                {filteredData.length > 0 ? (
                  filteredData.map((item) => (
                    <tr key={item.peserta_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs font-bold text-white">
                        {item.nama_peserta || 'Peserta BPU'}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs font-mono text-[#A1A1AA] tabular-nums">{item.nik}</td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs text-[#A1A1AA] tabular-nums">
                        {new Date(item.tanggal_pendaftaran).toLocaleDateString('id-ID')}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs text-[#A1A1AA]">{item.pekerjaan || '-'}</td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs text-[#A1A1AA]">{item.email || '-'}</td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs font-semibold text-white">
                        {formatProgramTerdaftar(item.program_terdaftar)}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            (item.status_pendaftaran === 'PEMBAYARAN BERHASIL' || item.status_pendaftaran === 'SUDAH DAFTAR' || item.status_pendaftaran === 'LENGKAP')
                              ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                              : (item.status_pendaftaran === 'MENUNGGU VERIFIKASI' || item.status_pendaftaran === 'MENUNGGU_VERIFIKASI_KOORDINATOR')
                                ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30'
                                : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                          }`}>
                            {(item.status_pendaftaran === 'PEMBAYARAN BERHASIL' || item.status_pendaftaran === 'SUDAH DAFTAR' || item.status_pendaftaran === 'LENGKAP')
                              ? 'SUDAH DAFTAR (AKUISISI BPU)'
                              : (item.status_pendaftaran === 'MENUNGGU VERIFIKASI' || item.status_pendaftaran === 'MENUNGGU_VERIFIKASI_KOORDINATOR')
                                ? 'MENUNGGU VERIFIKASI'
                                : 'PERCOBAAN DAFTAR (KUNJUNGAN BPU)'}
                          </span>
                          {!(item.status_pendaftaran === 'PEMBAYARAN BERHASIL' || item.status_pendaftaran === 'SUDAH DAFTAR' || item.status_pendaftaran === 'LENGKAP') && !item.bukti_pembayaran_link && (
                            <button
                              type="button"
                              disabled={Boolean(bpuLock?.locked)}
                              onClick={() => {
                                setSelectedItem(item);
                                setUploadType('payment');
                                setUploadFile(null);
                                setUploadError('');
                                if (uploadModalInputRef.current) uploadModalInputRef.current.value = '';
                                setShowUploadModal(true);
                              }}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Upload Bukti
                            </button>
                          )}
                          {!item.bukti_sosialisasi_link && (
                            <button
                              type="button"
                              disabled={Boolean(bpuLock?.locked)}
                              onClick={() => {
                                setSelectedItem(item);
                                setUploadType('socialization');
                                setUploadFile(null);
                                setUploadError('');
                                if (uploadModalInputRef.current) uploadModalInputRef.current.value = '';
                                setShowUploadModal(true);
                              }}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/35 hover:bg-[#8B5CF6]/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Upload Sosialisasi
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs text-[#A1A1AA]">
                        {item.periode_pelatihan?.replace('bulan', ' Bulan') || '1 Bulan'}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs font-bold text-white tabular-nums">
                        {formatRupiah(item.biaya)}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.bukti_pembayaran_link && (
                            <button
                              type="button"
                              className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] hover:bg-[#10B981] hover:text-[#09090B] transition cursor-pointer"
                              onClick={() =>
                                setPreviewProof({
                                  open: true,
                                  url: item.bukti_pembayaran_link,
                                  title: 'Bukti Pembayaran BPU',
                                  subtitle: `${item.nama_peserta || 'Peserta BPU'} • Status: ${item.status_display || item.status_pendaftaran}`
                                })
                              }
                              title="Lihat Bukti Pembayaran Tersimpan"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {item.bukti_sosialisasi_link && (
                            <button
                              type="button"
                              className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] hover:bg-[#8B5CF6] hover:text-white transition cursor-pointer"
                              onClick={() =>
                                setPreviewProof({
                                  open: true,
                                  url: item.bukti_sosialisasi_link,
                                  title: 'Bukti Sosialisasi Lapangan',
                                  subtitle: item.nama_peserta || 'Peserta BPU'
                                })
                              }
                              title="Lihat Bukti Sosialisasi Tersimpan"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(bpuLock?.locked)}
                            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                            onClick={() => {
                              setSelectedItem(item);
                              setUploadType('payment');
                              setUploadFile(null);
                              setUploadError('');
                              setShowUploadModal(true);
                            }}
                            title={item.bukti_pembayaran_link ? 'Ganti Bukti Pembayaran' : 'Upload Bukti Pembayaran'}
                          >
                            <Upload className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(bpuLock?.locked)}
                            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#18181D] border border-white/[0.08] text-[#A78BFA] hover:bg-[#8B5CF6] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                            onClick={() => {
                              setSelectedItem(item);
                              setUploadType('socialization');
                              setUploadFile(null);
                              setUploadError('');
                              if (uploadModalInputRef.current) uploadModalInputRef.current.value = '';
                              setShowUploadModal(true);
                            }}
                            title={item.bukti_sosialisasi_link ? 'Ganti Bukti Sosialisasi' : 'Upload Bukti Sosialisasi'}
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                          </button>
                          {(item.status_pendaftaran === 'BARU DAFTAR' || item.status_pendaftaran === 'MENUNGGU PEMBAYARAN') && item.bukti_pembayaran_link && (
                            <button
                              type="button"
                              disabled={Boolean(bpuLock?.locked) || confirmingId === item.peserta_id}
                              className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#10B981]/12 border border-[#10B981]/30 text-[#10B981] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                              onClick={() => handleConfirmPayment(item.peserta_id)}
                              title="Ajukan Verifikasi Pembayaran ke Koordinator"
                            >
                              {confirmingId === item.peserta_id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(bpuLock?.locked)}
                            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                            onClick={() => openEditForm(item)}
                            title="Edit Data"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="10" className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <Search className="w-12 h-12 text-[#63636E] mb-2" />
                        <p className="text-[#A1A1AA]">Data tidak ditemukan</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload Modal (Portaled) */}
      {showUploadModal && selectedItem && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center z-50 p-3 sm:p-4 overflow-hidden overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="Unggah Bukti"
          onClick={(e) => { if (e.target === e.currentTarget && !uploading) closeUploadModal(); }}
        >
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-2xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-white truncate">
                  Unggah {uploadType === 'payment' ? 'Bukti Pembayaran' : 'Bukti Sosialisasi'}
                </h3>
                <p className="text-xs text-[#A1A1AA] truncate mt-0.5">
                  Peserta: <strong className="text-white">{selectedItem.nama_peserta || 'Nama Tidak Tersedia'}</strong> (NIK: {selectedItem.nik})
                </p>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={closeUploadModal}
                aria-label="Tutup dialog"
                className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 touch-target cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-3">
              <label className="block text-xs font-bold text-white mb-2">
                Pilih file {uploadType === 'payment' ? 'bukti pembayaran' : 'bukti sosialisasi'}:
              </label>
              <input
                ref={uploadModalInputRef}
                type="file"
                accept={PROOF_FILE_ACCEPT}
                onChange={handleFileChange}
                className="w-full text-xs text-[#A1A1AA] file:mr-4 file:py-2 file:px-4 file:rounded-full file:border file:border-white/[0.1] file:text-xs file:font-bold file:bg-[#18181D] file:text-white hover:file:bg-[#008F4C] file:cursor-pointer file:transition"
              />
              <p className="text-[11px] text-[#A1A1AA]">
                Format: JPG, PNG, WEBP (foto kamera hingga 15 MB otomatis dikompresi) atau PDF (maks. 3 MB).
              </p>
              {uploadFile && !uploadError && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{uploadFile.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] tabular-nums">{(uploadFile.size / 1024).toFixed(0)} KB</span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadFile(null);
                        setUploadError('');
                        if (uploadModalInputRef.current) uploadModalInputRef.current.value = '';
                      }}
                      aria-label="Hapus file terpilih"
                      className="p-1 rounded-lg hover:bg-white/10 text-emerald-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {uploadError && (
                <div className="p-3 rounded-xl bg-[#E85432]/12 border border-[#E85432]/35 text-xs font-semibold text-[#FCA5A5]">
                  {uploadError}
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row justify-end items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={closeUploadModal}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-40"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleUploadProof}
                disabled={!uploadFile || uploading}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition shadow-sm ${
                  !uploadFile || uploading
                    ? 'bg-white/[0.08] text-[#63636E] cursor-not-allowed'
                    : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] cursor-pointer'
                }`}
              >
                {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{uploading ? 'Mengunggah...' : 'Unggah File'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Form Modal (Portaled) */}
      {showFormModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center z-50 p-3 sm:p-4 overflow-hidden overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label={isEditMode ? 'Edit Data Peserta BPJSTK BPU' : 'Tambah Data Akuisisi BPJSTK BPU'}
          onClick={(e) => { if (e.target === e.currentTarget && !submitting) closeFormModal(); }}
        >
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <h3 className="text-base sm:text-lg font-black text-white truncate">
                {isEditMode ? 'Edit Data Peserta BPJSTK BPU' : 'Tambah Data Akuisisi BPJSTK BPU'}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={closeFormModal}
                aria-label="Tutup dialog"
                className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 touch-target cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                {/* Catatan wajib diisi */}
                <div className="mb-4 p-3.5 bg-[#F59E0B]/12 border border-[#F59E0B]/30 rounded-2xl text-xs font-bold text-white">
                  <span className="font-black">Perhatian:</span> Kolom bertanda <span className="text-[#E85432] font-black">*</span> wajib diisi dengan data valid.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Nama Peserta <span className="text-[#E85432]">*</span>
                    </label>
                    <input
                      type="text"
                      name="nama_peserta"
                      value={formData.nama_peserta}
                      onChange={handleInputChange}
                      className={`w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition ${
                        formErrors.nama_peserta ? 'border-rose-500 ring-2 ring-rose-400' : ''
                      }`}
                      placeholder="Masukkan nama peserta"
                    />
                    {formErrors.nama_peserta && (
                      <p className="mt-1 text-[11px] font-bold text-[#E85432]">{formErrors.nama_peserta}</p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      NIK <span className="text-[#E85432]">*</span>
                    </label>
                    <input
                      type="text"
                      name="nik"
                      value={formData.nik}
                      onChange={handleInputChange}
                      className={`w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition ${
                        formErrors.nik ? 'border-rose-500 ring-2 ring-rose-400' : ''
                      }`}
                      placeholder="Masukkan NIK (minimal 16 digit)"
                    />
                    {formErrors.nik && (
                      <p className="mt-1 text-[11px] font-bold text-[#E85432]">{formErrors.nik}</p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <NeoDatePicker
                      label="Tanggal Pendaftaran"
                      required
                      name="tanggal_pendaftaran"
                      value={formData.tanggal_pendaftaran}
                      onChange={handleInputChange}
                      quickChips={true}
                      helperText={formErrors.tanggal_pendaftaran}
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      No. Telepon
                    </label>
                    <input
                      type="text"
                      name="no_telepon"
                      value={formData.no_telepon}
                      onChange={handleInputChange}
                      className={`w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition ${
                        formErrors.no_telepon ? 'border-rose-500 ring-2 ring-rose-400' : ''
                      }`}
                      placeholder="Masukkan no. telepon"
                    />
                    {formErrors.no_telepon && (
                      <p className="mt-1 text-[11px] font-bold text-[#E85432]">{formErrors.no_telepon}</p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Pekerjaan
                    </label>
                    <input
                      type="text"
                      name="pekerjaan"
                      value={formData.pekerjaan}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                      placeholder="Contoh: Petani, Ojek Online, Pedagang"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      className={`w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition ${
                        formErrors.email ? 'border-rose-500 ring-2 ring-rose-400' : ''
                      }`}
                      placeholder="Masukkan email peserta"
                    />
                    {formErrors.email && (
                      <p className="mt-1 text-[11px] font-bold text-[#E85432]">{formErrors.email}</p>
                    )}
                  </div>

                  <div className="md:col-span-2 min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Program Terdaftar
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'jkk', label: 'JKK (Jaminan Kecelakaan Kerja)', desc: '1% upah (min Rp 10.000)' },
                        { id: 'jkm', label: 'JKM (Jaminan Kematian)', desc: 'Rp 6.800 flat/bulan' },
                        { id: 'jht', label: 'JHT (Jaminan Hari Tua)', desc: '2% upah (min Rp 20.000)' }
                      ].map((prog) => {
                        const isChecked = formData.program_terdaftar.split(',').includes(prog.id.toUpperCase());
                        return (
                          <label
                            key={prog.id}
                            className={`p-3 rounded-2xl border flex items-start gap-2.5 cursor-pointer transition-all min-w-0 ${
                              isChecked
                                ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/45'
                                : 'bg-[#18181D] border-white/[0.08] hover:bg-[#1E1E24]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              id={prog.id}
                              name={prog.id}
                              checked={isChecked}
                              onChange={handleProgramChange}
                              className="mt-0.5 h-4 w-4 accent-[#10B981] rounded cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="block text-xs font-black text-white">{prog.label}</span>
                              <span className="block text-[10px] text-[#A1A1AA] font-medium mt-0.5">{prog.desc}</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Status Progres Otomatis
                    </label>
                    <div className="px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-[#D4D4D8]">
                      {(formData.status_pendaftaran === 'PEMBAYARAN BERHASIL' || formData.status_pendaftaran === 'SUDAH DAFTAR')
                        ? 'SUDAH DAFTAR (Terverifikasi Akuisisi BPU)'
                        : paymentProofFile || formData.status_pendaftaran === 'MENUNGGU VERIFIKASI'
                          ? 'MENUNGGU VERIFIKASI KOORDINATOR'
                          : 'PERCOBAAN DAFTAR (Otomatis jadi Kunjungan BPU sampai bukti pembayaran disetujui)'}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <NeoSelect
                      label="Periode Pendaftaran"
                      name="periode_pelatihan"
                      value={formData.periode_pelatihan}
                      onChange={handleInputChange}
                      placeholder="Pilih periode pendaftaran"
                      options={[
                        { value: '1bulan', label: '1 Bulan' },
                        { value: '2bulan', label: '2 Bulan' },
                        { value: '3bulan', label: '3 Bulan' },
                        { value: '4bulan', label: '4 Bulan' },
                        { value: '5bulan', label: '5 Bulan' },
                        { value: '6bulan', label: '6 Bulan' },
                        { value: '7bulan', label: '7 Bulan' },
                        { value: '8bulan', label: '8 Bulan' },
                        { value: '9bulan', label: '9 Bulan' },
                        { value: '10bulan', label: '10 Bulan' },
                        { value: '11bulan', label: '11 Bulan' },
                        { value: '12bulan', label: '12 Bulan' }
                      ]}
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Biaya Iuran
                    </label>
                    <input
                      type="text"
                      name="biaya"
                      value={formData.biaya ? formatRupiah(formData.biaya) : ''}
                      onChange={handleBiayaChange}
                      className={`w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white tabular-nums focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition ${
                        formErrors.biaya ? 'border-rose-500 ring-2 ring-rose-400' : ''
                      }`}
                      placeholder="Contoh: 16800"
                    />
                    {formErrors.biaya && (
                      <p className="mt-1 text-[11px] font-bold text-[#E85432]">{formErrors.biaya}</p>
                    )}
                    {formData.biaya && (
                      <p className="text-[10px] text-[#A1A1AA] font-semibold mt-1 tabular-nums">
                        Format: {formatRupiah(formData.biaya)}
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Upload Bukti Pembayaran
                    </label>
                    <input
                      ref={paymentProofInputRef}
                      type="file"
                      accept={PROOF_FILE_ACCEPT}
                      onChange={handlePaymentProofChange}
                      className="w-full text-xs text-[#A1A1AA] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-white/[0.1] file:text-xs file:font-bold file:bg-[#18181D] file:text-white hover:file:bg-[#008F4C] file:cursor-pointer file:transition"
                    />
                    <p className="text-[10px] text-[#A1A1AA] font-medium mt-1">
                      JPG, PNG, WEBP (hingga 15 MB, otomatis dikompresi) atau PDF (maks. 3 MB)
                    </p>
                    {paymentProofFile && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{paymentProofFile.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentProofFile(null);
                            setOcrAnalysis(null);
                            if (paymentProofInputRef.current) paymentProofInputRef.current.value = '';
                          }}
                          aria-label="Hapus bukti pembayaran"
                          className="p-0.5 rounded hover:bg-white/10 text-emerald-200 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {isAnalyzingOcr && (
                      <div className="mt-2 p-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs flex items-center gap-2 text-[#A1A1AA]">
                        <div className="w-3.5 h-3.5 border-2 border-[#10B981] border-t-transparent rounded-full animate-spin shrink-0"></div>
                        <span>Menganalisis piksel &amp; OCR bukti transfer...</span>
                      </div>
                    )}

                    {ocrAnalysis && !isAnalyzingOcr && (
                      <div className={`mt-2 p-3 rounded-xl border text-xs space-y-1.5 ${
                        ocrAnalysis.isSuspectedFake
                          ? 'bg-[#E85432]/10 border-rose-500 text-[#E85432]'
                          : 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                      }`}>
                        <div className="flex flex-wrap items-center justify-between gap-1.5 font-black">
                          <span className="flex items-center gap-1.5">
                            {ocrAnalysis.isSuspectedFake ? <AlertCircle className="w-4 h-4 text-[#E85432] shrink-0" /> : <CheckCircle className="w-4 h-4 text-[#9AE636] shrink-0" />}
                            {ocrAnalysis.isSuspectedFake ? 'Peringatan Kualitas Bukti' : 'Bukti Gambar Siap Diunggah'}
                          </span>
                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full border border-current font-bold shrink-0">
                            {ocrAnalysis.bank || 'Verifikasi Manual'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] font-medium tabular-nums">
                          <div>
                            Nominal:{' '}
                            <strong>
                              {typeof ocrAnalysis.nominal === 'number' && Number.isFinite(ocrAnalysis.nominal)
                                ? `Rp ${ocrAnalysis.nominal.toLocaleString('id-ID')}`
                                : 'Verifikasi Koordinator'}
                            </strong>
                          </div>
                          <div className="truncate">
                            Resolusi: <strong>{ocrAnalysis.rawMetrics?.resolution || 'Terbaca'}</strong>
                          </div>
                        </div>
                        {Array.isArray(ocrAnalysis.warnings) && ocrAnalysis.warnings.length > 0 && (
                          <p className="text-[10px] font-bold text-[#E85432]">
                            {ocrAnalysis.warnings.join(' ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2 min-w-0">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Upload Bukti Sosialisasi
                    </label>
                    <input
                      ref={socializationProofInputRef}
                      type="file"
                      accept={PROOF_FILE_ACCEPT}
                      onChange={handleSocializationProofChange}
                      className="w-full text-xs text-[#A1A1AA] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-white/[0.1] file:text-xs file:font-bold file:bg-[#18181D] file:text-white hover:file:bg-[#008F4C] file:cursor-pointer file:transition"
                    />
                    <p className="text-[10px] text-[#A1A1AA] font-medium mt-1">
                      JPG, PNG, WEBP (hingga 15 MB, otomatis dikompresi) atau PDF (maks. 3 MB)
                    </p>
                    {socializationProofFile && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-[#8B5CF6]/12 border border-[#8B5CF6]/35 text-[11px] text-[#C4B5FD] flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{socializationProofFile.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSocializationProofFile(null);
                            if (socializationProofInputRef.current) socializationProofInputRef.current.value = '';
                          }}
                          aria-label="Hapus bukti sosialisasi"
                          className="p-0.5 rounded hover:bg-white/10 text-[#C4B5FD] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row justify-end items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={closeFormModal}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-2xl border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl border border-white/[0.08] text-xs font-black transition-all ${
                    submitting
                      ? 'bg-[#1E1E24] text-[#63636E] cursor-not-allowed shadow-none'
                      : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] cursor-pointer'
                  }`}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{submitting ? 'Menyimpan...' : isEditMode ? 'Perbarui Data' : 'Simpan Data'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Authenticated Proof Preview Modal */}
      <ProofPreviewModal
        isOpen={previewProof.open}
        onClose={() => setPreviewProof((prev) => ({ ...prev, open: false }))}
        url={previewProof.url}
        title={previewProof.title}
        subtitle={previewProof.subtitle}
      />
      </div>
    </Layout>
  );
};

export default AcquisitionResult;