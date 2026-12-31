import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, SwitchCamera, Upload, X } from 'lucide-react';
import { nativePhotoToFile, pickNativeAndroidPhotos } from '../lib/nativePhotoPicker';

interface PetCameraModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onCapture: (file: File) => void | Promise<void>;
  onFallbackUpload?: () => void;
}

export function PetCameraModal({
  open,
  title = 'Take a Pet Photo',
  subtitle = 'Point your camera at your pet and tap the yellow shutter button',
  onClose,
  onCapture,
}: PetCameraModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedUrl, setCapturedUrl] = useState('');
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setStarting(true);
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setCameraError(
          'Live camera is not available in this browser. You can upload a photo from your device instead.',
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was blocked. Allow camera access in your browser bar, or upload a photo instead.'
            : err instanceof DOMException && err.name === 'NotFoundError'
              ? 'No camera was found on this device. You can upload a pet photo instead.'
              : 'Could not start the camera right now. Try again or upload a photo instead.';
        setCameraError(message);
      } finally {
        setStarting(false);
      }
    },
    [stopStream],
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl('');
      setCapturedFile(null);
      setCameraError('');
      setSaving(false);
      return;
    }

    if (!capturedFile) {
      void startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [open, facingMode, capturedFile, startCamera, stopStream]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopStream();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopStream]);

  if (!open) return null;

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `pet411_photo_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopStream();
        setCapturedUrl(previewDataUrl);
        setCapturedFile(file);
      },
      'image/jpeg',
      0.9,
    );
  };

  const handlePickUpload = async () => {
    if (saving) return;
    try {
      const nativePhotos = await pickNativeAndroidPhotos({
        allowMultiple: false,
        maxCount: 1,
        fitAlbum: true,
      });
      if (nativePhotos !== null) {
        if (nativePhotos.length > 0) {
          setSaving(true);
          try {
            stopStream();
            await onCapture(nativePhotoToFile(nativePhotos[0]));
            onClose();
          } finally {
            setSaving(false);
          }
        }
        return;
      }
    } catch {
      // Fall back to standard file picker
    }
    fileInputRef.current?.click();
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file || saving) return;
    setSaving(true);
    try {
      stopStream();
      await onCapture(file);
      onClose();
    } finally {
      inputEl.value = '';
      setSaving(false);
    }
  };

  const handleRetake = () => {
    setCapturedUrl('');
    setCapturedFile(null);
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleConfirmUse = async () => {
    if (!capturedFile || saving) return;
    setSaving(true);
    try {
      await onCapture(capturedFile);
      stopStream();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    stopStream();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 px-safe"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleDirectUpload}
        className="sr-only"
      />

      <div className="w-full max-w-lg rounded-3xl bg-[#111111] text-white border-2 border-[#FACC15] overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#FACC15] shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <p className="text-xs text-white/70 mt-0.5 truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder / Preview Stage */}
        <div className="relative bg-black aspect-[4/3] max-h-[54dvh] w-full overflow-hidden flex items-center justify-center flex-1">
          {capturedUrl ? (
            <img
              src={capturedUrl}
              alt="Captured pet preview"
              className="w-full h-full object-cover"
            />
          ) : cameraError ? (
            <div className="p-6 text-center space-y-4 max-w-sm">
              <div className="w-12 h-12 rounded-2xl bg-[#FACC15]/15 text-[#FACC15] flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-white/90 leading-relaxed">{cameraError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Try Camera Again
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handlePickUpload()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {saving ? 'Uploading...' : 'Upload Photo Instead'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {starting && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-xs text-white/80">
                  <Camera className="w-7 h-7 text-[#FACC15] animate-pulse" />
                  <span>Starting camera...</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="p-4 sm:p-5 bg-[#111111] border-t border-white/10">
          {capturedFile ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRetake}
                disabled={saving}
                className="min-h-[48px] px-4 rounded-2xl bg-white/12 hover:bg-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Retake
              </button>
              <button
                type="button"
                onClick={handleConfirmUse}
                disabled={saving}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving Photo...' : 'Use Photo'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleFlipCamera}
                disabled={starting || !!cameraError}
                className="min-h-[48px] px-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap transition-colors"
              >
                <SwitchCamera className="w-4 h-4 text-[#FACC15]" />
                Flip
              </button>

              <button
                type="button"
                onClick={handleTakeSnapshot}
                disabled={!cameraReady || starting || !!cameraError}
                className="flex-1 max-w-[220px] min-h-[52px] px-5 rounded-2xl bg-[#FACC15] hover:bg-[#FDE047] text-[#111111] text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-all disabled:opacity-40"
              >
                <Camera className="w-5 h-5" />
                Take Photo
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePickUpload()}
                className="min-h-[48px] px-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60"
              >
                <Upload className="w-4 h-4 text-[#FACC15]" />
                Upload
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
