import type {
  DepartmentName,
  DepartmentSummary,
  PhotoRecord,
} from '../types/gallery';

export interface UploadPhotoPayloadItem {
  imageName: string;
  estimatedPrice?: string;
  mimeType: string;
  base64Data: string;
}

export interface AdminStatusResponse {
  ok: boolean;
  configured: boolean;
  needsSetup: boolean;
}

interface ApiErrorShape {
  ok?: boolean;
  error?: string;
}

export class ApiHttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
  }
}

async function parseApiResponse<T extends ApiErrorShape>(
  res: Response,
  fallbackError: string,
): Promise<T> {
  const rawText = await res.text();
  let parsed: T | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok || !parsed || parsed.ok === false) {
    if (parsed?.error) {
      throw new ApiHttpError(parsed.error, res.status);
    }
    if (res.status === 413) {
      throw new ApiHttpError(
        'Photo payload is too large for the server limit. Please retake or pick a smaller image.',
        res.status,
      );
    }
    if (res.status === 504) {
      throw new ApiHttpError('Upload timed out on the server. Please try again.', res.status);
    }
    const trimmed = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    throw new ApiHttpError(
      trimmed && trimmed.length < 180
        ? trimmed
        : `${fallbackError} (HTTP ${res.status})`,
      res.status,
    );
  }

  return parsed;
}

export async function fetchDepartmentSummaries(): Promise<DepartmentSummary[]> {
  const res = await fetch('/api/departments/summary');
  const data = await parseApiResponse<{
    ok: boolean;
    departments?: DepartmentSummary[];
    error?: string;
  }>(res, 'Failed to load departments.');
  return data.departments || [];
}

export async function fetchDepartmentPhotos(
  department?: DepartmentName,
): Promise<PhotoRecord[]> {
  const query = department
    ? `/api/photos?department=${encodeURIComponent(department)}`
    : '/api/photos';
  const res = await fetch(query);
  const data = await parseApiResponse<{
    ok: boolean;
    photos?: PhotoRecord[];
    error?: string;
  }>(res, 'Failed to load photos.');
  return data.photos || [];
}

export async function uploadBatchPhotos(params: {
  uploaderName: string;
  department: DepartmentName;
  submissionId: string;
  photos: UploadPhotoPayloadItem[];
}): Promise<PhotoRecord[]> {
  const res = await fetch('/api/photos/upload', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(params),
  });
  const data = await parseApiResponse<{
    ok: boolean;
    uploaded?: PhotoRecord[];
    error?: string;
  }>(res, 'Photo upload failed.');
  return data.uploaded || [];
}

export async function downloadPhotoFile(photo: PhotoRecord): Promise<void> {
  const res = await fetch(`/api/photos/${encodeURIComponent(photo.imageId)}/download`);
  if (!res.ok) {
    throw new Error('Could not download this photo.');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = photo.fileName || `${photo.imageName}.jpg`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

// Admin API helpers (session token kept strictly in JS memory, never localStorage)
export async function fetchAdminStatus(): Promise<AdminStatusResponse> {
  const res = await fetch('/api/admin/status');
  return parseApiResponse<AdminStatusResponse & ApiErrorShape>(
    res,
    'Failed to check admin status.',
  );
}

export async function setupAdminPassword(password: string): Promise<string> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({password}),
  });
  const data = await parseApiResponse<{
    ok: boolean;
    token?: string;
    error?: string;
  }>(res, 'Failed to set up admin PIN.');
  if (!data.token) {
    throw new Error('Failed to set up admin PIN.');
  }
  return data.token;
}

export async function loginAdmin(password: string): Promise<string> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({password}),
  });
  const data = await parseApiResponse<{
    ok: boolean;
    token?: string;
    error?: string;
  }>(res, 'Incorrect admin PIN.');
  if (!data.token) {
    throw new Error('Incorrect admin PIN.');
  }
  return data.token;
}

export async function logoutAdmin(token: string): Promise<void> {
  if (!token) return;
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: {Authorization: `Bearer ${token}`},
  }).catch(() => {});
}

export async function fetchAdminPhotos(
  token: string,
  department?: DepartmentName,
): Promise<PhotoRecord[]> {
  const query = department
    ? `/api/admin/photos?department=${encodeURIComponent(department)}`
    : '/api/admin/photos';
  const res = await fetch(query, {
    headers: {Authorization: `Bearer ${token}`},
  });
  const data = await parseApiResponse<{
    ok: boolean;
    photos?: PhotoRecord[];
    error?: string;
  }>(res, 'Failed to load admin photos.');
  return data.photos || [];
}

export async function deleteAdminPhoto(
  token: string,
  imageId: string,
): Promise<void> {
  const res = await fetch(`/api/admin/photos/${encodeURIComponent(imageId)}`, {
    method: 'DELETE',
    headers: {Authorization: `Bearer ${token}`},
  });
  await parseApiResponse<{ok: boolean; error?: string}>(
    res,
    'Failed to delete photo.',
  );
}
