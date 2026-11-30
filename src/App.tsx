import {useCallback, useEffect, useRef, useState} from 'react';
import {AdminModal} from './components/AdminModal';
import {CameraUploadPage} from './components/CameraUploadPage';
import {DepartmentGalleryPage} from './components/DepartmentGalleryPage';
import {Header} from './components/Header';
import {HomePage} from './components/HomePage';
import {UploaderDetailsPage} from './components/UploaderDetailsPage';
import {
  fetchDepartmentPhotos,
  fetchDepartmentSummaries,
} from './services/galleryApi';
import {
  DEPARTMENTS,
  type AppPage,
  type DepartmentName,
  type DepartmentSummary,
  type PhotoRecord,
} from './types/gallery';

const EMPTY_SUMMARIES: DepartmentSummary[] = DEPARTMENTS.map((dept) => ({
  department: dept,
  count: 0,
  latestPhoto: null,
}));

interface AppHistoryState {
  __collegeGallery: true;
  depth: number;
  page: AppPage;
  department: DepartmentName | null;
  lightboxIndex: number | null;
  adminOpen?: boolean;
}

function readAppHistoryState(): AppHistoryState | null {
  try {
    const raw = window.history.state as Partial<AppHistoryState> | null;
    if (raw && raw.__collegeGallery) {
      return {
        __collegeGallery: true,
        depth: typeof raw.depth === 'number' ? raw.depth : 0,
        page: raw.page || 'home',
        department: raw.department ?? null,
        lightboxIndex: typeof raw.lightboxIndex === 'number' ? raw.lightboxIndex : null,
        adminOpen: Boolean(raw.adminOpen),
      };
    }
  } catch {
    // Ignore restricted history access
  }
  return null;
}

function pushAppHistory(
  next: Omit<AppHistoryState, '__collegeGallery' | 'depth'>,
): void {
  try {
    const currentDepth = readAppHistoryState()?.depth ?? 0;
    window.history.pushState(
      {
        __collegeGallery: true,
        depth: currentDepth + 1,
        ...next,
      } satisfies AppHistoryState,
      '',
    );
  } catch {
    // Ignore history API errors
  }
}

