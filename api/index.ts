import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type {Express, NextFunction, Request, Response} from 'express';

dotenv.config();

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
  createdAtIso: string;
}

interface AdminAuthRow {
  salt: string;
  hash: string;
}

const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME,
);

let activeStorageDir = IS_SERVERLESS
  ? path.resolve('/tmp', 'college-gallery-storage')
  : path.resolve(process.cwd(), 'storage');

function getUploadsDir(): string {
  return path.resolve(activeStorageDir, 'uploads');
}
function getDbPath(): string {
  return path.resolve(activeStorageDir, 'gallery.db');
}
function getJsonRecordsPath(): string {
  return path.resolve(activeStorageDir, 'image-records.json');
}
function getJsonSubmissionsPath(): string {
  return path.resolve(activeStorageDir, 'submissions.json');
}
function getJsonAdminPath(): string {
  return path.resolve(activeStorageDir, 'admin-auth.json');
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_PHOTOS_PER_SUBMISSION = 4;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

const activeAdminTokens = new Map<string, number>();

interface StorageBackend {
  mode: string;
  getDepartmentSummaries: () => Promise<
    Array<{department: DepartmentName; count: number; latestPhoto: PhotoRecord | null}>
  >;
  getPhotos: (department?: DepartmentName) => Promise<PhotoRecord[]>;
  hasSubmission: (submissionId: string) => Promise<boolean>;
  insertBatch: (records: PhotoRecord[], submissionId: string) => Promise<void>;
  getPhotoById: (imageId: string) => Promise<PhotoRecord | null>;
  deletePhoto: (imageId: string) => Promise<PhotoRecord | null>;
  getAdminAuth: () => Promise<AdminAuthRow | null>;
  saveAdminAuth: (salt: string, hash: string) => Promise<void>;
}

function deptSlug(dept: string): string {
  return dept.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeFileSegment(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 40) || 'Photo';
}

function extensionFromMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'jpg';
}

function isDepartment(value: unknown): value is DepartmentName {
  return typeof value === 'string' && (DEPARTMENTS as readonly string[]).includes(value);
}

function timingSafeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyScryptPassword(password: string, auth: AdminAuthRow): boolean {
  const derived = crypto.scryptSync(password, auth.salt, 64);
  const stored = Buffer.from(auth.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeAdminTokens.set(token, Date.now() + ADMIN_TOKEN_TTL_MS);
  return token;
}

function validateAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const expiresAt = activeAdminTokens.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    activeAdminTokens.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!validateAdminToken(token)) {
    res.status(401).json({ok: false, error: 'Admin authentication required.'});
    return;
  }
  next();
}

function mapRowToPhotoRecord(row: Record<string, unknown>): PhotoRecord {
  return {
    imageId: String(row.image_id),
    imageName: String(row.image_name),
    uploaderName: String(row.uploader_name),
    department: String(row.department) as DepartmentName,
    imageUrl: String(row.image_url),
    uploadDate: String(row.upload_date),
    uploadTime: String(row.upload_time),
    fileName: String(row.file_name),
    estimatedPrice: row.estimated_price ? String(row.estimated_price) : '',
    createdAtIso: String(row.created_at_iso),
  };
}

async function ensureDirectories(): Promise<void> {
  try {
    await fs.mkdir(getUploadsDir(), {recursive: true});
  } catch {
    activeStorageDir = path.resolve('/tmp', 'college-gallery-storage');
    await fs.mkdir(getUploadsDir(), {recursive: true});
  }
  for (const dept of DEPARTMENTS) {
    await fs.mkdir(path.resolve(getUploadsDir(), deptSlug(dept)), {recursive: true});
  }
}

