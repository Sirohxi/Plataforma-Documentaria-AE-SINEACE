import { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderUp,
  Home,
  Info,
  Layers,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  DocumentControl,
  DocumentStatus,
  DriveFileItem,
  DriveFolderNode,
  FileCategory,
  FolderMetrics,
  UserRole,
} from '../types/documentHub';
import { DroppedFileEntry, extractDroppedEntries } from '../utils/dragDrop';
import { formatBytes, formatDateShort, getEffectiveFileState } from '../utils/metrics';
import { DocumentStatusLabel, FileTypeIcon } from './FileTypeIcon';
import { DualProgressBar } from './TrafficLightBar';

interface VisualExplorerProps {
  currentFolder: DriveFolderNode;
  breadcrumbs: DriveFolderNode[];
  metricsByFolderId: Record<string, FolderMetrics>;
  controls: Record<string, DocumentControl>;
  userRole: UserRole;
  showInfoPanel: boolean;
  onToggleInfoPanel: () => void;
  onNavigateFolder: (folderId: string) => void;
  onNavigateDashboard: () => void;
  onEvaluateFile: (file: DriveFileItem, folder: DriveFolderNode) => void;
  onPreviewFile: (file: DriveFileItem) => void;
  onDropEntries: (targetFolder: DriveFolderNode, entries: DroppedFileEntry[]) => Promise<void>;
  onReplaceFile: (folder: DriveFolderNode, file: File, existingFile: DriveFileItem) => Promise<void>;
  onDeleteFile: (file: DriveFileItem) => Promise<void>;
  onConfigureFolderBaseline: (folder: DriveFolderNode) => void;
  onTriggerNewFolder: (folder: DriveFolderNode) => void;
  onTriggerUploadFiles: (folder: DriveFolderNode) => void;
  onTriggerUploadDirectory: (folder: DriveFolderNode) => void;
}

type SortOption = 'az' | 'za' | 'date_desc' | 'status';

