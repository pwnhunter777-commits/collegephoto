import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  ImageOff,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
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
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [deptFilter, setDeptFilter] = useState<DepartmentName | 'ALL'>('ALL');
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAdminPhotos = useCallback(
    async (token: string, filter: DepartmentName | 'ALL') => {
      setLoadingPhotos(true);
      setPhotoError(null);
      try {
        const list = await fetchAdminPhotos(
          token,
          filter === 'ALL' ? undefined : filter,
        );
        setPhotos(list);
      } catch (err) {
        setPhotoError(
          err instanceof Error ? err.message : 'Failed to load admin photos.',
        );
      } finally {
        setLoadingPhotos(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!isOpen) return;
    setAuthError(null);

    if (!adminToken) {
      setCheckingStatus(true);
      fetchAdminStatus()
        .then((status) => {
          setNeedsSetup(Boolean(status.needsSetup));
        })
        .catch(() => {})
        .finally(() => setCheckingStatus(false));
    } else {
      loadAdminPhotos(adminToken, deptFilter);
    }
  }, [isOpen, adminToken, deptFilter, loadAdminPhotos]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (needsSetup) {
      if (password.length < 6) {
        setAuthError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setAuthError('Please enter the admin password.');
      return;
    }

    setAuthLoading(true);
    try {
      const token = needsSetup
        ? await setupAdminPassword(password)
        : await loginAdmin(password);
      setPassword('');
      setConfirmPassword('');
      setNeedsSetup(false);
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
    setConfirmDeleteId(null);
  };

  const handleDelete = async (imageId: string) => {
    if (!adminToken) return;
    setDeletingId(imageId);
    setPhotoError(null);
    try {
      await deleteAdminPhoto(adminToken, imageId);
      setPhotos((prev) => prev.filter((p) => p.imageId !== imageId));
      setConfirmDeleteId(null);
      onPhotosMutated();
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Failed to delete photo.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Photo Management"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                Admin Photo Management
              </h2>
              <p className="text-xs text-slate-500">
                Server-verified deletion across storage and records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {adminToken && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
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
                  <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                    <div className="text-xs leading-relaxed text-slate-600">
                      {needsSetup
                        ? 'No admin password is configured yet. Set a secure first-time admin password to protect photo deletions.'
                        : 'Enter the admin password to review and delete uploaded photos across departments.'}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-semibold text-slate-800"
                    >
                      {needsSetup ? 'Create Admin Password' : 'Admin Password'}
                    </label>
                    <input
                      id="admin-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={needsSetup ? 'Minimum 6 characters' : 'Enter admin password'}
                      className="mt-1.5 block h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                    />
                  </div>

                  {needsSetup && (
                    <div>
                      <label
                        htmlFor="admin-password-confirm"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Confirm Admin Password
                      </label>
                      <input
                        id="admin-password-confirm"
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="mt-1.5 block h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                      />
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
                    <span>{needsSetup ? 'Set Admin Password' : 'Unlock Admin Panel'}</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Department Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeptFilter('ALL')}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      deptFilter === 'ALL'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All Departments
                  </button>
                  {DEPARTMENTS.map((dept) => (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setDeptFilter(dept)}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        deptFilter === dept
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {dept}
                    </button>
                  ))}
                </div>

                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {photos.length} {photos.length === 1 ? 'record' : 'records'}
                </span>
              </div>

              {photoError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {photoError}
                </div>
              )}

              {loadingPhotos ? (
                <div className="flex items-center justify-center py-14">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                </div>
              ) : photos.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 py-14 text-center">
                  <ImageOff className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No uploaded photos match this filter.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200">
                  {photos.map((photo) => {
                    const isConfirming = confirmDeleteId === photo.imageId;
                    const isDeleting = deletingId === photo.imageId;

                    return (
                      <div
                        key={photo.imageId}
                        className="flex flex-col gap-4 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <img
                            src={photo.imageUrl}
                            alt={photo.imageName}
                            referrerPolicy="no-referrer"
                            className="h-16 w-20 shrink-0 rounded-xl border border-slate-200 bg-slate-100 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-display text-sm font-bold text-slate-900">
                              {photo.imageName}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-600">
                              {photo.department} · {photo.uploaderName}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400 tabular-nums">
                              {formatDisplayDate(photo.uploadDate)} · {photo.fileName}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleDelete(photo.imageId)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                <span>Confirm Delete</span>
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(photo.imageId)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
          )}
        </div>
      </div>
    </div>
  );
}