function replaceAppHistory(
  next: Omit<AppHistoryState, '__collegeGallery' | 'depth'>,
): void {
  try {
    const currentDepth = readAppHistoryState()?.depth ?? 0;
    window.history.replaceState(
      {
        __collegeGallery: true,
        depth: currentDepth,
        ...next,
      } satisfies AppHistoryState,
      '',
    );
  } catch {
    // Ignore history API errors
  }
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [selectedDepartment, setSelectedDepartment] =
    useState<DepartmentName | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [summaries, setSummaries] =
    useState<DepartmentSummary[]>(EMPTY_SUMMARIES);
  const [summariesLoading, setSummariesLoading] = useState(true);
  const [summariesError, setSummariesError] = useState<string | null>(null);

  const [galleryPhotos, setGalleryPhotos] = useState<PhotoRecord[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  const [uploaderName, setUploaderName] = useState('');
  const [uploaderDepartment, setUploaderDepartment] = useState<
    DepartmentName | ''
  >('');

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const loadedGalleryDeptRef = useRef<DepartmentName | null>(null);
  const currentPageRef = useRef<AppPage>(currentPage);
  const uploaderDepartmentRef = useRef<DepartmentName | ''>(uploaderDepartment);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  useEffect(() => {
    uploaderDepartmentRef.current = uploaderDepartment;
  }, [uploaderDepartment]);

  const loadSummaries = useCallback(async () => {
    setSummariesLoading(true);
    setSummariesError(null);
    try {
      const data = await fetchDepartmentSummaries();
      setSummaries(data);
    } catch (err) {
      setSummariesError(
        err instanceof Error
          ? err.message
          : 'Unable to load department photo summaries.',
      );
    } finally {
      setSummariesLoading(false);
    }
  }, []);

  const loadDepartmentGallery = useCallback(async (dept: DepartmentName) => {
    loadedGalleryDeptRef.current = dept;
    setGalleryLoading(true);
    setGalleryError(null);
    try {
      const photos = await fetchDepartmentPhotos(dept);
      setGalleryPhotos(photos);
    } catch (err) {
      setGalleryError(
        err instanceof Error
          ? err.message
          : `Unable to load photos for ${dept}.`,
      );
    } finally {
      setGalleryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  // Initialize history baseline and handle phone/browser Back & Forward buttons
  useEffect(() => {
    const existing = readAppHistoryState();
    if (!existing) {
      replaceAppHistory({page: 'home', department: null, lightboxIndex: null});
    } else {
      setAdminModalOpen(Boolean(existing.adminOpen));
      if (existing.page === 'gallery' && existing.department) {
        setSelectedDepartment(existing.department);
        setCurrentPage('gallery');
        setLightboxIndex(existing.lightboxIndex);
        loadDepartmentGallery(existing.department);
      } else if (existing.page === 'uploader') {
        setCurrentPage('uploader');
      } else if (existing.page === 'camera' && uploaderDepartmentRef.current) {
        setCurrentPage('camera');
      } else {
        replaceAppHistory({
          page: 'home',
          department: null,
          lightboxIndex: null,
          adminOpen: Boolean(existing.adminOpen),
        });
      }
    }

    const handlePopState = (event: PopStateEvent) => {
      const raw = event.state as Partial<AppHistoryState> | null;
      const prevPage = currentPageRef.current;

      setAdminModalOpen(Boolean(raw?.adminOpen));

      if (!raw || !raw.__collegeGallery || raw.page === 'home') {
        setCurrentPage('home');
        setSelectedDepartment(null);
        setLightboxIndex(null);
        loadSummaries();
        if (!raw?.adminOpen && prevPage !== 'home') {
          window.scrollTo({top: 0, behavior: 'smooth'});
        }
        return;
      }

      if (raw.page === 'gallery' && raw.department) {
        const nextDept = raw.department;
        setSelectedDepartment(nextDept);
        setCurrentPage('gallery');
        setLightboxIndex(
          typeof raw.lightboxIndex === 'number' ? raw.lightboxIndex : null,
        );
        if (loadedGalleryDeptRef.current !== nextDept) {
          loadDepartmentGallery(nextDept);
        }
        if (prevPage !== 'gallery') {
          window.scrollTo({top: 0, behavior: 'smooth'});
        }
        return;
      }

      if (raw.page === 'uploader') {
        setCurrentPage('uploader');
        setLightboxIndex(null);
        window.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }

      if (raw.page === 'camera') {
        if (uploaderDepartmentRef.current) {
          setCurrentPage('camera');
          setLightboxIndex(null);
          window.scrollTo({top: 0, behavior: 'smooth'});
        } else {
          setCurrentPage('uploader');
          setLightboxIndex(null);
          replaceAppHistory({page: 'uploader', department: null, lightboxIndex: null});
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [loadDepartmentGallery, loadSummaries]);

  const handleNavigateHome = () => {
    const state = readAppHistoryState();
    if (state && state.depth > 0) {
      window.history.go(-state.depth);
      return;
    }
    setCurrentPage('home');
    setSelectedDepartment(null);
    setLightboxIndex(null);
    replaceAppHistory({page: 'home', department: null, lightboxIndex: null});
    loadSummaries();
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenDepartmentGallery = (dept: DepartmentName) => {
    setSelectedDepartment(dept);
    setCurrentPage('gallery');
    setLightboxIndex(null);
    pushAppHistory({page: 'gallery', department: dept, lightboxIndex: null});
    loadDepartmentGallery(dept);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenLightbox = (index: number) => {
    if (!selectedDepartment) return;
    setLightboxIndex(index);
    pushAppHistory({
      page: 'gallery',
      department: selectedDepartment,
      lightboxIndex: index,
    });
  };

  const handleUpdateLightboxIndex = (index: number) => {
    if (!selectedDepartment) return;
    setLightboxIndex(index);
    replaceAppHistory({
      page: 'gallery',
      department: selectedDepartment,
      lightboxIndex: index,
    });
  };

  const handleCloseLightbox = () => {
    const state = readAppHistoryState();
    if (state && state.lightboxIndex !== null && state.depth > 0) {
      window.history.back();
      return;
    }
    setLightboxIndex(null);
  };

  const handleStartUpload = () => {
    setCurrentPage('uploader');
    setLightboxIndex(null);
    pushAppHistory({page: 'uploader', department: null, lightboxIndex: null});
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleUploaderBack = () => {
    const state = readAppHistoryState();
    if (state && state.depth > 0) {
      window.history.back();
      return;
    }
    handleNavigateHome();
  };

  const handleUploaderConfirm = (name: string, dept: DepartmentName) => {
    setUploaderName(name);
    setUploaderDepartment(dept);
    setCurrentPage('camera');
    pushAppHistory({page: 'camera', department: dept, lightboxIndex: null});
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleCameraBack = () => {
    const state = readAppHistoryState();
    if (state && state.depth > 0) {
      window.history.back();
      return;
    }
    setCurrentPage('uploader');
    replaceAppHistory({page: 'uploader', department: null, lightboxIndex: null});
  };

  const handleUploadComplete = (dept: DepartmentName) => {
    loadSummaries();
    setSelectedDepartment(dept);
    setCurrentPage('gallery');
    setLightboxIndex(null);
    replaceAppHistory({page: 'gallery', department: dept, lightboxIndex: null});
    loadDepartmentGallery(dept);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenAdmin = () => {
    setAdminModalOpen(true);
    pushAppHistory({
      page: currentPage,
      department: selectedDepartment,
      lightboxIndex,
      adminOpen: true,
    });
  };

  const handleCloseAdmin = () => {
    const state = readAppHistoryState();
    if (state?.adminOpen && state.depth > 0) {
      window.history.back();
      return;
    }
    setAdminModalOpen(false);
  };

  const handleAdminMutated = () => {
    loadSummaries();
    if (currentPage === 'gallery' && selectedDepartment) {
      loadDepartmentGallery(selectedDepartment);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F8] text-slate-900">
      <Header
        currentPage={currentPage}
        selectedDepartment={selectedDepartment}
        onNavigateHome={handleNavigateHome}
        onOpenAdmin={handleOpenAdmin}
      />

      <div className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            summaries={summaries}
            loading={summariesLoading}
            error={summariesError}
            onRetry={loadSummaries}
            onSelectDepartment={handleOpenDepartmentGallery}
            onStartUpload={handleStartUpload}
          />
        )}

        {currentPage === 'gallery' && selectedDepartment && (
          <DepartmentGalleryPage
            department={selectedDepartment}
            photos={galleryPhotos}
            loading={galleryLoading}
            error={galleryError}
            lightboxIndex={lightboxIndex}
            onOpenLightbox={handleOpenLightbox}
            onUpdateLightboxIndex={handleUpdateLightboxIndex}
            onCloseLightbox={handleCloseLightbox}
            onRetry={() => loadDepartmentGallery(selectedDepartment)}
            onBackHome={handleNavigateHome}
          />
        )}

        {currentPage === 'uploader' && (
          <UploaderDetailsPage
            initialName={uploaderName}
            initialDepartment={uploaderDepartment}
            onBack={handleUploaderBack}
            onConfirm={handleUploaderConfirm}
          />
        )}

        {currentPage === 'camera' && uploaderDepartment && (
          <CameraUploadPage
            uploaderName={uploaderName}
            department={uploaderDepartment}
            onBack={handleCameraBack}
            onUploadComplete={handleUploadComplete}
            onReturnHome={handleNavigateHome}
          />
        )}
      </div>

      <AdminModal
        isOpen={adminModalOpen}
        adminToken={adminToken}
        onTokenChange={setAdminToken}
        onClose={handleCloseAdmin}
        onPhotosMutated={handleAdminMutated}
      />
    </div>
  );
}