export function VisualExplorer({
  currentFolder,
  breadcrumbs,
  metricsByFolderId,
  controls,
  userRole,
  showInfoPanel,
  onToggleInfoPanel,
  onNavigateFolder,
  onNavigateDashboard,
  onEvaluateFile,
  onPreviewFile,
  onDropEntries,
  onReplaceFile,
  onDeleteFile,
  onConfigureFolderBaseline,
  onTriggerNewFolder,
  onTriggerUploadFiles,
  onTriggerUploadDirectory,
}: VisualExplorerProps) {
  const [typeFilter, setTypeFilter] = useState<FileCategory>('all');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('az');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Drive-like Drag & Drop State
  const [isDraggingOverMain, setIsDraggingOverMain] = useState(false);
  const [dragOverSubfolderId, setDragOverSubfolderId] = useState<string | null>(null);
  const dragDepthRef = useRef(0);

  // "+ Nuevo" toolbar menu
  const [toolbarNewOpen, setToolbarNewOpen] = useState(false);

  // Replace / Delete confirmations
  const [replaceTarget, setReplaceTarget] = useState<DriveFileItem | null>(null);
  const [pendingReplaceFile, setPendingReplaceFile] = useState<File | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DriveFileItem | null>(null);

  const replaceInputRef = useRef<HTMLInputElement>(null);

  const canUpload = userRole === 'administrador' || userRole === 'responsable';
  const canConfigureBaseline = userRole === 'administrador';
  const canReview = userRole === 'administrador' || userRole === 'revisor';

  const currentMetrics = metricsByFolderId[currentFolder.id];

  const sortedSubfolders = useMemo(() => {
    const list = [...currentFolder.subfolders];
    if (sortBy === 'za') {
      list.sort((a, b) => b.name.localeCompare(a.name, 'es', { numeric: true, sensitivity: 'base' }));
    } else if (sortBy === 'date_desc') {
      list.sort(
        (a, b) =>
          new Date(b.modifiedTime || 0).getTime() - new Date(a.modifiedTime || 0).getTime()
      );
    } else if (sortBy === 'status') {
      list.sort((a, b) => {
        const ma = metricsByFolderId[a.id]?.validationPercentage ?? -1;
        const mb = metricsByFolderId[b.id]?.validationPercentage ?? -1;
        return mb - ma;
      });
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }));
    }
    return list;
  }, [currentFolder.subfolders, sortBy, metricsByFolderId]);

  const filteredAndSortedFiles = useMemo(() => {
    const nowMs = Date.now();
    const list = currentFolder.files
      .map((file) => ({
        file,
        effective: getEffectiveFileState(file, controls, nowMs),
      }))
      .filter(({ file, effective }) => {
        if (typeFilter !== 'all' && typeFilter !== 'folder' && file.category !== typeFilter) {
          return false;
        }
        if (statusFilter !== 'all' && effective.status !== statusFilter) {
          return false;
        }
        return true;
      });

    if (sortBy === 'za') {
      list.sort((a, b) =>
        b.file.name.localeCompare(a.file.name, 'es', { numeric: true, sensitivity: 'base' })
      );
    } else if (sortBy === 'date_desc') {
      list.sort(
        (a, b) =>
          new Date(b.file.modifiedTime || 0).getTime() -
          new Date(a.file.modifiedTime || 0).getTime()
      );
    } else if (sortBy === 'status') {
      const order: Record<DocumentStatus, number> = {
        observado: 0,
        cargado: 1,
        en_revision: 2,
        pendiente: 3,
        validado: 4,
      };
      list.sort((a, b) => order[a.effective.status] - order[b.effective.status]);
    } else {
      list.sort((a, b) =>
        a.file.name.localeCompare(b.file.name, 'es', { numeric: true, sensitivity: 'base' })
      );
    }

    return list;
  }, [currentFolder.files, controls, typeFilter, statusFilter, sortBy]);

  const handleCopyLink = async (file: DriveFileItem) => {
    const relUrl = file.storageUrl || `/api/files/${encodeURIComponent(file.id)}`;
    const fullUrl = `${window.location.origin}${relUrl}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId((prev) => (prev === file.id ? null : prev)), 2000);
    } catch {
      // ignore
    }
  };

  const handleMainDragEnter = (e: React.DragEvent) => {
    if (!canUpload) return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingOverMain(true);
  };

  const handleMainDragOver = (e: React.DragEvent) => {
    if (!canUpload) return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleMainDragLeave = (e: React.DragEvent) => {
    if (!canUpload) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingOverMain(false);
      setDragOverSubfolderId(null);
    }
  };

  const handleMainDrop = async (e: React.DragEvent) => {
    if (!canUpload) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingOverMain(false);
    setDragOverSubfolderId(null);

    const entries = await extractDroppedEntries(e.dataTransfer);
    if (entries.length > 0) {
      await onDropEntries(currentFolder, entries);
    }
  };

  const handleSubfolderDrop = async (e: React.DragEvent, sub: DriveFolderNode) => {
    if (!canUpload) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingOverMain(false);
    setDragOverSubfolderId(null);

    const entries = await extractDroppedEntries(e.dataTransfer);
    if (entries.length > 0) {
      await onDropEntries(sub, entries);
    }
  };

  const handleReplaceFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replaceTarget) return;
    setPendingReplaceFile(file);
  };

  const confirmReplaceFile = async () => {
    if (!replaceTarget || !pendingReplaceFile) return;
    setUploading(true);
    try {
      await onReplaceFile(currentFolder, pendingReplaceFile, replaceTarget);
      setReplaceTarget(null);
      setPendingReplaceFile(null);
    } finally {
      setUploading(false);
    }
  };

  const confirmDeleteFile = async () => {
    if (!deleteTarget) return;
    setUploading(true);
    try {
      await onDeleteFile(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setUploading(false);
    }
  };

  const isEmptyFolder =
    currentFolder.subfolders.length === 0 && currentFolder.files.length === 0;

  return (
    <div
      className="flex-1 min-w-0 flex flex-col h-full overflow-hidden relative"
      onDragEnter={handleMainDragEnter}
      onDragOver={handleMainDragOver}
      onDragLeave={handleMainDragLeave}
      onDrop={handleMainDrop}
    >
      {/* Full-Canvas Google Drive-style Drop Overlay */}
      {isDraggingOverMain && canUpload && !dragOverSubfolderId && (
        <div className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/90 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md mb-3">
            <UploadCloud className="w-7 h-7" />
          </div>
          <p className="text-base font-bold text-blue-950 text-center">
            Suelta archivos o carpetas aquí para subirlos
          </p>
          <p className="text-xs text-blue-700 mt-1 text-center">
            Se cargarán directamente en <span className="font-semibold">{currentFolder.name}</span>
          </p>
        </div>
      )}

      {/* Permanent Breadcrumb / Mapa de Sitio */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Mapa de sitio" className="flex items-center flex-wrap gap-1 text-xs min-w-0">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-slate-600 hover:text-blue-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Inicio</span>
          </button>

          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <div key={crumb.id} className="flex items-center gap-1 min-w-0">
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => onNavigateFolder(crumb.id)}
                  className={`px-2 py-1 rounded-md transition-colors truncate max-w-[240px] ${
                    isLast
                      ? 'font-semibold text-slate-900 bg-slate-100'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100'
                  }`}
                  title={crumb.name}
                >
                  {crumb.name}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {currentFolder.parentId && (
            <button
              type="button"
              onClick={() => onNavigateFolder(currentFolder.parentId!)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              Subir un nivel
            </button>
          )}
          <button
            type="button"
            onClick={onToggleInfoPanel}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
              showInfoPanel
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            Información
          </button>
        </div>
      </div>

      {/* Main Folder Content Viewport */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Folder Title & Drive-style Upload Actions */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <FolderOpen className="w-6 h-6 text-blue-600 shrink-0" />
              <h1 className="text-xl font-bold text-slate-900 tracking-tight break-words">
                {currentFolder.name}
              </h1>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{currentFolder.subfolders.length} subcarpetas directas</span>
              <span aria-hidden="true">·</span>
              <span>{currentFolder.files.length} documentos directos</span>
              {currentMetrics && currentMetrics.requiredCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700 font-medium">
                    {currentMetrics.loadedCount}/{currentMetrics.requiredCount} requeridos ({currentMetrics.validatedCount} validados)
                  </span>
                </>
              )}
              {currentFolder.webViewLink && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={currentFolder.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                  >
                    Referencia Google Drive
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canConfigureBaseline && (
              <button
                type="button"
                onClick={() => onConfigureFolderBaseline(currentFolder)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Línea base
              </button>
            )}

            {canUpload && (
              <>
                <button
                  type="button"
                  onClick={() => onTriggerNewFolder(currentFolder)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-slate-500" />
                  Nueva carpeta
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setToolbarNewOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Subir archivos o carpeta
                  </button>

                  {toolbarNewOpen && (
                    <div className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setToolbarNewOpen(false);
                          onTriggerUploadFiles(currentFolder);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-800 hover:bg-blue-50 hover:text-blue-800"
                      >
                        <FileUp className="w-4 h-4 text-blue-600" />
                        <span>Subir archivos</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolbarNewOpen(false);
                          onTriggerUploadDirectory(currentFolder);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-800 hover:bg-blue-50 hover:text-blue-800"
                      >
                        <FolderUp className="w-4 h-4 text-blue-600" />
                        <span>Subir carpeta completa</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Filter & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as FileCategory)}
              aria-label="Filtrar por tipo de documento"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todos los tipos</option>
              <option value="folder">Solo carpetas</option>
              <option value="pdf">PDF</option>
              <option value="word">Word</option>
              <option value="excel">Excel</option>
              <option value="powerpoint">PowerPoint</option>
              <option value="image">Imágenes</option>
              <option value="video">Videos</option>
              <option value="archive">Comprimidos (ZIP)</option>
              <option value="other">Otros archivos</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DocumentStatus | 'all')}
              aria-label="Filtrar por estado de verificación"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todos los estados</option>
              <option value="cargado">Cargado (pend. revisión)</option>
              <option value="en_revision">En revisión</option>
              <option value="validado">Validado</option>
              <option value="observado">Observado</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Ordenar:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Ordenar elementos"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="az">Alfabético (A–Z)</option>
              <option value="za">Alfabético (Z–A)</option>
              <option value="date_desc">Más recientes primero</option>
              <option value="status">Por estado de validación</option>
            </select>
          </div>
        </div>

        {/* Empty Folder Dropzone */}
        {isEmptyFolder && (
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
            <UploadCloud className="w-10 h-10 text-blue-500 mx-auto" />
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Carpeta sin documentos cargados
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                {canUpload
                  ? 'Arrastra archivos o carpetas desde tu equipo y suéltalos aquí, o utiliza los botones para cargar evidencias.'
                  : 'Esta carpeta aún no tiene subcarpetas ni documentos cargados.'}
              </p>
            </div>
            {canUpload && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onTriggerUploadFiles(currentFolder)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Subir archivos
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerUploadDirectory(currentFolder)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  Subir carpeta
                </button>
              </div>
            )}
          </div>
        )}

        {/* Subfolders Visual Rounded Cards (Also Drop Targets!) */}
        {sortedSubfolders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-500">
                Carpetas ({sortedSubfolders.length})
              </h2>
              {canUpload && (
                <span className="text-[11px] text-slate-400">
                  Sugerencia: puedes soltar archivos directamente sobre una carpeta
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {sortedSubfolders.map((sub) => {
                const subMetrics = metricsByFolderId[sub.id];
                const hasDeeperLevels = sub.subfolders.length > 0;
                const isDropHovered = dragOverSubfolderId === sub.id;

                return (
                  <div
                    key={sub.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onNavigateFolder(sub.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigateFolder(sub.id);
                      }
                    }}
                    onDragOver={(e) => {
                      if (!canUpload || !e.dataTransfer.types.includes('Files')) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverSubfolderId(sub.id);
                    }}
                    onDragLeave={(e) => {
                      if (!canUpload) return;
                      e.stopPropagation();
                      if (dragOverSubfolderId === sub.id) {
                        setDragOverSubfolderId(null);
                      }
                    }}
                    onDrop={(e) => handleSubfolderDrop(e, sub)}
                    className={`group bg-white rounded-2xl p-4 cursor-pointer transition-all flex flex-col justify-between gap-4 border ${
                      isDropHovered
                        ? 'border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/40'
                        : 'border-slate-200 hover:border-blue-400 hover:shadow-sm'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                            <Folder className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 break-words leading-snug">
                              {sub.name}
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span className="font-mono tabular-nums">
                                {sub.subfolders.length} subcarpetas
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {subMetrics?.loadedCount ?? sub.files.length} docs
                              </span>
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                      </div>

                      {hasDeeperLevels && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>Contiene {subMetrics?.totalSubfolders || sub.subfolders.length} niveles adicionales</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <DualProgressBar
                        compact
                        loadPercentage={subMetrics?.loadPercentage ?? null}
                        validationPercentage={subMetrics?.validationPercentage ?? null}
                        loadLight={subMetrics?.loadTrafficLight ?? 'sin_linea_base'}
                        validationLight={subMetrics?.validationTrafficLight ?? 'sin_linea_base'}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Documents Section (Below Folders) */}
        {typeFilter !== 'folder' && currentFolder.files.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-500">
                Documentos en esta carpeta ({filteredAndSortedFiles.length})
              </h2>
            </div>

            {filteredAndSortedFiles.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                No hay documentos que coincidan con el filtro seleccionado.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {filteredAndSortedFiles.map(({ file, effective }) => {
                  const isValidated = effective.status === 'validado';
                  const isObserved = effective.status === 'observado';
                  const isCopied = copiedId === file.id;
                  const downloadHref =
                    file.webContentLink ||
                    `/api/files/${encodeURIComponent(file.id)}?download=1`;

                  return (
                    <div
                      key={file.id}
                      className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 shrink-0">
                          <FileTypeIcon category={file.category} className="w-5 h-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-slate-900 break-words">
                            {file.name}
                          </h3>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono text-[11px] font-medium text-slate-600">
                              {file.extension}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatBytes(file.size)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Modif. {formatDateShort(file.modifiedTime)}
                            </span>
                            {file.uploadedBy && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Por {file.uploadedBy}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <DocumentStatusLabel
                              status={effective.status}
                              replacedAfterValidation={effective.replacedAfterValidation}
                            />
                          </div>

                          {isObserved && effective.control?.observations && (
                            <p className="mt-1.5 text-xs text-red-700">
                              Observación: {effective.control.observations}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Document Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEvaluateFile(file, currentFolder)}
                          title={
                            canReview
                              ? 'Evaluar criterios de calidad y validar documento'
                              : 'Ver evaluación de calidad e historial'
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            isValidated
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                              : isObserved
                              ? 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isValidated ? 'Validado' : canReview ? 'Verificar' : 'Calidad'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          title="Visualizar documento"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Visualizar</span>
                        </button>

                        <a
                          href={downloadHref}
                          download={file.name}
                          title="Descargar documento"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Descargar</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleCopyLink(file)}
                          title="Copiar enlace del documento"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>

                        {canUpload && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setReplaceTarget(file);
                                setPendingReplaceFile(null);
                                setTimeout(() => replaceInputRef.current?.click(), 50);
                              }}
                              title="Reemplazar versión del archivo"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Reemplazar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(file)}
                              title="Eliminar archivo"
                              className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-red-600 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Hidden input for replacing an existing file */}
      <input
        ref={replaceInputRef}
        type="file"
        className="hidden"
        onChange={handleReplaceFileSelected}
      />

      {/* Explicit Confirmation Modal for Replacing an Existing File */}
      {replaceTarget && pendingReplaceFile && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Confirmar reemplazo de documento
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              ¿Deseas reemplazar el archivo{' '}
              <span className="font-semibold text-slate-900">{replaceTarget.name}</span> con{' '}
              <span className="font-semibold text-blue-700">{pendingReplaceFile.name}</span>?
              <br />
              <br />
              Si el documento estaba validado, volverá automáticamente a estado{' '}
              <span className="font-semibold">Pendiente de revisión</span> conservando su historial de validaciones anteriores.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setReplaceTarget(null);
                  setPendingReplaceFile(null);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={confirmReplaceFile}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
              >
                {uploading ? 'Reemplazando...' : 'Confirmar reemplazo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Deleting a File */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Confirmar eliminación
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              ¿Estás seguro de eliminar el documento{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span>?
              Esta acción retirará el archivo de la carpeta y actualizará los porcentajes de avance.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={confirmDeleteFile}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
              >
                {uploading ? 'Eliminando...' : 'Eliminar documento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
