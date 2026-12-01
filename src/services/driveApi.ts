import { FileCategory } from '../types/documentHub';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

export function classifyFileCategory(mimeType: string, fileName: string): {
  category: FileCategory;
  extension: string;
} {
  if (mimeType === FOLDER_MIME) {
    return { category: 'folder', extension: 'CARPETA' };
  }

  const extMatch = fileName.match(/\.([a-zA-Z0-9]{1,8})$/);
  const ext = extMatch ? extMatch[1].toUpperCase() : '';

  if (mimeType === 'application/pdf' || ext === 'PDF') {
    return { category: 'pdf', extension: 'PDF' };
  }
  if (
    mimeType === 'application/vnd.google-apps.document' ||
    mimeType.includes('wordprocessingml') ||
    mimeType === 'application/msword' ||
    ext === 'DOC' ||
    ext === 'DOCX' ||
    ext === 'ODT'
  ) {
    return {
      category: 'word',
      extension: ext || 'DOCX',
    };
  }
  if (
    mimeType === 'application/vnd.google-apps.spreadsheet' ||
    mimeType.includes('spreadsheetml') ||
    mimeType === 'application/vnd.ms-excel' ||
    ext === 'XLS' ||
    ext === 'XLSX' ||
    ext === 'CSV' ||
    ext === 'ODS'
  ) {
    return {
      category: 'excel',
      extension: ext || 'XLSX',
    };
  }
  if (
    mimeType === 'application/vnd.google-apps.presentation' ||
    mimeType.includes('presentationml') ||
    mimeType === 'application/vnd.ms-powerpoint' ||
    ext === 'PPT' ||
    ext === 'PPTX' ||
    ext === 'ODP'
  ) {
    return {
      category: 'powerpoint',
      extension: ext || 'PPTX',
    };
  }
  if (
    mimeType.startsWith('image/') ||
    ['PNG', 'JPG', 'JPEG', 'GIF', 'WEBP', 'SVG', 'BMP'].includes(ext)
  ) {
    return { category: 'image', extension: ext || 'IMG' };
  }
  if (
    mimeType.startsWith('video/') ||
    ['MP4', 'MOV', 'AVI', 'MKV', 'WEBM'].includes(ext)
  ) {
    return { category: 'video', extension: ext || 'VIDEO' };
  }
  if (
    mimeType.includes('zip') ||
    mimeType.includes('rar') ||
    mimeType.includes('7z') ||
    mimeType.includes('compressed') ||
    ['ZIP', 'RAR', '7Z', 'TAR', 'GZ'].includes(ext)
  ) {
    return { category: 'archive', extension: ext || 'ZIP' };
  }

  return { category: 'other', extension: ext || 'ARCHIVO' };
}

export async function uploadFileBinary(
  fileId: string,
  file: File
): Promise<{ id: string; storageUrl: string; size: number }> {
  const mimeType = file.type || 'application/octet-stream';
  const res = await fetch('/api/files/upload', {
    method: 'POST',
    headers: {
      'x-file-id': fileId,
      'x-file-name': encodeURIComponent(file.name),
      'x-mime-type': mimeType,
      'Content-Type': 'application/octet-stream',
    },
    body: file,
  });

  if (!res.ok) {
    let message = `Error al cargar el archivo (${res.status})`;
    try {
      const payload = await res.json();
      if (payload?.error) message = payload.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return res.json();
}

export async function deleteFileBinary(fileId: string): Promise<void> {
  await fetch(`/api/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });
}
