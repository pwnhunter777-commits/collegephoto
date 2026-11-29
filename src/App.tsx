import {useCallback, useEffect, useState} from 'react';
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

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [selectedDepartment, setSelectedDepartment] =
    useState<DepartmentName | null>(null);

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

  const handleNavigateHome = () => {
    setCurrentPage('home');
    setSelectedDepartment(null);
    loadSummaries();
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenDepartmentGallery = (dept: DepartmentName) => {
    setSelectedDepartment(dept);
    setCurrentPage('gallery');
    loadDepartmentGallery(dept);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleStartUpload = () => {
    setCurrentPage('uploader');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleUploaderConfirm = (name: string, dept: DepartmentName) => {
    setUploaderName(name);
    setUploaderDepartment(dept);
    setCurrentPage('camera');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleUploadComplete = (dept: DepartmentName) => {
    loadSummaries();
    handleOpenDepartmentGallery(dept);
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
            onRetry={() => loadDepartmentGallery(selectedDepartment)}
            onBackHome={handleNavigateHome}
          />
        )}

        {currentPage === 'uploader' && (
          <UploaderDetailsPage
            initialName={uploaderName}
            initialDepartment={uploaderDepartment}
            onBack={handleNavigateHome}
            onConfirm={handleUploaderConfirm}
          />
        )}

        {currentPage === 'camera' && uploaderDepartment && (
          <CameraUploadPage
            uploaderName={uploaderName}
            department={uploaderDepartment}
            onBack={() => setCurrentPage('uploader')}
            onUploadComplete={handleUploadComplete}
            onReturnHome={handleNavigateHome}
          />
        )}
      </div>

      <footer className="border-t border-slate-200/80 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <span>College Photo Gallery · Department Archive</span>
          <div className="flex items-center gap-4">
            <span>BPT 1st–4th Year &amp; Staffs</span>
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              className="text-slate-500 underline-offset-4 hover:text-emerald-800 hover:underline"
            >
              Admin
            </button>
          </div>
        </div>
      </footer>

      <AdminModal
        isOpen={adminModalOpen}
        adminToken={adminToken}
        onTokenChange={setAdminToken}
        onClose={() => setAdminModalOpen(false)}
        onPhotosMutated={handleAdminMutated}
      />
    </div>
  );
}
