import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, RotateCcw, Trash2, UploadCloud, ZoomIn, AlertTriangle, X } from 'lucide-react';
import type { UserAccount } from '../types/store';
import { apiRequest, getClientUserToken } from '../lib/api';
import { UserAvatar } from './UserAvatar';

interface ProfilePhotoUploaderProps {
  currentAvatarUrl?: string | null;
  fullName: string;
  onUserUpdated: (user: UserAccount) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const CROP_VIEW_SIZE = 240;
const EXPORT_SIZE = 512;

export const ProfilePhotoUploader: React.FC<ProfilePhotoUploaderProps> = ({
  currentAvatarUrl,
  fullName,
  onUserUpdated,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [selectedSrc, setSelectedSrc] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [lastPreparedDataUrl, setLastPreparedDataUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (selectedSrc) URL.revokeObjectURL(selectedSrc);
    };
  }, [selectedSrc]);

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME.has(file.type)) {
      setErrorMsg('Please select a valid JPEG, JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorMsg('Selected image exceeds the 5MB maximum size limit.');
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (selectedSrc) URL.revokeObjectURL(selectedSrc);
      setImgDims({ w: probe.naturalWidth || 512, h: probe.naturalHeight || 512 });
      setSelectedSrc(url);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setLastPreparedDataUrl(null);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setErrorMsg('Could not read this image file. Please choose another photo.');
    };
    probe.src = url;
  };

  const getBaseScale = () => {
    if (!imgDims) return 1;
    return Math.max(CROP_VIEW_SIZE / imgDims.w, CROP_VIEW_SIZE / imgDims.h);
  };

  const exportCroppedDataUrl = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!selectedSrc || !imgDims) {
        reject(new Error('No image selected.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = EXPORT_SIZE;
        canvas.height = EXPORT_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported in this browser.'));
          return;
        }
        const scale = getBaseScale() * zoom;
        const ratio = EXPORT_SIZE / CROP_VIEW_SIZE;
        const drawW = imgDims.w * scale * ratio;
        const drawH = imgDims.h * scale * ratio;
        const dx = EXPORT_SIZE / 2 - drawW / 2 + offset.x * ratio;
        const dy = EXPORT_SIZE / 2 - drawH / 2 + offset.y * ratio;

        ctx.fillStyle = '#061233';
        ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
        ctx.drawImage(img, dx, dy, drawW, drawH);

        const webpData = canvas.toDataURL('image/webp', 0.9);
        const output = webpData.startsWith('data:image/webp')
          ? webpData
          : canvas.toDataURL('image/jpeg', 0.9);
        resolve(output);
      };
      img.onerror = () => reject(new Error('Failed to process cropped image.'));
      img.src = selectedSrc;
    });
  };

  const performUpload = (imageDataUrl: string) => {
    setUploading(true);
    setProgress(8);
    setErrorMsg(null);
    setSuccessMsg(null);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/account/avatar', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'MegaStore');
    const token = getClientUserToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(92, Math.max(10, Math.round((ev.loaded / ev.total) * 90)));
        setProgress(pct);
      }
    };

    xhr.onload = () => {
      setUploading(false);
      let payload: { user?: UserAccount; error?: string } = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}');
      } catch {
        payload = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload.user) {
        setProgress(100);
        onUserUpdated(payload.user);
        setSelectedSrc(null);
        setLastPreparedDataUrl(null);
        setSuccessMsg('Profile photo saved and updated across Mega Store.');
      } else {
        setProgress(0);
        setErrorMsg(payload.error || `Upload failed (${xhr.status}). Please retry.`);
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setProgress(0);
      setErrorMsg('Network interruption during upload. Your previous photo was kept. Click Retry to try again.');
    };

    xhr.send(JSON.stringify({ imageDataUrl }));
  };

  const handleSaveCroppedPhoto = async () => {
    setErrorMsg(null);
    try {
      const prepared = await exportCroppedDataUrl();
      setLastPreparedDataUrl(prepared);
      performUpload(prepared);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to prepare cropped image.');
    }
  };

  const handleDeleteAvatar = async () => {
    setRemoving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/account/avatar', { method: 'DELETE' });
      onUserUpdated(res.user);
      setConfirmRemoveOpen(false);
      setSuccessMsg('Profile photo removed. Default initials avatar restored.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove profile photo.');
    } finally {
      setRemoving(false);
    }
  };

  const baseScale = getBaseScale();
  const displayScale = baseScale * zoom;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <UserAvatar avatarUrl={currentAvatarUrl} name={fullName} size="xl" className="ring-4 ring-white shadow-md" />
        <div className="flex-1 space-y-1.5">
          <h4 className="text-sm font-bold text-[#061233]">Customer Profile Photo</h4>
          <p className="text-xs text-slate-600">
            JPEG, PNG, or WebP up to 5MB. Stored privately per account with automatic crop & zoom framing.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleFileChosen}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="user"
              onChange={handleFileChosen}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#061233] text-white text-xs font-bold hover:bg-white hover:text-[#061233] border border-[#061233] transition disabled:opacity-50"
            >
              <ImagePlus className="w-4 h-4 text-[#FF6B00]" />
              {currentAvatarUrl ? 'Change Photo' : 'Upload Photo'}
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#061233] border border-slate-300 text-xs font-bold hover:border-[#FF6B00] transition disabled:opacity-50"
            >
              <Camera className="w-4 h-4 text-[#FF6B00]" />
              Use Camera
            </button>
            {currentAvatarUrl && !confirmRemoveOpen && (
              <button
                type="button"
                disabled={uploading || removing}
                onClick={() => setConfirmRemoveOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-rose-600 border border-rose-200 text-xs font-bold hover:bg-rose-50 transition disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation prompt before removing profile photo */}
      {confirmRemoveOpen && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-rose-900">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>Remove your current profile photo? Your account will revert to your circular initials badge.</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={removing}
              onClick={() => setConfirmRemoveOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={removing}
              onClick={handleDeleteAvatar}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
            >
              {removing ? 'Removing...' : 'Confirm Remove'}
            </button>
          </div>
        </div>
      )}

      {/* Interactive Crop / Reposition / Zoom Canvas */}
      {selectedSrc && imgDims && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#061233]">Crop &amp; Reposition Profile Photo (512 × 512)</span>
            <button
              type="button"
              onClick={() => {
                setSelectedSrc(null);
                setLastPreparedDataUrl(null);
              }}
              className="text-slate-400 hover:text-slate-700 p-1"
              aria-label="Cancel crop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div
              className="relative overflow-hidden rounded-full border-4 border-[#FF6B00] bg-[#061233] shadow-inner cursor-move touch-none select-none shrink-0"
              style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE }}
              onPointerDown={(e) => {
                setDragging(true);
                dragStartRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragging || !dragStartRef.current) return;
                const dx = e.clientX - dragStartRef.current.px;
                const dy = e.clientY - dragStartRef.current.py;
                setOffset({ x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy });
              }}
              onPointerUp={() => {
                setDragging(false);
                dragStartRef.current = null;
              }}
            >
              <img
                src={selectedSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: imgDims.w * displayScale,
                  height: imgDims.h * displayScale,
                  maxWidth: 'none',
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                }}
              />
            </div>

            <div className="flex-1 w-full space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="w-3.5 h-3.5 text-[#FF6B00]" /> Zoom ({zoom.toFixed(1)}×)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#061233] hover:text-[#FF6B00]"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Frame
                  </button>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#FF6B00]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Drag inside the circular frame to center your face or brand logo.
                </p>
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-[#061233]">
                    <span>Uploading securely...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#FF6B00] transition-all duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleSaveCroppedPhoto}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-bold hover:bg-white hover:text-[#061233] border border-[#FF6B00] transition disabled:opacity-50"
                >
                  <UploadCloud className="w-4 h-4" />
                  {uploading ? 'Uploading...' : 'Save Profile Photo'}
                </button>
                {lastPreparedDataUrl && errorMsg && !uploading && (
                  <button
                    type="button"
                    onClick={() => performUpload(lastPreparedDataUrl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#061233] text-white text-xs font-bold"
                  >
                    Retry Upload
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {lastPreparedDataUrl && !selectedSrc && (
            <button
              type="button"
              onClick={() => performUpload(lastPreparedDataUrl)}
              className="px-2.5 py-1 rounded-lg bg-rose-700 text-white text-[11px] font-bold shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
