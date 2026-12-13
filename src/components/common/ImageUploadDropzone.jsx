import React, { useRef, useState } from 'react';
import adminApi, { resolveFileUrl, unresolveFileUrl } from '../../services/adminApi';
import {
  Upload,
  Image as ImageIcon,
  Trash2,
  Star,
  AlertCircle,
  CheckCircle2,
  Loader2
} from 'lucide-react';

const ACCEPTED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
  '.bmp',
  '.gif',
  '.tiff',
  '.tif'
]);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

function isSupportedImageFile(file) {
  if (!file) return false;
  const nameLower = String(file.name || '').toLowerCase();
  const dotIdx = nameLower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? nameLower.slice(dotIdx) : '';
  return ACCEPTED_EXTENSIONS.has(ext) || String(file.type || '').toLowerCase().startsWith('image/');
}

/**
 * Unified multi-image upload component used for both Property Images and Maintenance Issue Photos.
 * Uploads files to backend `/api/Upload` which validates, converts to WEBP, and uploads to ImgBB.
 */
export default function ImageUploadDropzone({
  label = 'Attach Photos',
  images = [],
  onAddImages,
  onRemoveImage,
  coverUrl = '',
  onSetCover,
  showCoverControl = false,
  onUploadingChange,
  disabled = false
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const setUploadingState = (flag) => {
    setIsUploading(flag);
    if (onUploadingChange) onUploadingChange(flag);
  };

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0 || isUploading || disabled) return;

    setErrorMsg('');
    setSuccessMsg('');

    for (const file of files) {
      if (!isSupportedImageFile(file)) {
        setErrorMsg(
          `Unsupported file "${file.name}". Allowed formats: JPG, JPEG, PNG, WEBP, HEIC, HEIF, BMP, GIF, TIFF.`
        );
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 25 MB size limit.`);
        return;
      }
    }

    setUploadingState(true);
    setProgress({ current: 0, total: files.length });

    try {
      const uploadedItems = [];
      for (let idx = 0; idx < files.length; idx += 1) {
        const file = files[idx];
        const res = await adminApi.uploadFile(file);
        if (!res?.url) {
          throw new Error(`Upload failed for "${file.name}".`);
        }
        const rawUrl = unresolveFileUrl(res.url);
        uploadedItems.push({
          id: `img-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          url: rawUrl,
          fileName: res.fileName || file.name,
          fileType: res.fileType || 'image/webp',
          fileSizeFormatted:
            res.fileSizeFormatted || `${Math.max(1, Math.round(file.size / 1024))} KB`,
          fileSizeBytes: res.fileSizeBytes || file.size || 0
        });
        setProgress({ current: idx + 1, total: files.length });
      }

      if (uploadedItems.length > 0 && onAddImages) {
        onAddImages(uploadedItems);
        setSuccessMsg(
          uploadedItems.length === 1
            ? 'Image uploaded successfully.'
            : `${uploadedItems.length} images uploaded successfully.`
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploadingState(false);
    }
  };

  const handleFileInput = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    processFiles(files);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;
    const files = Array.from(e.dataTransfer?.files || []);
    processFiles(files);
  };

  const progressPct =
    progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {label && (
        <label className="form-label" style={{ margin: 0 }}>
          {label}
        </label>
      )}

      {/* Unified Drag & Drop + Upload Button Card */}
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled && !isUploading) setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled && !isUploading) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        style={{
          border: `2px dashed ${isDragging ? 'var(--primary-blue)' : 'var(--border-color)'}`,
          borderRadius: 'var(--radius-lg)',
          padding: '1.35rem 1.25rem',
          backgroundColor: isDragging ? 'var(--primary-blue-subtle)' : 'var(--bg-subtle)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: '0.625rem',
          transition: 'all var(--transition-fast)'
        }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--primary-blue)'
          }}
        >
          {isUploading ? <Loader2 size={20} className="animate-spin" /> : <ImageIcon size={20} />}
        </div>

        <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--dark-navy)' }}>
          {isUploading
            ? `Uploading ${progress.current} of ${progress.total} image(s)...`
            : 'Drag & drop photos here'}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={disabled || isUploading}
          onClick={() => inputRef.current?.click()}
        >
          {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          {isUploading ? 'Uploading...' : 'Upload Images'}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.bmp,.gif,.tiff,.tif,image/*"
          multiple
          disabled={disabled || isUploading}
          onChange={handleFileInput}
          style={{ display: 'none' }}
        />

        {isUploading && (
          <div style={{ width: '100%', maxWidth: '320px', marginTop: '0.25rem' }}>
            <div
              style={{
                width: '100%',
                height: '6px',
                borderRadius: '999px',
                backgroundColor: 'var(--border-color)',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  width: `${Math.max(10, progressPct)}%`,
                  height: '100%',
                  backgroundColor: 'var(--primary-blue)',
                  transition: 'width 200ms ease'
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Unified Error / Success Feedback */}
      {errorMsg && (
        <div
          style={{
            padding: '0.625rem 0.875rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--error-bg)',
            border: '1px solid var(--error-border)',
            color: 'var(--error)',
            fontSize: '0.8125rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          <AlertCircle size={15} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && !errorMsg && (
        <div
          style={{
            padding: '0.55rem 0.875rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success)',
            fontSize: '0.8125rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Unified Image Preview Cards */}
      {images.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 175px), 1fr))',
            gap: '0.875rem'
          }}
        >
          {images.map((item, idx) => {
            const rawUrl = typeof item === 'string' ? item : item.url;
            const fileName =
              (typeof item === 'object' && item?.fileName) || `Image ${idx + 1}`;
            const previewSrc = resolveFileUrl(rawUrl);
            const isCover = showCoverControl && coverUrl && rawUrl === coverUrl;

            return (
              <div
                key={(typeof item === 'object' && item?.id) || `${rawUrl}-${idx}`}
                className="card"
                style={{
                  overflow: 'hidden',
                  border: isCover
                    ? '2px solid var(--primary-blue)'
                    : '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: 'var(--bg-card)'
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    height: '138px',
                    backgroundColor: 'var(--bg-subtle)'
                  }}
                >
                  <img
                    src={previewSrc}
                    alt={fileName}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block'
                    }}
                  />
                  {isCover && (
                    <span
                      className="badge badge-blue"
                      style={{
                        position: 'absolute',
                        top: '0.45rem',
                        left: '0.45rem',
                        backgroundColor: 'var(--primary-blue)',
                        color: '#FFFFFF'
                      }}
                    >
                      <Star size={11} />
                      Primary Cover
                    </span>
                  )}
                </div>

                <div
                  style={{
                    padding: '0.5rem 0.625rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.4rem'
                  }}
                >
                  {showCoverControl ? (
                    isCover ? (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--primary-blue)',
                          fontWeight: 700
                        }}
                      >
                        Cover Photo
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onSetCover && onSetCover(rawUrl)}
                      >
                        Set as Cover
                      </button>
                    )
                  ) : (
                    <span
                      className="text-xs text-muted"
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1
                      }}
                      title={fileName}
                    >
                      {fileName}
                    </span>
                  )}

                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    onClick={() => {
                      setSuccessMsg('');
                      if (onRemoveImage) onRemoveImage(item, idx);
                    }}
                    style={{ color: 'var(--error)' }}
                    title="Remove Image"
                    aria-label={`Remove ${fileName}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
