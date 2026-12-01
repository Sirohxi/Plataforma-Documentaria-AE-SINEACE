import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderUp,
  LayoutDashboard,
  Plus,
} from 'lucide-react';
import { AppViewMode, DriveFolderNode, FolderMetrics, UserRole } from '../types/documentHub';
import { getTrafficLightMeta } from './TrafficLightBar';

interface FolderTreeSidebarProps {
  rootFolder: DriveFolderNode | null;
  selectedFolderId: string | null;
  viewMode: AppViewMode;
  userRole: UserRole;
  metricsByFolderId: Record<string, FolderMetrics>;
  onSelectFolder: (folderId: string) => void;
  onSelectDashboard: () => void;
  onSelectBaseline: () => void;
  onSelectAudit: () => void;
  onTriggerNewFolder: () => void;
  onTriggerUploadFiles: () => void;
  onTriggerUploadDirectory: () => void;
}

export function FolderTreeSidebar({
  rootFolder,
  selectedFolderId,
  viewMode,
  userRole,
  metricsByFolderId,
  onSelectFolder,
  onSelectDashboard,
  onSelectBaseline,
  onSelectAudit,
  onTriggerNewFolder,
  onTriggerUploadFiles,
  onTriggerUploadDirectory,
}: FolderTreeSidebarProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const newMenuRef = useRef<HTMLDivElement>(null);

  const canUpload = userRole === 'administrador' || userRole === 'responsable';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setNewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Automatically expand root and ancestors of selectedFolderId
  useEffect(() => {
    if (!rootFolder) return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(rootFolder.id);
      if (selectedFolderId) {
        const findAncestors = (node: DriveFolderNode, trail: string[]): boolean => {
          if (node.id === selectedFolderId) {
            trail.forEach((id) => next.add(id));
            next.add(node.id);
            return true;
          }
          for (const sub of node.subfolders) {
            if (findAncestors(sub, [...trail, node.id])) return true;
          }
          return false;
        };
        findAncestors(rootFolder, []);
      }
      return next;
    });
  }, [rootFolder, selectedFolderId]);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (node: DriveFolderNode, depth: number) => {
    const isExpanded = expandedIds.has(node.id);
    const hasChildren = node.subfolders.length > 0;
    const isSelected = viewMode === 'explorer' && selectedFolderId === node.id;
    const metrics = metricsByFolderId[node.id];
    const lightMeta = getTrafficLightMeta(metrics?.validationTrafficLight || 'sin_linea_base');

    return (
      <div key={node.id}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectFolder(node.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectFolder(node.id);
            }
          }}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={`group flex items-center justify-between gap-1.5 pr-2 py-1.5 rounded-lg text-left text-xs cursor-pointer transition-colors ${
            isSelected
              ? 'bg-blue-50 text-blue-800 font-semibold'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title={node.name}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleExpand(node.id, e)}
                aria-label={isExpanded ? 'Contraer carpeta' : 'Expandir carpeta'}
                className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 shrink-0"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4.5 shrink-0" />
            )}

            {isExpanded || isSelected ? (
              <FolderOpen
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSelected ? 'text-blue-600' : 'text-blue-500'
                }`}
              />
            ) : (
              <Folder className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 shrink-0" />
            )}

            <span className="truncate">{node.name}</span>
          </div>

          {metrics && metrics.requiredCount > 0 && (
            <span
              className={`font-mono tabular-nums text-[11px] shrink-0 ${lightMeta.textClass}`}
              title={`Validación: ${metrics.validationPercentage ?? 0}%`}
            >
              {Math.round(metrics.validationPercentage ?? 0)}%
            </span>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div>{node.subfolders.map((sub) => renderNode(sub, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <aside className="w-72 shrink-0 border-r border-slate-200 bg-white flex flex-col h-full overflow-hidden">
      <div className="p-3 border-b border-slate-200 space-y-2">
        {/* Google Drive-style "+ Nuevo" Button */}
        {canUpload && (
          <div ref={newMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setNewMenuOpen((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 shadow-xs hover:bg-slate-50 hover:border-blue-300 text-sm font-semibold text-slate-900 transition-all"
            >
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Nuevo</span>
            </button>

            {newMenuOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setNewMenuOpen(false);
                    onTriggerNewFolder();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors"
                >
                  <FolderPlus className="w-4 h-4 text-slate-500" />
                  <span>Nueva carpeta</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setNewMenuOpen(false);
                    onTriggerUploadFiles();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors"
                >
                  <FileUp className="w-4 h-4 text-blue-600" />
                  <span>Subir archivos</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewMenuOpen(false);
                    onTriggerUploadDirectory();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors"
                >
                  <FolderUp className="w-4 h-4 text-blue-600" />
                  <span>Subir carpeta</span>
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onSelectDashboard}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === 'dashboard'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          <span className="truncate">Dashboard Ejecutivo</span>
        </button>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={onSelectBaseline}
            className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              viewMode === 'baseline'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="truncate">Línea Base</span>
          </button>
          <button
            type="button"
            onClick={onSelectAudit}
            className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              viewMode === 'audit'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="truncate">Auditoría</span>
          </button>
        </div>
      </div>

      <div className="px-3 pt-3 pb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">
          Estructura documental
        </span>
        {rootFolder && (
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {(metricsByFolderId[rootFolder.id]?.totalSubfolders || 0) + 1} carpetas
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {rootFolder ? (
          renderNode(rootFolder, 0)
        ) : (
          <div className="px-3 py-6 text-xs text-slate-400">
            Cargando estructura documental...
          </div>
        )}
      </div>
    </aside>
  );
}
