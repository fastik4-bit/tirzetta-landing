'use strict';

const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const multer = require('multer');
const sharp = require('sharp');
require('dotenv').config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || path.join(ROOT, 'storage'));
const DATA_FILE = path.join(STORAGE_DIR, 'data', 'photos.json');
const ORIGINALS_DIR = path.join(STORAGE_DIR, 'uploads', 'originals');
const THUMBS_DIR = path.join(STORAGE_DIR, 'uploads', 'thumbs');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const OFFICIAL_URL = process.env.OFFICIAL_URL || '#';
const EVENT_TITLE = process.env.EVENT_TITLE || 'Кадр будущего';
const EVENT_DATE = process.env.EVENT_DATE || '12 июля 2026';

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"]
    }
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(PUBLIC_DIR, { maxAge: '1h' }));
app.use('/uploads', express.static(path.join(STORAGE_DIR, 'uploads'), { maxAge: '30d', immutable: true }));

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024, files: 50 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
    cb(allowed.has(file.mimetype) ? null : new Error('Поддерживаются JPG, PNG, WEBP и HEIC'), allowed.has(file.mimetype));
  }
});

async function ensureDirs() {
  await Promise.all([
    fs.mkdir(path.dirname(DATA_FILE), { recursive: true }),
    fs.mkdir(ORIGINALS_DIR, { recursive: true }),
    fs.mkdir(THUMBS_DIR, { recursive: true })
  ]);
  try { await fs.access(DATA_FILE); } catch { await fs.writeFile(DATA_FILE, '[]\n'); }
}

async function readPhotos() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function writePhotos(photos) {
  const temp = `${DATA_FILE}.tmp`;
  await fs.writeFile(temp, JSON.stringify(photos, null, 2) + '\n');
  await fs.rename(temp, DATA_FILE);
}

function isAuthorized(req) {
  const supplied = req.get('x-admin-password') || req.body?.password || '';
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(ADMIN_PASSWORD));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.get('/api/config', (_req, res) => {
  res.json({ eventTitle: EVENT_TITLE, eventDate: EVENT_DATE, officialUrl: OFFICIAL_URL });
});

app.get('/api/photos', async (_req, res, next) => {
  try {
    const photos = await readPhotos();
    res.json(photos.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  } catch (error) { next(error); }
});

app.post('/api/admin/login', (req, res) => {
  if (!isAuthorized(req)) return res.status(401).json({ error: 'Неверный пароль' });
  res.json({ ok: true });
});

app.post('/api/admin/photos', upload.array('photos', 50), async (req, res, next) => {
  try {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Неверный пароль' });
    if (!req.files?.length) return res.status(400).json({ error: 'Выберите фотографии' });

    const photos = await readPhotos();
    const created = [];

    for (const file of req.files) {
      const id = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
      const originalName = `${id}.jpg`;
      const thumbName = `${id}.webp`;
      const originalPath = path.join(ORIGINALS_DIR, originalName);
      const thumbPath = path.join(THUMBS_DIR, thumbName);

      const pipeline = sharp(file.buffer, { failOn: 'none' }).rotate();
      await pipeline.clone().jpeg({ quality: 91, mozjpeg: true }).toFile(originalPath);
      await pipeline.clone().resize({ width: 900, height: 1100, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 }).toFile(thumbPath);

      const meta = await sharp(originalPath).metadata();
      const item = {
        id,
        originalUrl: `/uploads/originals/${originalName}`,
        thumbUrl: `/uploads/thumbs/${thumbName}`,
        width: meta.width || null,
        height: meta.height || null,
        createdAt: new Date().toISOString(),
        originalFilename: file.originalname
      };
      photos.push(item);
      created.push(item);
    }

    await writePhotos(photos);
    res.status(201).json({ ok: true, created });
  } catch (error) { next(error); }
});

app.delete('/api/admin/photos/:id', async (req, res, next) => {
  try {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Неверный пароль' });
    const photos = await readPhotos();
    const item = photos.find((photo) => photo.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Фотография не найдена' });

    const nextPhotos = photos.filter((photo) => photo.id !== req.params.id);
    await writePhotos(nextPhotos);
    await Promise.allSettled([
      fs.unlink(path.join(STORAGE_DIR, item.originalUrl.replace(/^\/uploads\//, 'uploads/'))),
      fs.unlink(path.join(STORAGE_DIR, item.thumbUrl.replace(/^\/uploads\//, 'uploads/')))
    ]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/health', (_req, res) => res.status(200).send('ok'));

app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));

app.use((error, _req, res, _next) => {
  console.error(error);
  const message = error instanceof multer.MulterError
    ? `Ошибка загрузки: ${error.message}`
    : (error.message || 'Произошла ошибка');
  res.status(500).json({ error: message });
});

ensureDirs().then(() => {
  app.listen(PORT, () => console.log(`Tirzetta landing: http://localhost:${PORT}`));
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
