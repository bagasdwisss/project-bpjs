// src/components/Admin/SignatureCaptureInput.jsx
import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Upload, Trash2, CheckCircle2, RotateCcw, Sparkles, Image as ImageIcon } from 'lucide-react';

/**
 * SignatureCaptureInput
 * Allows administrators to either:
 * 1. Draw/paint signature directly on a canvas (mouse or touch)
 * 2. Upload a photo of a signature on paper and extract it into a transparent PNG signature
 */
const SignatureCaptureInput = ({ label, roleTitle, signerName, value, onChange }) => {
  const [mode, setMode] = useState('preview'); //'preview' |'draw' |'upload'
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [previewExtracted, setPreviewExtracted] = useState(null);

  // Initialize canvas when entering draw mode
  useEffect(() => {
    if (mode === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 2.8;
      ctx.lineCap ='round';
      ctx.lineJoin ='round';
      ctx.strokeStyle ='#00552B'; // Official BPJS deep green ink
      setHasDrawn(false);
    }
  }, [mode]);

  // Coordinate helper taking canvas scaling into account
  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e) => {
    if (e.cancelable && e.touches) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    if (e.cancelable && e.touches) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSaveCanvasSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange(dataUrl);
    setMode('preview');
  };

  // Image Upload with Automatic Background Transparency Extraction
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtracting(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Create an offscreen processing canvas
        const offscreen = document.createElement('canvas');
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        offscreen.width = w;
        offscreen.height = h;

        const ctx = offscreen.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Background transparency extraction algorithm
        // Threshold: pixels with brightness > 185 become completely transparent
        // Dark ink strokes are sharpened and tinted into official deep green/black
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;

          if (brightness > 185) {
            data[i + 3] = 0; // Transparent
          } else {
            // Keep ink stroke, enhance contrast
            data[i] = 0;       // R
            data[i + 1] = 85;  // G (#00552B)
            data[i + 2] = 43;  // B
            data[i + 3] = Math.min(255, Math.round((1 - brightness / 185) * 320)); // Smooth anti-aliased edge
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const transparentDataUrl = offscreen.toDataURL('image/png');
        setPreviewExtracted(transparentDataUrl);
        setExtracting(false);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleApplyExtractedSignature = () => {
    if (!previewExtracted) return;
    onChange(previewExtracted);
    setPreviewExtracted(null);
    setMode('preview');
  };

  const handleRemoveSignature = () => {
    onChange('');
    setMode('preview');
  };

  return (
    <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-2xl space-y-3">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
        <div>
          <span className="text-xs font-bold text-white flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-[#10B981]" />
            {label}
          </span>
          <p className="text-[10px] text-[#A1A1AA] font-medium">
            Untuk: <strong className="text-white">{signerName ||'Pejabat Terkait'}</strong> ({roleTitle})
          </p>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-1.5 shrink-0">
          {value ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
              <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
              Tanda Tangan Aktif
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
              Spesimen Default (Belum Diinput)
            </span>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {mode === 'preview' && (
        <div className="space-y-3">
          {/* Active Signature Box (Print-Ready White Paper Preview for Official Ink Visibility) */}
          <div 
            className="h-28 rounded-xl border border-dashed border-white/[0.18] flex items-center justify-center p-2 relative overflow-hidden"
            style={{
              backgroundColor: '#FFFFFF',
              backgroundImage: 'radial-gradient(#D4D4D8 0.75px, transparent 0.75px)',
              backgroundSize: '12px 12px'
            }}
          >
            {value ? (
              <img 
                src={value} 
                alt={`Tanda Tangan ${signerName}`} 
                className="max-h-24 max-w-full object-contain drop-shadow-sm select-none"
              />
            ) : (
              <div className="text-center space-y-1 px-2">
                <PenTool className="w-6 h-6 text-zinc-400 mx-auto" />
                <p className="text-[11px] font-bold text-zinc-600">Belum ada tanda tangan digital</p>
                <p className="text-[10px] text-zinc-400">Pilih metode input di bawah untuk menambahkan tanda tangan</p>
              </div>
            )}
          </div>

          {/* Action Buttons to Choose Method */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('draw')}
              className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[#A78BFA] font-bold text-xs border border-[#8B5CF6]/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 multiline whitespace-normal text-center"
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>Lukis Langsung</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('upload')}
              className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] font-bold text-xs border border-[#F59E0B]/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 multiline whitespace-normal text-center"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Ekstrak Foto</span>
            </button>

            {value && (
              <button
                type="button"
                onClick={handleRemoveSignature}
                className="px-3 py-2 rounded-xl bg-[#E85432]/15 hover:bg-[#E85432]/25 text-[#E85432] font-bold text-xs border border-[#E85432]/30 transition-all flex items-center justify-center gap-1 cursor-pointer shrink-0"
                title="Hapus tanda tangan ini"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODE 1: LUKIS LANGSUNG PADA KANVAS */}
      {mode === 'draw' && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-white uppercase tracking-wide">
              Kanvas Tanda Tangan Digital
            </span>
            <span className="text-[10px] text-[#A1A1AA] font-medium">Goreskan mouse atau jari pada kotak di bawah</span>
          </div>

          <div className="border-2 border-[#10B981] rounded-xl overflow-hidden bg-white shadow-inner relative">
            <canvas
              ref={canvasRef}
              width={480}
              height={140}
              className="w-full aspect-[24/7] h-auto touch-none cursor-crosshair block"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
            <div className="absolute bottom-1 right-2 pointer-events-none text-[9px] font-bold text-zinc-400 select-none">
              Area Tanda Tangan BPJSTK
            </div>
          </div>

          <div className="flex flex-col-reverse xl:flex-row xl:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={clearCanvas}
              className="w-full xl:w-auto px-3 py-2 rounded-xl bg-[#121216] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white font-bold text-xs border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Bersihkan</span>
            </button>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode('preview')}
                className="flex-1 xl:flex-initial px-3 py-2 rounded-xl bg-[#121216] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white font-bold text-xs border border-white/[0.08] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveCanvasSignature}
                disabled={!hasDrawn}
                className="flex-1 xl:flex-initial px-4 py-2 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors multiline whitespace-normal text-center"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Terapkan TTD</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: UNGGAH FOTO & EKSTRAKSI BACKGROUND TRANSPARAN */}
      {mode === 'upload' && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-white uppercase tracking-wide flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span>Ekstraksi Gambar Tanda Tangan</span>
            </span>
            <span className="text-[10px] text-[#A1A1AA]">JPG, PNG, WEBP</span>
          </div>

          <div className="p-3.5 bg-[#121216] rounded-xl border border-white/[0.08] text-center space-y-2">
            <input
              type="file"
              accept="image/*"
              id={`upload-${roleTitle.replace(/\s+/g, '-')}`}
              onChange={handleImageUpload}
              className="hidden"
            />
            <label
              htmlFor={`upload-${roleTitle.replace(/\s+/g, '-')}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#1E1E24] text-white border border-white/[0.12] text-xs font-bold cursor-pointer active:scale-95 transition-all max-w-full"
            >
              <ImageIcon className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>Pilih Foto Tanda Tangan</span>
            </label>
            <p className="text-[10px] text-[#A1A1AA] leading-relaxed">
              Sistem akan otomatis menghapus warna kertas putih dan menyisakan goresan tinta transparan berkualitas tinggi.
            </p>
          </div>

          {extracting && (
            <div className="p-3 text-center text-xs font-bold text-[#A1A1AA] animate-pulse">
              Memproses &amp; menghapus background kertas...
            </div>
          )}

          {previewExtracted && (
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#10B981] block">
                Hasil Ekstraksi Transparan (Siap Digunakan):
              </span>
              <div 
                className="h-24 rounded-xl border border-[#10B981]/50 flex items-center justify-center p-2 overflow-hidden"
                style={{
                  backgroundColor: '#FFFFFF',
                  backgroundImage: 'radial-gradient(#D4D4D8 0.75px, transparent 0.75px)',
                  backgroundSize: '12px 12px'
                }}
              >
                <img 
                  src={previewExtracted} 
                  alt="Hasil Ekstraksi" 
                  className="max-h-20 max-w-full object-contain drop-shadow"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPreviewExtracted(null)}
                  className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#121216] border border-white/[0.08] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white font-bold text-xs cursor-pointer"
                >
                  Ulangi
                </button>
                <button
                  type="button"
                  onClick={handleApplyExtractedSignature}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Terapkan Hasil</span>
                </button>
              </div>
            </div>
          )}

          <div className="text-right">
            <button
              type="button"
              onClick={() => {
                setPreviewExtracted(null);
                setMode('preview');
              }}
              className="text-xs font-bold text-[#A1A1AA] hover:text-white underline cursor-pointer"
            >
              Kembali ke Pratinjau
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SignatureCaptureInput;
