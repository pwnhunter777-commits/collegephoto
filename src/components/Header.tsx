import {ArrowLeft, ShieldCheck} from 'lucide-react';
import type {AppPage, DepartmentName} from '../types/gallery';

interface HeaderProps {
  currentPage: AppPage;
  selectedDepartment: DepartmentName | null;
  onNavigateHome: () => void;
  onOpenAdmin: () => void;
}

export function Header({
  currentPage,
  selectedDepartment,
  onNavigateHome,
  onOpenAdmin,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex min-h-[44px] items-center text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 rounded-lg"
        >
          <span className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            College Photo Gallery
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-emerald-800 ${
              currentPage === 'home'
                ? 'text-emerald-800 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : ''
            }`}
          >
            Departments
          </button>
          {currentPage === 'gallery' && selectedDepartment && (
            <span className="whitespace-nowrap shrink-0 text-slate-400">
              / <span className="ml-1 text-slate-900">{selectedDepartment}</span>
            </span>
          )}
          {(currentPage === 'uploader' || currentPage === 'camera') && (
            <span className="whitespace-nowrap shrink-0 text-slate-400">
              /{' '}
              <span className="ml-1 text-slate-900">
                {currentPage === 'uploader' ? 'Uploader Details' : 'Camera Upload'}
              </span>
            </span>
          )}
        </nav>

        {/* Zone 3: Mobile Home link + Admin Button */}
        <div className="flex items-center gap-2 shrink-0">
          {currentPage !== 'home' && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex md:hidden min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-700/40 hover:bg-emerald-50 hover:text-emerald-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            <span>Admin</span>
          </button>
        </div>
      </div>
    </header>
  );
}
