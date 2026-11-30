import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  FolderOpen,
  ImageOff,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  ApiHttpError,
  deleteAdminPhoto,
  fetchAdminPhotos,
  fetchAdminStatus,
  loginAdmin,
  logoutAdmin,
  setupAdminPassword,
} from '../services/galleryApi';
import {DEPARTMENTS, type DepartmentName, type PhotoRecord} from '../types/gallery';
import {formatDisplayDate} from '../utils/imageUtils';

interface AdminModalProps {
  isOpen: boolean;
  adminToken: string | null;
  onTokenChange: (token: string | null) => void;
  onClose: () => void;
  onPhotosMutated: () => void;
}

interface StudentGroup {
  studentKey: string;
  studentName: string;
  photos: PhotoRecord[];
}

export function AdminModal({
  isOpen,
  adminToken,
  onTokenChange,
  onClose,
  onPhotosMutated,
}: AdminModalProps) {
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [selectedDept, setSelectedDept] = useState<DepartmentName | null>(null);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [expandedStudentKey, setExpandedStudentKey] = useState<string | null>(null);
  const [confirmDeleteStudentKey, setConfirmDeleteStudentKey] = useState<string | null>(
    null,
  );
  const [deletingStudentKey, setDeletingStudentKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetToExpiredSession = useCallback(() => {
    onTokenChange(null);
    setPhotos([]);
    setSelectedDept(null);
    setExpandedStudentKey(null);
    setConfirmDeleteStudentKey(null);
    setConfirmDeleteId(null);
    setAuthError('Admin session expired. Please enter the admin PIN again.');
  }, [onTokenChange]);

  const loadAllAdminPhotos = useCallback(
    async (token: string) => {
      setLoadingPhotos(true);
      setPhotoError(null);
      try {
        const list = await fetchAdminPhotos(token);
        setPhotos(list);
      } catch (err) {
        if (err instanceof ApiHttpError && err.status === 401) {
          resetToExpiredSession();
          return;
        }
        setPhotoError(
          err instanceof Error ? err.message : 'Failed to load admin photos.',
        );
      } finally {
        setLoadingPhotos(false);
      }
    },
    [resetToExpiredSession],
  );

  useEffect(() => {
    if (!isOpen) {
      setAuthError(null);
      return;
    }
    setShowPassword(false);
    setShowConfirmPassword(false);

    if (!adminToken) {
      setCheckingStatus(true);
      fetchAdminStatus()
        .then((status) => {
          setNeedsSetup(Boolean(status.needsSetup));
        })
        .catch(() => {})
        .finally(() => setCheckingStatus(false));
    } else {
      setAuthError(null);
      loadAllAdminPhotos(adminToken);
    }
  }, [isOpen, adminToken, loadAllAdminPhotos]);

  const departmentStats = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const deptPhotos = photos.filter((p) => p.department === dept);
      const uniqueStudents = new Set(
        deptPhotos.map((p) => p.uploaderName.trim().toLowerCase()),
      );
      return {
        department: dept,
        photoCount: deptPhotos.length,
        studentCount: uniqueStudents.size,
      };
    });
  }, [photos]);

  const studentGroups = useMemo<StudentGroup[]>(() => {
    if (!selectedDept) return [];
    const deptPhotos = photos.filter((p) => p.department === selectedDept);
    const map = new Map<string, StudentGroup>();

    for (const photo of deptPhotos) {
      const displayName = photo.uploaderName.trim() || 'Unknown';
      const key = displayName.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.photos.push(photo);
      } else {
        map.set(key, {
          studentKey: key,
          studentName: displayName,
          photos: [photo],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.studentName.localeCompare(b.studentName),
    );
  }, [photos, selectedDept]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (needsSetup) {
      if (!/^\d{4,12}$/.test(password)) {
        setAuthError('PIN must be 4 to 12 digits.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('PINs do not match.');
        return;
      }
    } else if (!password) {
      setAuthError('Please enter the admin PIN.');
      return;
    }

    setAuthLoading(true);
    try {
      const token = needsSetup
        ? await setupAdminPassword(password)
        : await loginAdmin(password);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setNeedsSetup(false);
      setSelectedDept(null);
      onTokenChange(token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (adminToken) {
      await logoutAdmin(adminToken);
    }
    onTokenChange(null);
    setPhotos([]);
    setSelectedDept(null);
    setExpandedStudentKey(null);
    setConfirmDeleteStudentKey(null);
    setConfirmDeleteId(null);
  };

  const handleDeleteSinglePhoto = async (imageId: string) => {
    if (!adminToken) return;
    setDeletingId(imageId);
    setPhotoError(null);
    try {
      await deleteAdminPhoto(adminToken, imageId);
      setPhotos((prev) => prev.filter((p) => p.imageId !== imageId));
      setConfirmDeleteId(null);
      onPhotosMutated();
    } catch (err) {
      if (err instanceof ApiHttpError && err.status === 401) {
        resetToExpiredSession();
        return;
      }
      setPhotoError(
        err instanceof Error ? err.message : 'Failed to delete photo.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteStudentPhotos = async (group: StudentGroup) => {
    if (!adminToken) return;
    setDeletingStudentKey(group.studentKey);
    setPhotoError(null);
    try {
      const deletedIds = new Set<string>();
      for (const photo of group.photos) {
        await deleteAdminPhoto(adminToken, photo.imageId);
        deletedIds.add(photo.imageId);
      }
      setPhotos((prev) => prev.filter((p) => !deletedIds.has(p.imageId)));
      setConfirmDeleteStudentKey(null);
      setExpandedStudentKey(null);
      onPhotosMutated();
    } catch (err) {
      if (err instanceof ApiHttpError && err.status === 401) {
        resetToExpiredSession();
        return;
      }
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Failed to delete all photos for this student.',
      );
      loadAllAdminPhotos(adminToken);
    } finally {
      setDeletingStudentKey(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Photo Management"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                Admin Panel
              </h2>
              <p className="text-xs text-slate-500">
                {!adminToken
                  ? 'PIN required'
                  : selectedDept
                    ? `${selectedDept} · Student Uploads`
                    : 'Select a department'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {adminToken && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {!adminToken ? (
            <div className="mx-auto max-w-md py-6">
              {checkingStatus ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                </div>
              ) : (
                <form onSubmit={handleAuthSubmit} className="space-y-5">
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                    <div className="text-xs leading-relaxed text-slate-600">
                      {needsSetup
                        ? 'No admin PIN is configured yet. Set a 4 to 12 digit numeric PIN to protect photo deletions.'
                        : 'Enter the numeric admin PIN to view departments, student uploads, and delete photos.'}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-pin"
                      className="block text-sm font-semibold text-slate-800"
                    >
                      {needsSetup ? 'Create Admin PIN' : 'Admin PIN'}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="admin-pin"
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={12}
                        autoComplete="off"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                        placeholder={
                          needsSetup ? '4 to 12 digit PIN' : 'Enter admin PIN'
                        }
                        className="block h-12 w-full rounded-xl border border-slate-300 pl-4 pr-20 font-mono text-lg font-semibold tracking-[0.4em] text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide PIN' : 'Show PIN'}
                        aria-pressed={showPassword}
                        className="absolute inset-y-1 right-1 inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
                      >
                        {showPassword ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Show</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {needsSetup && (
                    <div>
                      <label
                        htmlFor="admin-pin-confirm"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Confirm Admin PIN
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="admin-pin-confirm"
                          type={showConfirmPassword ? 'text' : 'password'}
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={12}
                          autoComplete="off"
                          required
                          value={confirmPassword}
                          onChange={(e) =>
                            setConfirmPassword(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="Re-enter PIN"
                          className="block h-12 w-full rounded-xl border border-slate-300 pl-4 pr-20 font-mono text-lg font-semibold tracking-[0.4em] text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? 'Hide confirm PIN' : 'Show confirm PIN'
                          }
                          aria-pressed={showConfirmPassword}
                          className="absolute inset-y-1 right-1 inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
                        >
                          {showConfirmPassword ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {authError && (
                    <p className="text-xs font-medium text-red-700">{authError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{needsSetup ? 'Set Admin PIN' : 'Unlock Admin Panel'}</span>
                  </button>
                </form>
              )}
            </div>
          ) : loadingPhotos ? (
            <div className="flex items-center justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
            </div>
          ) : !selectedDept ? (
            /* Step 1: List all department names one by one */
            <div className="space-y-3">
              {photoError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {photoError}
                </div>
              )}

              <p className="text-xs font-medium text-slate-500">
                All departments ({DEPARTMENTS.length})
              </p>

              <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                {departmentStats.map((stat) => (
                  <button
                    key={stat.department}
                    type="button"
                    onClick={() => {
                      setSelectedDept(stat.department);
                      setExpandedStudentKey(null);
                      setConfirmDeleteStudentKey(null);
                      setConfirmDeleteId(null);
                    }}
                    className="group flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                        <FolderOpen className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-slate-900 group-hover:text-emerald-800">
                          {stat.department}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {stat.studentCount}{' '}
                          {stat.studentCount === 1 ? 'student' : 'students'} ·{' '}
                          {stat.photoCount}{' '}
                          {stat.photoCount === 1 ? 'photo' : 'photos'}
                        </p>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Step 2: Selected department -> students with upload counts & delete buttons */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDept(null);
                    setExpandedStudentKey(null);
                    setConfirmDeleteStudentKey(null);
                    setConfirmDeleteId(null);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Departments</span>
                </button>

                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {studentGroups.length}{' '}
                  {studentGroups.length === 1 ? 'student' : 'students'}
                </span>
              </div>

              {photoError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {photoError}
                </div>
              )}

              {studentGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-12 text-center">
                  <ImageOff className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No photos uploaded in {selectedDept} yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                  {studentGroups.map((group) => {
                    const isExpanded = expandedStudentKey === group.studentKey;
                    const isConfirmingStudent =
                      confirmDeleteStudentKey === group.studentKey;
                    const isDeletingStudent =
                      deletingStudentKey === group.studentKey;

                    return (
                      <div key={group.studentKey} className="bg-white">
                        {/* Student Summary Row */}
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                              <User className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-display text-sm font-bold text-slate-900">
                                {group.studentName}
                              </p>
                              <p className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                                Total uploaded: {group.photos.length}{' '}
                                {group.photos.length === 1 ? 'image' : 'images'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentKey(
                                  isExpanded ? null : group.studentKey,
                                )
                              }
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <span>{isExpanded ? 'Hide Photos' : 'View Photos'}</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>

                            {isConfirmingStudent ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeletingStudent}
                                  onClick={() => handleDeleteStudentPhotos(group)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60"
                                >
                                  {isDeletingStudent ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                  <span>Confirm Delete All</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeletingStudent}
                                  onClick={() => setConfirmDeleteStudentKey(null)}
                                  className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteStudentKey(group.studentKey)
                                }
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete Photos</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Individual Photos for this student */}
                        {isExpanded && (
                          <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/70 px-4 py-2">
                            {group.photos.map((photo) => {
                              const isConfirming = confirmDeleteId === photo.imageId;
                              const isDeleting = deletingId === photo.imageId;

                              return (
                                <div
                                  key={photo.imageId}
                                  className="flex flex-col gap-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <img
                                      src={photo.imageUrl}
                                      alt={photo.imageName}
                                      referrerPolicy="no-referrer"
                                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold text-slate-900">
                                        {photo.imageName}
                                        {photo.estimatedPrice
                                          ? ` · ${photo.estimatedPrice}`
                                          : ''}
                                      </p>
                                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                        {formatDisplayDate(photo.uploadDate)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                                    {isConfirming ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isDeleting}
                                          onClick={() =>
                                            handleDeleteSinglePhoto(photo.imageId)
                                          }
                                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-red-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60"
                                        >
                                          {isDeleting ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <Trash2 className="h-3 w-3" />
                                          )}
                                          <span>Confirm</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDeleting}
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(photo.imageId)}
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        <span>Delete</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
