import {DEPARTMENTS, type DepartmentName} from '../types/gallery';

const UPLOADER_NAME_KEY = 'college_gallery_uploader_name';
const UPLOADER_DEPT_KEY = 'college_gallery_uploader_department';

export interface StoredUploaderDetails {
  name: string;
  department: DepartmentName | '';
}

export function loadUploaderFromStorage(): StoredUploaderDetails {
  try {
    const name = localStorage.getItem(UPLOADER_NAME_KEY) || '';
    const dept = localStorage.getItem(UPLOADER_DEPT_KEY) || '';
    const validDept = (DEPARTMENTS as readonly string[]).includes(dept)
      ? (dept as DepartmentName)
      : '';
    return {name, department: validDept};
  } catch {
    return {name: '', department: ''};
  }
}

export function saveUploaderToStorage(name: string, department: DepartmentName): void {
  try {
    localStorage.setItem(UPLOADER_NAME_KEY, name.trim());
    localStorage.setItem(UPLOADER_DEPT_KEY, department);
  } catch {
    // Ignore storage quota errors
  }
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface ProcessedImageResult {
  previewUrl: string;
  base64Data: string;
  mimeType: string;
  sizeBytes: number;
}

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.8;
const MAX_COMPRESSED_BYTES = 900 * 1024;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

const SUPPORTED_SERVER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export async function processImageFile(file: File): Promise<ProcessedImageResult> {
  const looksLikeImageByExt = /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i.test(
    file.name || '',
  );
  if (!file.type.startsWith('image/') && !looksLikeImageByExt) {
    throw new Error('Please capture or choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Selected image is too large (over 25 MB). Please choose a smaller image.');
  }

  const dataUrl = await readFileAsDataUrl(file);

  try {
    const img = await loadImage(dataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Invalid image dimensions');
    }

    let targetW = width;
    let targetH = height;

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      if (width >= height) {
        targetW = MAX_DIMENSION;
        targetH = Math.round((height / width) * MAX_DIMENSION);
      } else {
        targetH = MAX_DIMENSION;
        targetW = Math.round((width / height) * MAX_DIMENSION);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let outputMime =
      file.type === 'image/png' && file.size < 300 * 1024
        ? 'image/png'
        : 'image/jpeg';

    let compressedDataUrl = canvas.toDataURL(
      outputMime,
      outputMime === 'image/jpeg' ? JPEG_QUALITY : undefined,
    );
    let base64Part = compressedDataUrl.split(',')[1] || '';
    let approxBytes = Math.ceil((base64Part.length * 3) / 4);

    if (approxBytes > MAX_COMPRESSED_BYTES) {
      outputMime = 'image/jpeg';
      for (const quality of [0.68, 0.56, 0.45]) {
        compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        base64Part = compressedDataUrl.split(',')[1] || '';
        approxBytes = Math.ceil((base64Part.length * 3) / 4);
        if (approxBytes <= MAX_COMPRESSED_BYTES) break;
      }
    }

    return {
      previewUrl: compressedDataUrl,
      base64Data: base64Part,
      mimeType: outputMime,
      sizeBytes: approxBytes,
    };
  } catch {
    const inferredMime = file.type.toLowerCase();
    if (!SUPPORTED_SERVER_MIMES.has(inferredMime)) {
      throw new Error(
        'This image format could not be processed in the browser. Please use JPG, PNG, or WebP.',
      );
    }
    if (file.size > 2.5 * 1024 * 1024) {
      throw new Error(
        'This image is too large to upload without resizing. Please use a JPG or PNG under 2.5 MB.',
      );
    }
    const base64Part = dataUrl.split(',')[1] || '';
    return {
      previewUrl: dataUrl,
      base64Data: base64Part,
      mimeType: inferredMime === 'image/jpg' ? 'image/jpeg' : inferredMime,
      sizeBytes: file.size,
    };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}
