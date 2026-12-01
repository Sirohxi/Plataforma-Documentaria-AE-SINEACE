import { Download, ExternalLink, X } from 'lucide-react';
import { DriveFileItem } from '../types/documentHub';
import { formatBytes } from '../utils/metrics';
import { FileTypeIcon } from './FileTypeIcon';

interface DocumentPreviewModalProps {
  file: DriveFileItem;
  onClose: () => void;
}

export function DocumentPreviewModal({ file, onClose }: DocumentPreviewModalProps) {
  const fileUrl =
    file.storageUrl || `/api/files/${encodeURIComponent(file.id)}`;
  const downloadUrl = `${fileUrl}?download=1`;

  const isImage = file.category === 'image';
  const isPdf = file.category === 'pdf';
  const isVideo = file.category === 'video';
  const isText =
    file.mimeType.startsWith('text/') ||
    ['TXT', 'CSV', 'JSON', 'MD', 'LOG'].includes(file.extension);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileTypeIcon category={file.category} className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {file.name}
              </h3>
              <p className="text-[11px] text-slate-500">
                {file.extension} · {formatBytes(file.size)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={downloadUrl}
              download={file.name}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar
            </a>
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Abrir pestaña
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 relative overflow-auto flex items-center justify-center">
          {isImage ? (
            <img
              src={fileUrl}
              alt={file.name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain p-4"
            />
          ) : isVideo ? (
            <video
              src={fileUrl}
              controls
              className="max-w-full max-h-full p-4"
            />
          ) : isPdf || isText ? (
            <iframe
              title={`Vista previa de ${file.name}`}
              src={fileUrl}
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto">
                <FileTypeIcon category={file.category} className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 break-words">
                  {file.name}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Vista previa directa no disponible en el navegador para archivos {file.extension}. Puedes descargarlo para abrirlo en su aplicación nativa.
                </p>
              </div>
              <a
                href={downloadUrl}
                download={file.name}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                Descargar archivo
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
