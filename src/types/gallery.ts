export const DEPARTMENTS = [
  'BPT 1st Year',
  'BPT 2nd Year',
  'BPT 3rd Year',
  'BPT 4th Year',
  'Staffs',
] as const;

export type DepartmentName = (typeof DEPARTMENTS)[number];

export interface PhotoRecord {
  imageId: string;
  imageName: string;
  uploaderName: string;
  department: DepartmentName;
  imageUrl: string;
  uploadDate: string;
  uploadTime: string;
  fileName: string;
  estimatedPrice?: string;
  createdAtIso?: string;
}

export interface DepartmentSummary {
  department: DepartmentName;
  count: number;
  latestPhoto: PhotoRecord | null;
}

export interface PendingPhotoSlot {
  slotIndex: number;
  previewUrl: string;
  base64Data: string;
  mimeType: string;
  title: string;
  estimatedPrice: string;
  originalFileName: string;
  sizeBytes: number;
}

export type AppPage = 'home' | 'gallery' | 'uploader' | 'camera';
