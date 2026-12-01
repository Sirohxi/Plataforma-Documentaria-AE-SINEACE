import { X, Folder, Calendar, FileType, Users, SlidersHorizontal } from 'lucide-react';
import { DriveFolderNode, FolderMetrics, UserRole } from '../types/documentHub';
import { formatDateTime } from '../utils/metrics';
import { DualProgressBar } from './TrafficLightBar';

interface FolderInfoPanelProps {
  folder: DriveFolderNode;
  metrics?: FolderMetrics;
  userRole: UserRole;
  onClose: () => void;
  onEditBaseline: (folder: DriveFolderNode) => void;
}

export function FolderInfoPanel({
  folder,
  metrics,
  userRole,
  onClose,
  onEditBaseline,
}: FolderInfoPanelProps) {
  return (
    <aside className="w-80 shrink-0 border-l border-slate-200 bg-white flex flex-col h-full overflow-y-auto">
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-900">
          Información de carpeta
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de información"
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-5 text-xs">
        <div className="flex items-start gap-2.5">
          <Folder className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 break-words">
              {folder.name}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 break-words leading-relaxed">
              {folder.pathString}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <DualProgressBar
            loadPercentage={metrics?.loadPercentage ?? null}
            validationPercentage={metrics?.validationPercentage ?? null}
            loadLight={metrics?.loadTrafficLight ?? 'sin_linea_base'}
            validationLight={metrics?.validationTrafficLight ?? 'sin_linea_base'}
          />
        </div>

        <dl className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Subcarpetas directas</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {folder.subfolders.length}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Subcarpetas totales (recursivo)</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {metrics?.totalSubfolders ?? folder.subfolders.length}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Documentos directos</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {folder.files.length}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Documentos acumulados</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {metrics?.loadedCount ?? folder.files.length}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Documentos requeridos</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {metrics?.requiredCount ?? 0}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Validados / Observados</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              <span className="text-emerald-700">{metrics?.validatedCount ?? 0}</span>
              {' / '}
              <span className="text-red-700">{metrics?.observedCount ?? 0}</span>
            </dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-start gap-2">
            <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-slate-500">Responsable asignado</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {metrics?.responsibleName || 'Sin asignar'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-slate-500">Última modificación</div>
              <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                {formatDateTime(metrics?.lastModifiedTime || folder.modifiedTime)}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <FileType className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-slate-500">Tipos de archivos existentes</div>
              <div className="text-slate-900 mt-0.5 font-mono text-[11px]">
                {metrics && metrics.fileTypesSummary.length > 0
                  ? metrics.fileTypesSummary.join(' · ')
                  : 'Sin archivos registrados'}
              </div>
            </div>
          </div>
        </div>

        {userRole === 'administrador' && (
          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onEditBaseline(folder)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Configurar línea base
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
