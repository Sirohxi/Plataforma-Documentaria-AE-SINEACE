import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function isValidSafeId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function resolveInsideUploads(fileName: string): string | null {
  const resolved = path.resolve(UPLOAD_DIR, fileName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeHeaderFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_').slice(0, 240) || 'archivo';
}

async function startServer() {
  const app = express();

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Upload raw file payload (up to 50 MB)
  app.post(
    '/api/files/upload',
    express.raw({ type: '*/*', limit: '50mb' }),
    (req, res) => {
      const fileId = String(req.header('x-file-id') || '');
      const encodedName = String(req.header('x-file-name') || '');
      const mimeType = String(req.header('x-mime-type') || 'application/octet-stream');

      if (!isValidSafeId(fileId)) {
        res.status(400).json({ error: 'Identificador de archivo inválido.' });
        return;
      }

      let decodedName = 'documento';
      try {
        decodedName = encodedName ? decodeURIComponent(encodedName) : 'documento';
      } catch {
        decodedName = encodedName || 'documento';
      }

      const dataPath = resolveInsideUploads(`${fileId}.bin`);
      const metaPath = resolveInsideUploads(`${fileId}.json`);
      if (!dataPath || !metaPath) {
        res.status(400).json({ error: 'Ruta de almacenamiento inválida.' });
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body || '');

      fs.writeFileSync(dataPath, bodyBuffer);
      fs.writeFileSync(
        metaPath,
        JSON.stringify({
          id: fileId,
          name: decodedName,
          mimeType: mimeType.slice(0, 160),
          size: bodyBuffer.byteLength,
          uploadedAt: new Date().toISOString(),
        })
      );

      res.json({
        id: fileId,
        storageUrl: `/api/files/${encodeURIComponent(fileId)}`,
        size: bodyBuffer.byteLength,
      });
    }
  );

  // Serve or download uploaded file
  app.get('/api/files/:fileId', (req, res) => {
    const fileId = String(req.params.fileId || '');
    if (!isValidSafeId(fileId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    const dataPath = resolveInsideUploads(`${fileId}.bin`);
    const metaPath = resolveInsideUploads(`${fileId}.json`);
    if (!dataPath || !metaPath || !fs.existsSync(dataPath)) {
      res.status(404).json({ error: 'Archivo no encontrado en el almacenamiento.' });
      return;
    }

    let mimeType = 'application/octet-stream';
    let originalName = 'documento';
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
        if (meta.mimeType) mimeType = String(meta.mimeType);
        if (meta.name) originalName = String(meta.name);
      } catch {
        // fallback defaults
      }
    }

    const isDownload = req.query.download === '1';
    const disposition = isDownload ? 'attachment' : 'inline';
    const safeName = sanitizeHeaderFilename(originalName);

    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
    fs.createReadStream(dataPath).pipe(res);
  });

  // Delete uploaded file
  app.delete('/api/files/:fileId', (req, res) => {
    const fileId = String(req.params.fileId || '');
    if (!isValidSafeId(fileId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    const dataPath = resolveInsideUploads(`${fileId}.bin`);
    const metaPath = resolveInsideUploads(`${fileId}.json`);
    if (dataPath && fs.existsSync(dataPath)) fs.unlinkSync(dataPath);
    if (metaPath && fs.existsSync(metaPath)) fs.unlinkSync(metaPath);

    res.json({ deleted: true });
  });

  // Mount Vite in dev, or serve static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Document Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