async function createStorageBackend(): Promise<StorageBackend> {
  await ensureDirectories();

  try {
    const sqliteSpecifier = `node:${'sqlite'}`;
    const sqliteMod = (await import(sqliteSpecifier)) as typeof import('node:sqlite');
    const db = new sqliteMod.DatabaseSync(getDbPath());
    db.exec(`
      ${IS_SERVERLESS ? '' : 'PRAGMA journal_mode = WAL;'}
      CREATE TABLE IF NOT EXISTS photos (
        image_id TEXT PRIMARY KEY,
        image_name TEXT NOT NULL,
        uploader_name TEXT NOT NULL,
        department TEXT NOT NULL,
        image_url TEXT NOT NULL,
        upload_date TEXT NOT NULL,
        upload_time TEXT NOT NULL,
        file_name TEXT NOT NULL,
        estimated_price TEXT NOT NULL DEFAULT '',
        created_at_iso TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_photos_department_created
        ON photos (department, created_at_iso DESC);
      CREATE TABLE IF NOT EXISTS submissions (
        submission_id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS admin_auth (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        salt TEXT NOT NULL,
        hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    // Ensure estimated_price column exists on pre-existing SQLite databases
    try {
      const cols = db.prepare('PRAGMA table_info(photos)').all() as Array<{name: string}>;
      if (!cols.some((c) => c.name === 'estimated_price')) {
        db.exec("ALTER TABLE photos ADD COLUMN estimated_price TEXT NOT NULL DEFAULT ''");
      }
    } catch {
      // Ignore column check errors
    }

    // One-time migration of legacy JSON records into SQLite
    try {
      const existingCount = (
        db.prepare('SELECT COUNT(*) as c FROM photos').get() as {c: number}
      ).c;
      if (existingCount === 0) {
        const raw = await fs.readFile(getJsonRecordsPath(), 'utf8').catch(() => '');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const insertLegacy = db.prepare(`
              INSERT OR IGNORE INTO photos (
                image_id, image_name, uploader_name, department,
                image_url, upload_date, upload_time, file_name, estimated_price, created_at_iso
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            for (const rec of parsed) {
              if (rec && isDepartment(rec.department) && rec.imageId) {
                insertLegacy.run(
                  String(rec.imageId),
                  String(rec.imageName || 'Photo'),
                  String(rec.uploaderName || 'Unknown'),
                  rec.department,
                  String(rec.imageUrl || ''),
                  String(rec.uploadDate || ''),
                  String(rec.uploadTime || ''),
                  String(rec.fileName || ''),
                  String(rec.estimatedPrice || ''),
                  String(rec.createdAtIso || `${rec.uploadDate}T${rec.uploadTime}`),
                );
              }
            }
          }
        }
        const rawSubs = await fs
          .readFile(getJsonSubmissionsPath(), 'utf8')
          .catch(() => '');
        if (rawSubs) {
          const parsedSubs = JSON.parse(rawSubs);
          if (Array.isArray(parsedSubs)) {
            const insertSub = db.prepare(
              'INSERT OR IGNORE INTO submissions (submission_id, created_at) VALUES (?, ?)',
            );
            for (const subId of parsedSubs) {
              if (typeof subId === 'string' && subId) {
                insertSub.run(subId, new Date().toISOString());
              }
            }
          }
        }
      }
    } catch {
      // Ignore legacy migration errors
    }

    return {
      mode: 'sqlite-database',
      async getDepartmentSummaries() {
        const countRows = db
          .prepare('SELECT department, COUNT(*) as cnt FROM photos GROUP BY department')
          .all() as Array<{department: string; cnt: number}>;
        const countMap = new Map<string, number>();
        for (const row of countRows) {
          countMap.set(row.department, Number(row.cnt));
        }

        const latestStmt = db.prepare(
          'SELECT * FROM photos WHERE department = ? ORDER BY created_at_iso DESC, rowid DESC LIMIT 1',
        );

        return DEPARTMENTS.map((dept) => {
          const latestRow = latestStmt.get(dept) as Record<string, unknown> | undefined;
          return {
            department: dept,
            count: countMap.get(dept) ?? 0,
            latestPhoto: latestRow ? mapRowToPhotoRecord(latestRow) : null,
          };
        });
      },
      async getPhotos(department) {
        const rows = department
          ? (db
              .prepare(
                'SELECT * FROM photos WHERE department = ? ORDER BY created_at_iso DESC, rowid DESC',
              )
              .all(department) as Array<Record<string, unknown>>)
          : (db
              .prepare('SELECT * FROM photos ORDER BY created_at_iso DESC, rowid DESC')
              .all() as Array<Record<string, unknown>>);
        return rows.map(mapRowToPhotoRecord);
      },
      async hasSubmission(submissionId) {
        return Boolean(
          db
            .prepare('SELECT submission_id FROM submissions WHERE submission_id = ?')
            .get(submissionId),
        );
      },
      async insertBatch(records, submissionId) {
        const insertPhoto = db.prepare(`
          INSERT INTO photos (
            image_id, image_name, uploader_name, department,
            image_url, upload_date, upload_time, file_name, estimated_price, created_at_iso
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertSub = db.prepare(
          'INSERT INTO submissions (submission_id, created_at) VALUES (?, ?)',
        );
        db.exec('BEGIN');
        try {
          for (const rec of records) {
            insertPhoto.run(
              rec.imageId,
              rec.imageName,
              rec.uploaderName,
              rec.department,
              rec.imageUrl,
              rec.uploadDate,
              rec.uploadTime,
              rec.fileName,
              rec.estimatedPrice || '',
              rec.createdAtIso,
            );
          }
          insertSub.run(submissionId, new Date().toISOString());
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      },
      async getPhotoById(imageId) {
        const row = db
          .prepare('SELECT * FROM photos WHERE image_id = ?')
          .get(imageId) as Record<string, unknown> | undefined;
        return row ? mapRowToPhotoRecord(row) : null;
      },
      async deletePhoto(imageId) {
        const row = db
          .prepare('SELECT * FROM photos WHERE image_id = ?')
          .get(imageId) as Record<string, unknown> | undefined;
        if (!row) return null;
        db.prepare('DELETE FROM photos WHERE image_id = ?').run(imageId);
        return mapRowToPhotoRecord(row);
      },
      async getAdminAuth() {
        const row = db
          .prepare('SELECT salt, hash FROM admin_auth WHERE id = 1')
          .get() as AdminAuthRow | undefined;
        return row || null;
      },
      async saveAdminAuth(salt, hash) {
        db.prepare(
          'INSERT INTO admin_auth (id, salt, hash, created_at) VALUES (1, ?, ?, ?)',
        ).run(salt, hash, new Date().toISOString());
      },
    };
  } catch {
    // Fallback persistent JSON database if runtime lacks node:sqlite
    const readJson = async <T>(filePath: string, fallback: T): Promise<T> => {
      try {
        const raw = await fs.readFile(filePath, 'utf8');
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    };
    const writeJson = async (filePath: string, data: unknown): Promise<void> => {
      const tmp = `${filePath}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
      await fs.rename(tmp, filePath);
    };
    const sortNewest = (list: PhotoRecord[]): PhotoRecord[] =>
      [...list].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

    return {
      mode: 'json-database',
      async getDepartmentSummaries() {
        const all = sortNewest(await readJson<PhotoRecord[]>(getJsonRecordsPath(), []));
        return DEPARTMENTS.map((dept) => {
          const filtered = all.filter((p) => p.department === dept);
          return {
            department: dept,
            count: filtered.length,
            latestPhoto: filtered[0] || null,
          };
        });
      },
      async getPhotos(department) {
        const all = sortNewest(await readJson<PhotoRecord[]>(getJsonRecordsPath(), []));
        return department ? all.filter((p) => p.department === department) : all;
      },
      async hasSubmission(submissionId) {
        const subs = await readJson<string[]>(getJsonSubmissionsPath(), []);
        return subs.includes(submissionId);
      },
      async insertBatch(records, submissionId) {
        const existing = await readJson<PhotoRecord[]>(getJsonRecordsPath(), []);
        await writeJson(getJsonRecordsPath(), [...existing, ...records]);
        const subs = await readJson<string[]>(getJsonSubmissionsPath(), []);
        await writeJson(getJsonSubmissionsPath(), [...subs.slice(-500), submissionId]);
      },
      async getPhotoById(imageId) {
        const all = await readJson<PhotoRecord[]>(getJsonRecordsPath(), []);
        return all.find((p) => p.imageId === imageId) || null;
      },
      async deletePhoto(imageId) {
        const all = await readJson<PhotoRecord[]>(getJsonRecordsPath(), []);
        const found = all.find((p) => p.imageId === imageId) || null;
        if (!found) return null;
        await writeJson(
          getJsonRecordsPath(),
          all.filter((p) => p.imageId !== imageId),
        );
        return found;
      },
      async getAdminAuth() {
        return readJson<AdminAuthRow | null>(getJsonAdminPath(), null);
      },
      async saveAdminAuth(salt, hash) {
        await fs.writeFile(
          getJsonAdminPath(),
          JSON.stringify({salt, hash, createdAt: new Date().toISOString()}, null, 2),
          {encoding: 'utf8', flag: 'wx'},
        );
      },
    };
  }
}

