import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
} from 'lucide-react';
import { UploadTaskItem } from '../types/documentHub';

interface UploadQueueToastProps {
  tasks: UploadTaskItem[];
  onClose: () => void;
}

export function UploadQueueToast({ tasks, onClose }: UploadQueueToastProps) {
  const [minimized, setMinimized] = useState(false);

  if (tasks.length === 0) return null;

  const uploadingCount = tasks.filter(
    (t) => t.status === 'uploading' || t.status === 'pending'
  ).length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const errorCount = tasks.filter((t) => t.status === 'error').length;
  const isFinished = uploadingCount === 0;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-88 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {!isFinished ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
          ) : errorCount > 0 ? (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-semibold truncate">
            {!isFinished
              ? `Subiendo ${uploadingCount} de ${tasks.length} elementos...`
              : errorCount > 0
              ? `${doneCount} cargados · ${errorCount} con error`
              : `${doneCount} ${doneCount === 1 ? 'elemento cargado' : 'elementos cargados'}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized((v) => !v)}
            aria-label={minimized ? 'Expandir cola de carga' : 'Minimizar cola de carga'}
            className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white"
          >
            {minimized ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
          {isFinished && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar notificaciones de carga"
              className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {!minimized && (
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
          {tasks.map((task) => (
            <div key={task.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-800 truncate">
                  {task.name}
                </div>
                {task.relativePath && (
                  <div className="text-[11px] text-slate-400 truncate">
                    {task.relativePath}
                  </div>
                )}
                {task.error && (
                  <div className="text-[11px] text-red-600 truncate">
                    {task.error}
                  </div>
                )}
              </div>

              <div className="shrink-0">
                {task.status === 'done' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                {task.status === 'uploading' && (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                )}
                {task.status === 'pending' && (
                  <span className="text-[11px] text-slate-400">En cola</span>
                )}
                {task.status === 'error' && (
                  <AlertCircle className="w-4 h-4 text-red-600" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
