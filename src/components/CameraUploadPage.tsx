import {useRef, useState, type ChangeEvent} from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FolderUp,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {uploadBatchPhotos} from '../services/galleryApi';
import type {DepartmentName, PendingPhotoSlot} from '../types/gallery';
import {processImageFile} from '../utils/imageUtils';

interface CameraUploadPageProps {
  uploaderName: string;
  department: DepartmentName;
  onBack: () => void;
  onUploadComplete: (department: DepartmentName) => void;
  onReturnHome: () => void;
}

const MAX_SLOTS = 4;
const PHOTO_TITLE_OPTIONS = [
  'Frame',
  'Bouquet',
  'Wall hangings',
  'Artwork',
  'Crafter',
  'Other items',
] as const;

function createSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function CameraUploadPage({
  uploaderName,
  department,
  onBack,
  onUploadComplete,
  onReturnHome,
}: CameraUploadPageProps) {
  const [slots, setSlots] = useState<Array<PendingPhotoSlot | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [processingSlot, setProcessingSlot] = useState<number | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<number, string>>({});
  const [titleErrors, setTitleErrors] = useState<Record<number, string>>({});
  const [priceErrors, setPriceErrors] = useState<Record<number, string>>({});
  const [submissionId, setSubmissionId] = useState<string>(() => createSubmissionId());

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadedCount, setUploadedCount] = useState<number | null>(null);

  const [uploadedSlotIndices, setUploadedSlotIndices] = useState<number[]>([]);

  const cameraInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const galleryInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const titleInputRefs = useRef<Array<HTMLSelectElement | null>>([]);
  const priceInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const capturedSlots = slots.filter((s): s is PendingPhotoSlot => s !== null);
  const capturedCount = capturedSlots.length;
  const firstEmptyIndex = slots.findIndex((s) => s === null);

  const handleFileSelected = async (
    slotIndex: number,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    // Reset input value so capturing/retaking the same file works reliably
    e.target.value = '';
    if (!file) return;

    setSubmitError(null);
    setSlotErrors((prev) => {
      const next = {...prev};
      delete next[slotIndex];
      return next;
    });
    setProcessingSlot(slotIndex);

    try {
      const processed = await processImageFile(file);
      setSlots((prev) => {
        const next = [...prev];
        const existingTitle = next[slotIndex]?.title || '';
        const existingPrice = next[slotIndex]?.estimatedPrice || '';
        next[slotIndex] = {
          slotIndex,
          previewUrl: processed.previewUrl,
          base64Data: processed.base64Data,
          mimeType: processed.mimeType,
          title: existingTitle,
          estimatedPrice: existingPrice,
          originalFileName: file.name,
          sizeBytes: processed.sizeBytes,
        };
        return next;
      });
      setUploadedSlotIndices((prev) => prev.filter((idx) => idx !== slotIndex));
      setSubmissionId(createSubmissionId());
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotIndex]:
          err instanceof Error ? err.message : 'Unable to process selected photo.',
      }));
    } finally {
      setProcessingSlot(null);
    }
  };

  const handleTitleChange = (slotIndex: number, value: string) => {
    setSlots((prev) => {
      const next = [...prev];
      const current = next[slotIndex];
      if (!current) return prev;
      next[slotIndex] = {...current, title: value};
      return next;
    });
    if (value.trim()) {
      setTitleErrors((prev) => {
        const next = {...prev};
        delete next[slotIndex];
        return next;
      });
    }
  };

  const handlePriceChange = (slotIndex: number, value: string) => {
    setSlots((prev) => {
      const next = [...prev];
      const current = next[slotIndex];
      if (!current) return prev;
      next[slotIndex] = {...current, estimatedPrice: value};
      return next;
    });
    if (value.trim()) {
      setPriceErrors((prev) => {
        const next = {...prev};
        delete next[slotIndex];
        return next;
      });
    }
  };

  const handleRemoveSlot = (slotIndex: number) => {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });
    setTitleErrors((prev) => {
      const next = {...prev};
      delete next[slotIndex];
      return next;
    });
    setPriceErrors((prev) => {
      const next = {...prev};
      delete next[slotIndex];
      return next;
    });
    setSlotErrors((prev) => {
      const next = {...prev};
      delete next[slotIndex];
      return next;
    });
    setUploadedSlotIndices((prev) => prev.filter((idx) => idx !== slotIndex));
    setSubmissionId(createSubmissionId());
  };

  const handleAddAnotherPhoto = () => {
    if (firstEmptyIndex === -1 || capturedCount >= MAX_SLOTS) return;
    cameraInputRefs.current[firstEmptyIndex]?.click();
  };

  const handleSubmitPhotos = async () => {
    if (submitting) return;

    setSubmitError(null);

    if (!uploaderName.trim() || !department) {
      setSubmitError('Missing uploader name or department. Please go back and confirm.');
      return;
    }

    if (capturedCount === 0) {
      setSubmitError('Capture or choose at least 1 photo before submitting.');
      return;
    }

    if (capturedCount > MAX_SLOTS) {
      setSubmitError('Maximum 4 photos are allowed in one submission.');
      return;
    }

    const nextTitleErrors: Record<number, string> = {};
    const nextPriceErrors: Record<number, string> = {};
    let firstMissingTitleSlot: number | null = null;
    let firstMissingPriceSlot: number | null = null;

    for (const slot of capturedSlots) {
      if (!slot.title.trim()) {
        nextTitleErrors[slot.slotIndex] = 'Please select a photo title.';
        if (firstMissingTitleSlot === null) {
          firstMissingTitleSlot = slot.slotIndex;
        }
      }
      if (!slot.estimatedPrice.trim()) {
        nextPriceErrors[slot.slotIndex] = 'Please enter an estimated selling price.';
        if (firstMissingPriceSlot === null) {
          firstMissingPriceSlot = slot.slotIndex;
        }
      }
    }

    if (
      Object.keys(nextTitleErrors).length > 0 ||
      Object.keys(nextPriceErrors).length > 0
    ) {
      setTitleErrors(nextTitleErrors);
      setPriceErrors(nextPriceErrors);
      setSubmitError(
        'Every captured photo must have a title and estimated selling price before uploading.',
      );
      if (firstMissingTitleSlot !== null) {
        titleInputRefs.current[firstMissingTitleSlot]?.focus();
      } else if (firstMissingPriceSlot !== null) {
        priceInputRefs.current[firstMissingPriceSlot]?.focus();
      }
      return;
    }

    setSubmitting(true);
    setUploadProgress(10);
    setUploadStatusText(`Preparing ${capturedCount} ${capturedCount === 1 ? 'photo' : 'photos'}…`);

    const completedSlots = new Set(uploadedSlotIndices);
    const trimmedName = uploaderName.trim();

    try {
      for (let i = 0; i < capturedSlots.length; i++) {
        const slot = capturedSlots[i];
        if (completedSlots.has(slot.slotIndex)) {
          setUploadProgress(Math.round(((i + 1) / capturedSlots.length) * 100));
          continue;
        }

        const startPct = Math.max(10, Math.round((i / capturedSlots.length) * 100));
        setUploadProgress(startPct);
        setUploadStatusText(
          `Uploading photo ${i + 1} of ${capturedSlots.length} to ${department}…`,
        );

        await uploadBatchPhotos({
          uploaderName: trimmedName,
          department,
          submissionId: `${submissionId}_slot_${slot.slotIndex}`,
          photos: [
            {
              imageName: slot.title.trim(),
              estimatedPrice: slot.estimatedPrice.trim(),
              mimeType: slot.mimeType,
              base64Data: slot.base64Data,
            },
          ],
        });

        completedSlots.add(slot.slotIndex);
        setUploadedSlotIndices(Array.from(completedSlots));
        setUploadProgress(Math.round(((i + 1) / capturedSlots.length) * 100));
      }

      setUploadProgress(100);
      setUploadStatusText('Upload complete!');
      setUploadedCount(capturedCount);
    } catch (err) {
      setUploadProgress(0);
      setUploadStatusText('');
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Upload failed. Please check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Success View after verified upload
  if (uploadedCount !== null) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <section className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            {uploadedCount} {uploadedCount === 1 ? 'Photo' : 'Photos'} Uploaded
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Saved to <strong>{department}</strong> by{' '}
            <strong>{uploaderName}</strong>. Your photos are now live in the department
            gallery.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => onUploadComplete(department)}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-emerald-700 px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800"
            >
              View {department} Gallery
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back to Home
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      {/* Header Strip */}
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-700/30 hover:bg-emerald-50/50 hover:text-emerald-800 disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Details</span>
          </button>

          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Capture &amp; Upload Photos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Uploading as <strong className="text-slate-900">{uploaderName}</strong> ·{' '}
            <strong className="text-emerald-800">{department}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-end">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-right">
            <p className="text-xs text-slate-500">Selected</p>
            <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {capturedCount}/{MAX_SLOTS} Photos
            </p>
          </div>
        </div>
      </div>

      {/* Four Independent Photo Slot Boxes */}
      <section className="mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {slots.map((slot, index) => {
          const isProcessing = processingSlot === index;
          const slotError = slotErrors[index];
          const titleError = titleErrors[index];
          const priceError = priceErrors[index];

          return (
            <div
              key={index}
              className={`flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs ${
                !slot ? 'aspect-square' : ''
              }`}
            >
              {/* Hidden file inputs: rear camera preferred + gallery fallback */}
              <input
                ref={(el) => {
                  cameraInputRefs.current[index] = el;
                }}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => handleFileSelected(index, e)}
                aria-label={`Capture Photo ${index + 1} with camera`}
              />
              <input
                ref={(el) => {
                  galleryInputRefs.current[index] = el;
                }}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleFileSelected(index, e)}
                aria-label={`Select Photo ${index + 1} from device gallery`}
              />

              {/* Slot Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-3 py-2">
                <span className="font-display text-xs font-bold text-slate-800 sm:text-sm">
                  Photo {index + 1}
                </span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {slot
                    ? `${Math.max(1, Math.round(slot.sizeBytes / 1024))} KB`
                    : 'Empty'}
                </span>
              </div>

              {isProcessing ? (
                <div className="flex flex-1 flex-col items-center justify-center p-3 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                  <p className="mt-2 text-xs font-medium text-slate-700">
                    Preparing photo…
                  </p>
                </div>
              ) : slot ? (
                <div className="flex flex-1 flex-col p-3">
                  <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={slot.previewUrl}
                      alt={slot.title || `Captured photo ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  {/* Photo Title Input */}
                  <div className="mt-2.5">
                    <label
                      htmlFor={`photo-title-${index}`}
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Photo Title <span className="text-red-600">*</span>
                    </label>
                    <select
                      ref={(el) => {
                        titleInputRefs.current[index] = el;
                      }}
                      id={`photo-title-${index}`}
                      required
                      disabled={submitting}
                      value={slot.title}
                      onChange={(e) => handleTitleChange(index, e.target.value)}
                      className={`mt-1 block h-9 w-full rounded-lg border bg-white px-2.5 text-xs text-slate-900 focus:outline-none ${
                        titleError
                          ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                          : 'border-slate-300 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200'
                      }`}
                    >
                      <option value="">Select photo title…</option>
                      {PHOTO_TITLE_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                    {titleError && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {titleError}
                      </p>
                    )}
                  </div>

                  {/* Estimated Selling Price Input */}
                  <div className="mt-2">
                    <label
                      htmlFor={`photo-price-${index}`}
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Estimated Selling Price <span className="text-red-600">*</span>
                    </label>
                    <input
                      ref={(el) => {
                        priceInputRefs.current[index] = el;
                      }}
                      id={`photo-price-${index}`}
                      type="text"
                      inputMode="decimal"
                      required
                      maxLength={30}
                      disabled={submitting}
                      value={slot.estimatedPrice}
                      onChange={(e) => handlePriceChange(index, e.target.value)}
                      placeholder="e.g., 250 or ₹250"
                      className={`mt-1 block h-9 w-full rounded-lg border bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                        priceError
                          ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                          : 'border-slate-300 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200'
                      }`}
                    />
                    {priceError && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {priceError}
                      </p>
                    )}
                  </div>

                  {/* Controls: Retake, Remove */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => cameraInputRefs.current[index]?.click()}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-700/30 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Retake</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRemoveSlot(index)}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-2.5 text-center sm:p-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => cameraInputRefs.current[index]?.click()}
                    className="group flex w-full flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed border-emerald-700/30 bg-emerald-50/40 px-2 py-2 transition-colors hover:border-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm transition-transform group-hover:scale-105">
                      <Camera className="h-4 w-4" />
                    </span>
                    <span className="mt-1.5 font-display text-xs font-bold text-slate-900">
                      Capture Photo {index + 1}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => galleryInputRefs.current[index]?.click()}
                    className="mt-1.5 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                  >
                    <FolderUp className="h-3 w-3 shrink-0" />
                    <span className="truncate">From gallery</span>
                  </button>

                  {slotError && (
                    <p className="mt-1 text-[10px] font-medium text-red-700">{slotError}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Add Another Photo (hidden once 4/4 photos reached) */}
      {capturedCount < MAX_SLOTS && firstEmptyIndex !== -1 && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            disabled={submitting}
            onClick={handleAddAnotherPhoto}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-emerald-700/30 bg-emerald-50 px-6 py-3 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4 text-emerald-700" />
            <span>
              Add Another Photo ({capturedCount}/{MAX_SLOTS})
            </span>
          </button>
        </div>
      )}

      {/* Pre-Submission Preview Strip */}
      {capturedCount > 0 && (
        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Preview Before Submitting
            </h2>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {capturedCount} ready
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {capturedSlots.map((slot) => (
              <div
                key={slot.slotIndex}
                className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
              >
                <div className="aspect-square w-full overflow-hidden bg-slate-200">
                  <img
                    src={slot.previewUrl}
                    alt={slot.title || `Photo ${slot.slotIndex + 1}`}
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="truncate px-2 py-1 text-[11px] font-semibold text-slate-800">
                  {slot.title.trim() || 'Untitled photo'}
                  {slot.estimatedPrice.trim() ? ` · ${slot.estimatedPrice.trim()}` : ''}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Upload Progress & Error Feedback */}
      {submitting && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
              {uploadStatusText}
            </span>
            <span className="font-mono tabular-nums">{uploadProgress}%</span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-emerald-200">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{width: `${uploadProgress}%`}}
            />
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900"
        >
          {submitError}
        </div>
      )}

      {/* Submit Button */}
      <div className="mt-8 flex flex-col items-stretch justify-end gap-4 border-t border-slate-200/80 pt-6 sm:flex-row sm:items-center">
        <button
          type="button"
          disabled={capturedCount === 0 || submitting}
          onClick={handleSubmitPhotos}
          className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-emerald-700 px-8 py-3.5 text-sm font-bold tracking-wide text-white shadow-md shadow-emerald-900/15 transition-all hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none whitespace-nowrap shrink-0"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>UPLOADING…</span>
            </>
          ) : (
            <>
              <UploadCloud className="h-5 w-5" />
              <span>SUBMIT PHOTOS</span>
            </>
          )}
        </button>
      </div>
    </main>
  );
}