let cachedAppPromise: Promise<Express> | null = null;

export function getApiApp(): Promise<Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = buildApiApp().catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

async function buildApiApp(): Promise<Express> {
  const storage = await createStorageBackend();

  const app = express();
  app.set('trust proxy', 1);
  const jsonParser = express.json({limit: '25mb'});
  app.use((req, res, next) => {
    if (typeof req.body === 'string') {
      try {
        req.body = req.body.trim() ? JSON.parse(req.body) : {};
      } catch {
        res.status(400).json({ok: false, error: 'Invalid JSON request body.'});
        return;
      }
      next();
      return;
    }
    if (req.body !== undefined && typeof req.body === 'object' && req.body !== null) {
      next();
      return;
    }
    if (req.readableEnded) {
      req.body = {};
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ok: true, backendMode: storage.mode});
  });

  app.get('/api/departments/summary', async (_req, res) => {
    try {
      const departments = await storage.getDepartmentSummaries();
      res.json({ok: true, departments});
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load department summaries.',
      });
    }
  });

  app.get('/api/photos', async (req, res) => {
    try {
      const deptParam =
        typeof req.query.department === 'string' ? req.query.department.trim() : '';
      let deptFilter: DepartmentName | undefined;
      if (deptParam) {
        if (!isDepartment(deptParam)) {
          res.status(400).json({ok: false, error: 'Invalid department.'});
          return;
        }
        deptFilter = deptParam;
      }
      const photos = await storage.getPhotos(deptFilter);
      res.json({ok: true, photos});
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to fetch photos.',
      });
    }
  });

  app.post('/api/photos/upload', async (req, res) => {
    try {
      const body = req.body || {};
      const uploaderName = sanitizeText(body.uploaderName, 80);
      const department = typeof body.department === 'string' ? body.department.trim() : '';
      const submissionId = sanitizeText(body.submissionId, 100);
      const photos = Array.isArray(body.photos) ? body.photos : [];

      if (!uploaderName) {
        res.status(400).json({ok: false, error: 'Student / Staff Name is required.'});
        return;
      }
      if (!isDepartment(department)) {
        res.status(400).json({ok: false, error: 'Please select a valid department.'});
        return;
      }
      if (!submissionId) {
        res.status(400).json({ok: false, error: 'Missing submission identifier.'});
        return;
      }
      if (photos.length === 0) {
        res.status(400).json({ok: false, error: 'At least one photo must be captured.'});
        return;
      }
      if (photos.length > MAX_PHOTOS_PER_SUBMISSION) {
        res.status(400).json({ok: false, error: 'Maximum 4 photos allowed per submission.'});
        return;
      }

      if (await storage.hasSubmission(submissionId)) {
        res.status(409).json({
          ok: false,
          error: 'Duplicate submission blocked. These photos have already been uploaded.',
        });
        return;
      }

      const prepared: Array<{
        imageName: string;
        estimatedPrice: string;
        mimeType: string;
        buffer: Buffer;
      }> = [];

      for (let i = 0; i < photos.length; i++) {
        const item = photos[i] || {};
        const imageName = sanitizeText(item.imageName, 100);
        const estimatedPrice = sanitizeText(item.estimatedPrice, 30);
        const mimeType = String(item.mimeType || 'image/jpeg').toLowerCase().trim();
        let base64Data = String(item.base64Data || '').trim();

        if (!imageName) {
          res.status(400).json({ok: false, error: `Photo ${i + 1} requires a title.`});
          return;
        }
        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            ok: false,
            error: `Unsupported image format for "${imageName}".`,
          });
          return;
        }
        const commaIdx = base64Data.indexOf(',');
        if (commaIdx !== -1) {
          base64Data = base64Data.slice(commaIdx + 1);
        }
        const buffer = Buffer.from(base64Data, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_FILE_SIZE_BYTES) {
          res.status(400).json({
            ok: false,
            error: `Photo "${imageName}" must be non-empty and under 10 MB.`,
          });
          return;
        }
        prepared.push({
          imageName,
          estimatedPrice,
          mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
          buffer,
        });
      }

      const created: PhotoRecord[] = [];
      const writtenFiles: string[] = [];
      const slug = deptSlug(department);
      const deptDir = path.resolve(getUploadsDir(), slug);
      await fs.mkdir(deptDir, {recursive: true});

      try {
        for (let j = 0; j < prepared.length; j++) {
          const item = prepared[j];
          const now = new Date();
          const yyyy = now.getFullYear();
          const mm = String(now.getMonth() + 1).padStart(2, '0');
          const dd = String(now.getDate()).padStart(2, '0');
          const hh = String(now.getHours()).padStart(2, '0');
          const min = String(now.getMinutes()).padStart(2, '0');
          const ss = String(now.getSeconds()).padStart(2, '0');

          const datePart = `${yyyy}${mm}${dd}`;
          const timePart = `${hh}${min}${ss}`;
          const uploadDate = `${yyyy}-${mm}-${dd}`;
          const uploadTime = `${hh}:${min}:${ss}`;
          const ext = extensionFromMime(item.mimeType);
          const uniqueTag = crypto.randomBytes(2).toString('hex').toUpperCase();
          const fileName = `${sanitizeFileSegment(item.imageName)}_${sanitizeFileSegment(uploaderName)}_${datePart}_${timePart}_${uniqueTag}.${ext}`;

          const targetPath = path.resolve(deptDir, fileName);
          if (!targetPath.startsWith(deptDir + path.sep)) {
            res.status(400).json({ok: false, error: 'Invalid file destination.'});
            return;
          }

          await fs.writeFile(targetPath, item.buffer);
          writtenFiles.push(targetPath);

          const imageId = `IMG_${datePart}_${timePart}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          created.push({
            imageId,
            imageName: item.imageName,
            uploaderName,
            department,
            imageUrl: `/api/files/${encodeURIComponent(slug)}/${encodeURIComponent(fileName)}`,
            uploadDate,
            uploadTime,
            fileName,
            estimatedPrice: item.estimatedPrice,
            createdAtIso: now.toISOString(),
          });
        }

        await storage.insertBatch(created, submissionId);
      } catch (writeErr) {
        for (const f of writtenFiles) {
          await fs.unlink(f).catch(() => {});
        }
        throw writeErr;
      }

      res.json({ok: true, uploaded: created});
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  });

  app.get('/api/files/:deptSlug/:fileName', async (req, res) => {
    try {
      const slug = path.basename(req.params.deptSlug);
      const fileName = path.basename(req.params.fileName);
      const resolved = path.resolve(getUploadsDir(), slug, fileName);
      if (!resolved.startsWith(getUploadsDir() + path.sep)) {
        res.status(403).end();
        return;
      }
      await fs.access(resolved);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(resolved);
    } catch {
      res.status(404).json({ok: false, error: 'Image file not found.'});
    }
  });

  app.get('/api/photos/:imageId/download', async (req, res) => {
    try {
      const imageId = sanitizeText(req.params.imageId, 120);
      if (!imageId) {
        res.status(400).json({ok: false, error: 'Missing imageId.'});
        return;
      }

      const record = await storage.getPhotoById(imageId);
      if (!record) {
        res.status(404).json({ok: false, error: 'Image not found.'});
        return;
      }

      const slug = deptSlug(record.department);
      const safeFile = path.basename(record.fileName);
      const resolved = path.resolve(getUploadsDir(), slug, safeFile);
      if (!resolved.startsWith(getUploadsDir() + path.sep)) {
        res.status(403).end();
        return;
      }
      res.download(resolved, safeFile);
    } catch {
      res.status(404).json({ok: false, error: 'Download failed.'});
    }
  });

  app.get('/api/admin/status', async (_req, res) => {
    const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPassword) {
      res.json({ok: true, configured: true, needsSetup: false});
      return;
    }
    const row = await storage.getAdminAuth();
    res.json({
      ok: true,
      configured: Boolean(row),
      needsSetup: !row,
    });
  });

  app.post('/api/admin/setup', async (req, res) => {
    try {
      const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
      if (envPassword) {
        res.status(409).json({
          ok: false,
          error: 'Admin PIN is already configured via server environment.',
        });
        return;
      }

      const existing = await storage.getAdminAuth();
      if (existing) {
        res.status(409).json({ok: false, error: 'Admin PIN has already been claimed.'});
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!/^\d{4,12}$/.test(password)) {
        res.status(400).json({
          ok: false,
          error: 'Choose a numeric admin PIN between 4 and 12 digits.',
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      await storage.saveAdminAuth(salt, hash);

      res.json({ok: true, token: issueAdminToken()});
    } catch (err) {
      res.status(409).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Admin setup failed.',
      });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ok: false, error: 'Admin PIN is required.'});
      return;
    }

    const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPassword) {
      if (!timingSafeMatch(password, envPassword)) {
        res.status(401).json({ok: false, error: 'Incorrect admin PIN.'});
        return;
      }
      res.json({ok: true, token: issueAdminToken()});
      return;
    }

    const claimed = await storage.getAdminAuth();
    if (!claimed) {
      res.status(400).json({
        ok: false,
        needsSetup: true,
        error: 'Admin PIN has not been set up yet.',
      });
      return;
    }

    if (!verifyScryptPassword(password, claimed)) {
      res.status(401).json({ok: false, error: 'Incorrect admin PIN.'});
      return;
    }

    res.json({ok: true, token: issueAdminToken()});
  });

  app.post('/api/admin/logout', (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token) {
      activeAdminTokens.delete(token);
    }
    res.json({ok: true});
  });

  app.get('/api/admin/photos', requireAdmin, async (req, res) => {
    try {
      const deptParam =
        typeof req.query.department === 'string' ? req.query.department.trim() : '';
      let deptFilter: DepartmentName | undefined;
      if (deptParam) {
        if (!isDepartment(deptParam)) {
          res.status(400).json({ok: false, error: 'Invalid department filter.'});
          return;
        }
        deptFilter = deptParam;
      }
      const photos = await storage.getPhotos(deptFilter);
      res.json({ok: true, photos});
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load admin photos.',
      });
    }
  });

  app.delete('/api/admin/photos/:imageId', requireAdmin, async (req, res) => {
    try {
      const imageId = sanitizeText(req.params.imageId, 120);
      if (!imageId) {
        res.status(400).json({ok: false, error: 'Image ID is required.'});
        return;
      }

      const deleted = await storage.deletePhoto(imageId);
      if (!deleted) {
        res.status(404).json({ok: false, error: 'Photo record not found.'});
        return;
      }

      const slug = deptSlug(deleted.department);
      const safeFile = path.basename(deleted.fileName);
      const filePath = path.resolve(getUploadsDir(), slug, safeFile);
      if (filePath.startsWith(getUploadsDir() + path.sep)) {
        await fs.unlink(filePath).catch(() => {});
      }

      res.json({ok: true, deletedImageId: imageId});
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete photo.',
      });
    }
  });

  return app;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const rewrittenPath = parsedUrl.searchParams.get('__path');
    if (rewrittenPath !== null) {
      parsedUrl.searchParams.delete('__path');
      if (parsedUrl.pathname === '/api' || parsedUrl.pathname === '/api/index') {
        const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
        const qs = parsedUrl.searchParams.toString();
        req.url = `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`;
      } else {
        const qs = parsedUrl.searchParams.toString();
        req.url = `${parsedUrl.pathname}${qs ? `?${qs}` : ''}`;
      }
    }

    const app = await getApiApp();
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req, res);
    });
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: false,
          error: err instanceof Error ? err.message : 'Server initialization error.',
        }),
      );
    }
  }
}
