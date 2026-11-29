import {useEffect, useState} from 'react';
import {Camera, ChevronRight, FolderOpen, RefreshCw} from 'lucide-react';
import {
  DEPARTMENTS,
  type DepartmentName,
  type DepartmentSummary,
} from '../types/gallery';
import {formatDisplayDate} from '../utils/imageUtils';

interface HomePageProps {
  summaries: DepartmentSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectDepartment: (department: DepartmentName) => void;
  onStartUpload: () => void;
}

export function HomePage({
  summaries,
  loading,
  error,
  onRetry,
  onSelectDepartment,
  onStartUpload,
}: HomePageProps) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Hero section with Title and prominent ADD IMAGE CTA above department cards */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-emerald-800">
                Department Archive · Campus Moments
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                College Photo Gallery
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch sm:items-start lg:items-end">
            <button
              type="button"
              onClick={onStartUpload}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-700 px-7 py-3.5 text-sm font-bold tracking-wide text-white shadow-md shadow-emerald-900/15 transition-all hover:bg-emerald-800 active:scale-[0.98] sm:w-auto whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Camera className="h-5 w-5" />
              <span>ADD IMAGE</span>
            </button>
            <span className="mt-2 text-center text-xs text-slate-500 sm:text-left lg:text-right">
              No sign-in required · Up to 4 photos per upload
            </span>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900 sm:flex-row sm:items-center"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Department Cards */}
      <section className="mt-8 sm:mt-10" aria-labelledby="departments-heading">
        <div className="mb-4 flex items-baseline justify-between">
          <h2
            id="departments-heading"
            className="font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
          >
            Select a Department
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {DEPARTMENTS.map((dept) => {
            const summary = summaries.find((s) => s.department === dept);
            return (
              <DepartmentCard
                key={dept}
                department={dept}
                summary={summary}
                loading={loading}
                onSelect={() => onSelectDepartment(dept)}
              />
            );
          })}
        </div>
      </section>
    </main>
  );
}

interface DepartmentCardProps {
  department: DepartmentName;
  summary?: DepartmentSummary;
  loading: boolean;
  onSelect: () => void;
}

function DepartmentCard({
  department,
  summary,
  loading,
  onSelect,
}: DepartmentCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const count = summary?.count ?? 0;
  const latest = summary?.latestPhoto ?? null;
  const showPreview = Boolean(latest?.imageUrl) && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [latest?.imageUrl]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-700/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      {/* Compact Preview Frame */}
      <div className="relative h-24 w-full shrink-0 overflow-hidden bg-slate-100 sm:h-28">
        {loading ? (
          <div className="h-full w-full animate-pulse bg-slate-200/70" />
        ) : showPreview && latest ? (
          <>
            <img
              src={latest.imageUrl}
              alt={`${department} latest photo: ${latest.imageName}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-1.5 pt-5">
              <p className="truncate text-[11px] font-medium text-white/95">
                {latest.imageName}
              </p>
            </div>
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50/90 via-white to-slate-50">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200/80 bg-white text-emerald-700 shadow-2xs transition-transform duration-200 group-hover:scale-105">
              <FolderOpen className="h-5 w-5" />
            </div>
          </div>
        )}
      </div>

      {/* Compact Card Body */}
      <div className="flex min-h-[72px] flex-1 items-center justify-between gap-2.5 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-sm font-bold leading-5 text-slate-900 group-hover:text-emerald-800">
            {department}
          </h3>
          <div className="mt-1 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11px] leading-4 text-slate-500 tabular-nums">
            <span className="shrink-0 font-medium text-slate-700">
              {loading ? '—' : `${count} ${count === 1 ? 'Photo' : 'Photos'}`}
            </span>
            {latest && (
              <>
                <span aria-hidden="true" className="shrink-0">
                  ·
                </span>
                <span className="min-w-0 truncate">
                  {formatDisplayDate(latest.uploadDate)}
                </span>
              </>
            )}
          </div>
        </div>

        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors group-hover:border-emerald-700 group-hover:bg-emerald-700 group-hover:text-white">
          <ChevronRight className="h-4 w-4" />
        </span>
      </div>
    </button>
  );
}
