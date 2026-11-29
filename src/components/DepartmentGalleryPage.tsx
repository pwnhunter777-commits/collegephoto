import {useCallback, useEffect, useState} from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {downloadPhotoFile} from '../services/galleryApi';
import type {DepartmentName, PhotoRecord} from '../types/gallery';
import {formatDisplayDate} from '../utils/imageUtils';

interface DepartmentGalleryPageProps {
  department: DepartmentName;
  photos: PhotoRecord[];
  loading: boolean;
  error: string | null;
  lightboxIndex: number | null;
  onOpenLightbox: (index: number) => void;
  onUpdateLightboxIndex: (index: number) => void;
  onCloseLightbox: () => void;
  onRetry: () => void;
  onBackHome: () => void;
}

export function DepartmentGalleryPage({
  department,
  photos,
  loading,
  error,
  lightboxIndex,
  onOpenLightbox,
  onUpdateLightboxIndex,
  onCloseLightbox,
  onRetry,
  onBackHome,
}: DepartmentGalleryPageProps) {
  const [lightboxFailed, setLightboxFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const activePhoto =
    lightboxIndex !== null && photos[lightboxIndex] ? photos[lightboxIndex] : null;

  useEffect(() => {
    setLightboxFailed(false);
  }, [lightboxIndex, activePhoto?.imageUrl]);

  const handleCloseLightbox = useCallback(() => {
    setDownloadError(null);
    onCloseLightbox();
  }, [onCloseLightbox]);

  const handlePrev = useCallback(() => {
    setDownloadError(null);
    if (lightboxIndex === null || photos.length === 0) return;
    onUpdateLightboxIndex((lightboxIndex - 1 + photos.length) % photos.length);
  }, [lightboxIndex, onUpdateLightboxIndex, photos.length]);

  const handleNext = useCallback(() => {
    setDownloadError(null);
    if (lightboxIndex === null || photos.length === 0) return;
    onUpdateLightboxIndex((lightboxIndex + 1) % photos.length);
  }, [lightboxIndex, onUpdateLightboxIndex, photos.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseLightbox();
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, handleCloseLightbox, handlePrev, handleNext]);

  const handleDownload = async () => {
    if (!activePhoto || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadPhotoFile(activePhoto);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to download photo.',
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      {/* Strictly viewing-only header: Back to Home + Department Name */}
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-700/30 hover:bg-emerald-50/50 hover:text-emerald-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>
          <h1 className="pt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {department}
          </h1>
          <p className="text-sm text-slate-600 tabular-nums">
            {loading
              ? 'Loading department photos…'
              : `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} · Sorted newest first`}
          </p>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({length: 8}).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
            >
              <div className="aspect-[4/3] w-full animate-pulse bg-slate-200/70" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/70" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          role="alert"
          className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-red-200 bg-red-50/70 px-6 py-14 text-center"
        >
          <p className="font-display text-lg font-bold text-red-900">
            Could not load gallery photos
          </p>
          <p className="mt-1 max-w-md text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && photos.length === 0 && (
        <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
            <ImageOff className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
            No photos yet in {department}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">
            Photos uploaded to this department will appear here automatically. Return to
            the Home page whenever you want to add new photos.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Home
          </button>
        </div>
      )}

      {/* Photo Grid */}
      {!loading && !error && photos.length > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map((photo, idx) => (
            <GalleryPhotoCard
              key={photo.imageId}
              photo={photo}
              onClick={() => onOpenLightbox(idx)}
            />
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {activePhoto && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.imageName}
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white backdrop-blur-xs"
        >
          {/* Lightbox Top Controls */}
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold text-white sm:text-lg">
                {activePhoto.imageName}
              </p>
              <p className="truncate text-xs text-slate-300 tabular-nums">
                {activePhoto.department} · {lightboxIndex + 1} of {photos.length}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={handleCloseLightbox}
                aria-label="Close lightbox"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {downloadError && (
            <div className="bg-red-900/80 px-4 py-2 text-center text-xs text-red-100">
              {downloadError}
            </div>
          )}

          {/* Main Image Viewport */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-8">
            {photos.length > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous photo"
                className="absolute left-3 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white transition-colors hover:bg-black/80 sm:left-6"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            {!lightboxFailed ? (
              <img
                src={activePhoto.imageUrl}
                alt={activePhoto.imageName}
                referrerPolicy="no-referrer"
                onError={() => setLightboxFailed(true)}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5 px-8 py-12 text-center">
                <ImageOff className="h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  Unable to load image preview
                </p>
              </div>
            )}

            {photos.length > 1 && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next photo"
                className="absolute right-3 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white transition-colors hover:bg-black/80 sm:right-6"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Bottom Metadata Bar */}
          <div className="border-t border-white/10 bg-black/40 px-4 py-3.5 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-slate-300 sm:text-sm">
              <span>
                Uploaded by{' '}
                <strong className="font-semibold text-white">
                  {activePhoto.uploaderName}
                </strong>
                {activePhoto.estimatedPrice
                  ? ` · Est. Price: ${activePhoto.estimatedPrice}`
                  : ''}
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-300">
                {formatDisplayDate(activePhoto.uploadDate)}
                {activePhoto.uploadTime ? ` · ${activePhoto.uploadTime}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

interface GalleryPhotoCardProps {
  photo: PhotoRecord;
  onClick: () => void;
}

function GalleryPhotoCard({photo, onClick}: GalleryPhotoCardProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photo.imageUrl]);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-700/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {!failed ? (
          <img
            src={photo.imageUrl}
            alt={photo.imageName}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 px-4 text-center text-slate-500">
            <ImageOff className="h-7 w-7 text-slate-400" />
            <span className="mt-1.5 text-xs font-medium">{photo.imageName}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <h2 className="line-clamp-1 font-display text-base font-bold text-slate-900 group-hover:text-emerald-800">
          {photo.imageName}
          {photo.estimatedPrice ? ` · ${photo.estimatedPrice}` : ''}
        </h2>
        <p className="mt-1.5 truncate text-xs text-slate-500 tabular-nums">
          <span>{photo.uploaderName}</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span>{formatDisplayDate(photo.uploadDate)}</span>
        </p>
      </div>
    </button>
  );
}
