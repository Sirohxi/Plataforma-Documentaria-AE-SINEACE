import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Folder,
  FolderKanban,
  HelpCircle,
  Home,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AuditAndRolesView,
  BaselineMatrixView,
} from './components/BaselineAndAdminView';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { FileTypeIcon } from './components/FileTypeIcon';
import { FolderInfoPanel } from './components/FolderInfoPanel';
import { FolderTreeSidebar } from './components/FolderTreeSidebar';
import {
  HelpModal,
  NewFolderModal,
  QuickBaselineModal,
} from './components/HelpAndBaselineModals';
import { QualityEvaluationModal } from './components/QualityEvaluationModal';
import { UploadQueueToast } from './components/UploadQueueToast';
import { VisualExplorer } from './components/VisualExplorer';
import {
  DEFAULT_REPOSITORY_NAME,
  DEFAULT_ROOT_FOLDER_ID,
  WORKSPACE_ID,
} from './data/institutionalBaseline';
import { testFirestoreConnection } from './services/firebase';
import {
  applySuggestedBaselinesBatch,
  buildFolderTreeFromRecords,
  createSubfolder,
  deleteDocumentAndControl,
  ensureInitialFoldersSeeded,
  saveDocumentEvaluation,
  saveFolderBaseline,
  saveRepositorySettings,
  subscribeToDocumentControls,
  subscribeToFiles,
  subscribeToFolderBaselines,
  subscribeToFolders,
  subscribeToRepositorySettings,
  subscribeToValidationHistory,
  uploadEntriesBatch,
  uploadSingleDocument,
} from './services/firestoreSync';
import {
  AppViewMode,
  DocumentControl,
  DriveFileItem,
  DriveFolderNode,
  FileCategory,
  FileItemRecord,
  FolderBaseline,
  FolderNodeRecord,
  RepositorySettings,
  UploadTaskItem,
  UserRole,
  ValidationRecord,
} from './types/documentHub';
import {
  DroppedFileEntry,
  extractDirectoryInputEntries,
} from './utils/dragDrop';
import {
  buildBreadcrumbChain,
  buildFolderMap,
  computeTreeMetrics,
} from './utils/metrics';

const VALID_ROLES: UserRole[] = [
  'administrador',
  'responsable',
  'revisor',
  'consultor',
];

function getInitialRole(): UserRole {
  try {
    const saved = localStorage.getItem('dochub_role');
    if (saved && VALID_ROLES.includes(saved as UserRole)) {
      return saved as UserRole;
    }
  } catch {
    // ignore storage access issues
  }
  return 'administrador';
}

function getInitialOperatorName(): string {
  try {
    const saved = localStorage.getItem('dochub_operator');
    if (saved && saved.trim()) {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return 'Equipo Documental';
}

function DocumentHubApp() {
  // Active Open-Workspace Role & Operator Profile (Zero Email Login)
  const [userRole, setUserRole] = useState<UserRole>(getInitialRole);
  const [operatorName, setOperatorName] = useState<string>(getInitialOperatorName);

  // Firestore Workspace State
  const [folderRecords, setFolderRecords] = useState<FolderNodeRecord[]>([]);
  const [fileRecords, setFileRecords] = useState<FileItemRecord[]>([]);
  const [settings, setSettings] = useState<RepositorySettings>({
    rootFolderId: DEFAULT_ROOT_FOLDER_ID,
    repositoryName: DEFAULT_REPOSITORY_NAME,
    workspaceId: WORKSPACE_ID,
    updatedBy: 'Sistema',
  });
  const [baselines, setBaselines] = useState<Record<string, FolderBaseline>>({});
  const [controls, setControls] = useState<Record<string, DocumentControl>>({});
  const [validationHistory, setValidationHistory] = useState<ValidationRecord[]>([]);

  const [initializing, setInitializing] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Navigation & History Stack
  const [viewMode, setViewMode] = useState<AppViewMode>('dashboard');
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [showInfoPanel, setShowInfoPanel] = useState(true);

  // Search State
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchExtFilter, setSearchExtFilter] = useState<FileCategory>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Drive-style Upload Queue & Hidden File/Directory Pickers
  const [uploadTasks, setUploadTasks] = useState<UploadTaskItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetFolderRef = useRef<DriveFolderNode | null>(null);

  // Modals State
  const [evaluatingTarget, setEvaluatingTarget] = useState<{
    file: DriveFileItem;
    folder: DriveFolderNode;
  } | null>(null);
  const [previewFile, setPreviewFile] = useState<DriveFileItem | null>(null);
  const [baselineEditFolder, setBaselineEditFolder] = useState<DriveFolderNode | null>(null);
  const [newFolderParent, setNewFolderParent] = useState<DriveFolderNode | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const handleChangeRole = (role: UserRole) => {
    setUserRole(role);
    try {
      localStorage.setItem('dochub_role', role);
    } catch {
      // ignore
    }
  };

  const handleChangeOperatorName = (name: string) => {
    setOperatorName(name);
    try {
      localStorage.setItem('dochub_operator', name);
    } catch {
      // ignore
    }
  };

  const initializeWorkspace = useCallback(async () => {
    setSyncError(null);
    try {
      await testFirestoreConnection();
      await ensureInitialFoldersSeeded();
    } catch (err) {
      console.error('Error initializing workspace:', err);
      setSyncError(
        err instanceof Error
          ? err.message
          : 'No se pudo inicializar el repositorio documental.'
      );
    } finally {
      setInitializing(false);
    }
  }, []);

  // Immediate open-access initialization & real-time Firestore subscriptions
  useEffect(() => {
    let unsubs: (() => void)[] = [];

    initializeWorkspace().then(() => {
      unsubs = [
        subscribeToFolders(setFolderRecords),
        subscribeToFiles(setFileRecords),
        subscribeToRepositorySettings(setSettings),
        subscribeToFolderBaselines(setBaselines),
        subscribeToDocumentControls(setControls),
        subscribeToValidationHistory(setValidationHistory),
      ];
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [initializeWorkspace]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Reconstruct full hierarchical folder tree from Firestore collections
  const rootFolder = useMemo(
    () => buildFolderTreeFromRecords(folderRecords, fileRecords),
    [folderRecords, fileRecords]
  );

  const folderMap = useMemo(
    () => (rootFolder ? buildFolderMap(rootFolder) : {}),
    [rootFolder]
  );

  // Ensure history stack starts on rootFolder once tree loads
  useEffect(() => {
    if (rootFolder && historyStack.length === 0) {
      setHistoryStack([rootFolder.id]);
      setHistoryIndex(0);
    }
  }, [rootFolder, historyStack.length]);

  const computed = useMemo(() => {
    if (!rootFolder) return null;
    return computeTreeMetrics(rootFolder, baselines, controls);
  }, [rootFolder, baselines, controls]);

  const currentFolderId =
    historyIndex >= 0 && historyStack[historyIndex]
      ? historyStack[historyIndex]
      : rootFolder?.id || null;

  const currentFolder = currentFolderId
    ? folderMap[currentFolderId] || rootFolder
    : rootFolder;

  const breadcrumbs = useMemo(() => {
    if (!currentFolder) return [];
    return buildBreadcrumbChain(currentFolder.id, folderMap);
  }, [currentFolder, folderMap]);

  // Navigation Handlers
  const navigateToFolder = useCallback(
    (folderId: string) => {
      setViewMode('explorer');
      setSearchOpen(false);
      setHistoryStack((prev) => {
        if (prev[historyIndex] === folderId) return prev;
        const truncated = prev.slice(0, historyIndex + 1);
        const next = [...truncated, folderId];
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex]
  );

  const canGoBack = viewMode === 'explorer' && historyIndex > 0;
  const canGoForward = viewMode === 'explorer' && historyIndex < historyStack.length - 1;

  const handleBack = () => {
    if (viewMode !== 'explorer') {
      setViewMode('explorer');
      return;
    }
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
    }
  };

  const handleForward = () => {
    if (viewMode === 'explorer' && historyIndex < historyStack.length - 1) {
      setHistoryIndex((i) => i + 1);
    }
  };

  const handleGoHome = () => {
    setViewMode('dashboard');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await initializeWorkspace();
    } finally {
      setRefreshing(false);
    }
  };

  // Global Smart Search Results
  const searchResults = useMemo(() => {
    if (!computed) return { folders: [], files: [] };
    const q = globalQuery.trim().toLowerCase();
    if (!q && searchExtFilter === 'all') return { folders: [], files: [] };

    const matchingFolders =
      searchExtFilter === 'all' || searchExtFilter === 'folder'
        ? computed.allFolders
            .filter(
              (f) =>
                !q ||
                f.name.toLowerCase().includes(q) ||
                f.pathString.toLowerCase().includes(q)
            )
            .slice(0, 12)
        : [];

    const matchingFiles =
      searchExtFilter === 'folder'
        ? []
        : computed.allFilesWithFolder
            .filter(({ file, folder }) => {
              if (searchExtFilter !== 'all' && file.category !== searchExtFilter) {
                return false;
              }
              if (!q) return true;
              return (
                file.name.toLowerCase().includes(q) ||
                file.extension.toLowerCase().includes(q) ||
                folder.pathString.toLowerCase().includes(q)
              );
            })
            .slice(0, 20);

    return { folders: matchingFolders, files: matchingFiles };
  }, [computed, globalQuery, searchExtFilter]);

  // Google Drive-style Batch Upload Handler (Drag & Drop or Picker)
  const handleDropEntries = useCallback(
    async (targetFolder: DriveFolderNode, entries: DroppedFileEntry[]) => {
      if (entries.length === 0) return;
      const canUpload = userRole === 'administrador' || userRole === 'responsable';
      if (!canUpload) return;

      const batchStamp = Date.now();
      const newTasks: UploadTaskItem[] = entries.map((entry, idx) => ({
        id: `task_${batchStamp}_${idx}`,
        name: entry.file.name,
        relativePath:
          entry.folderSegments.length > 0
            ? `${targetFolder.name} / ${entry.folderSegments.join(' / ')}`
            : targetFolder.name,
        status: 'pending',
      }));

      setUploadTasks((prev) => {
        const active = prev.filter(
          (t) => t.status === 'pending' || t.status === 'uploading'
        );
        return [...active, ...newTasks];
      });

      await uploadEntriesBatch({
        targetFolder,
        entries,
        operatorName,
        taskIds: newTasks.map((t) => t.id),
        onTaskUpdate: (taskId, status, error) => {
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status, error } : t))
          );
        },
      });
    },
    [operatorName, userRole]
  );

  const handleTriggerNewFolder = (folder?: DriveFolderNode) => {
    const target = folder || currentFolder || rootFolder;
    if (target) setNewFolderParent(target);
  };

  const handleTriggerUploadFiles = (folder?: DriveFolderNode) => {
    const target = folder || currentFolder || rootFolder;
    if (!target) return;
    uploadTargetFolderRef.current = target;
    fileInputRef.current?.click();
  };

  const handleTriggerUploadDirectory = (folder?: DriveFolderNode) => {
    const target = folder || currentFolder || rootFolder;
    if (!target) return;
    uploadTargetFolderRef.current = target;
    dirInputRef.current?.click();
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const target = uploadTargetFolderRef.current || currentFolder || rootFolder;
    if (!files || files.length === 0 || !target) {
      e.target.value = '';
      return;
    }
    const entries: DroppedFileEntry[] = Array.from(files).map((file) => ({
      file,
      folderSegments: [],
    }));
    e.target.value = '';
    if (viewMode !== 'explorer') {
      navigateToFolder(target.id);
    }
    await handleDropEntries(target, entries);
  };

  const handleDirInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const target = uploadTargetFolderRef.current || currentFolder || rootFolder;
    if (!files || files.length === 0 || !target) {
      e.target.value = '';
      return;
    }
    const entries = extractDirectoryInputEntries(files);
    e.target.value = '';
    if (viewMode !== 'explorer') {
      navigateToFolder(target.id);
    }
    await handleDropEntries(target, entries);
  };

  const handleReplaceFile = async (
    folder: DriveFolderNode,
    file: File,
    existingFile: DriveFileItem
  ) => {
    await uploadSingleDocument({
      folder,
      file,
      existingFile,
      operatorName,
    });
  };

  const handleDeleteFile = async (file: DriveFileItem) => {
    await deleteDocumentAndControl(file.id);
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* Hidden Global Pickers for Google Drive-style "+ Nuevo" Upload */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />
      <input
        ref={dirInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleDirInputChange}
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
      />

      {/* A. Top Bar */}
      <header className="h-16 shrink-0 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4 z-30">
        {/* Left: Brand + Repo Name + Navigation Buttons */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleGoHome}
            className="flex items-center gap-2.5 text-left shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
            title="Ir al inicio (Dashboard Ejecutivo)"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-bold text-slate-900 leading-tight whitespace-nowrap">
                Document Hub
              </div>
              <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                {settings.repositoryName}
              </div>
            </div>
          </button>

          <div className="h-6 w-px bg-slate-200 hidden md:block" />

          {/* History & Utility Toolbar */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleGoHome}
              title="Inicio"
              aria-label="Inicio"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === 'dashboard'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Home className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              title="Atrás"
              aria-label="Atrás"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleForward}
              disabled={!canGoForward}
              title="Adelante"
              aria-label="Adelante"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || initializing}
              title="Actualizar repositorio"
              aria-label="Actualizar"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  refreshing || initializing ? 'animate-spin text-blue-600' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              title="Ayuda y criterios de calidad"
              aria-label="Ayuda"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center: Global Smart Search */}
        <div ref={searchBoxRef} className="relative flex-1 max-w-xl">
          <div className="flex items-center bg-slate-100 focus-within:bg-white border border-transparent focus-within:border-blue-500 rounded-xl px-3 py-1.5 gap-2 transition-all">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Buscar carpetas, códigos (ej. RE.E01.01) o documentos..."
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => setGlobalQuery('')}
                aria-label="Limpiar búsqueda"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <select
              value={searchExtFilter}
              onChange={(e) => {
                setSearchExtFilter(e.target.value as FileCategory);
                setSearchOpen(true);
              }}
              aria-label="Filtrar búsqueda por extensión"
              className="text-[11px] bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none shrink-0"
            >
              <option value="all">Todo</option>
              <option value="folder">Carpetas</option>
              <option value="pdf">PDF</option>
              <option value="word">Word</option>
              <option value="excel">Excel</option>
              <option value="powerpoint">PPTX</option>
              <option value="image">Img</option>
            </select>
          </div>

          {searchOpen && (globalQuery.trim() !== '' || searchExtFilter !== 'all') && (
            <div className="absolute left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-[68vh] overflow-y-auto z-50 divide-y divide-slate-100">
              {searchResults.folders.length === 0 && searchResults.files.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No se encontraron carpetas ni documentos que coincidan.
                </div>
              ) : (
                <>
                  {searchResults.folders.length > 0 && (
                    <div className="p-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                        Carpetas ({searchResults.folders.length})
                      </div>
                      {searchResults.folders.map((folder) => (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => navigateToFolder(folder.id)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-50 flex items-center gap-2.5 transition-colors"
                        >
                          <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {folder.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {folder.pathString}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.files.length > 0 && (
                    <div className="p-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                        Documentos ({searchResults.files.length})
                      </div>
                      {searchResults.files.map(({ file, folder }) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => navigateToFolder(folder.id)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-50 flex items-center gap-2.5 transition-colors"
                        >
                          <FileTypeIcon category={file.category} className="w-4 h-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {folder.pathString} · {file.extension}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Mode Switcher + Active Role Switcher */}
        <div className="flex items-center gap-3 shrink-0">
          <nav className="hidden xl:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
              { id: 'explorer', label: 'Explorador', Icon: Folder },
              { id: 'baseline', label: 'Línea Base', Icon: SlidersHorizontal },
              { id: 'audit', label: 'Auditoría', Icon: ShieldCheck },
            ].map((tab) => {
              const Icon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id as AppViewMode)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex flex-col items-end text-right">
            <span className="text-xs font-semibold text-slate-900 truncate max-w-[140px]">
              {operatorName}
            </span>
            <select
              value={userRole}
              onChange={(e) => handleChangeRole(e.target.value as UserRole)}
              aria-label="Perfil operativo activo"
              title="Cambiar perfil operativo"
              className="text-[11px] text-slate-600 bg-transparent border-0 p-0 text-right cursor-pointer focus:outline-none hover:text-blue-700"
            >
              <option value="administrador">Administrador</option>
              <option value="responsable">Responsable documental</option>
              <option value="revisor">Revisor</option>
              <option value="consultor">Consultor</option>
            </select>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* B. Left Hierarchical Folder Tree + "+ Nuevo" */}
        <FolderTreeSidebar
          rootFolder={rootFolder}
          selectedFolderId={currentFolder?.id || null}
          viewMode={viewMode}
          userRole={userRole}
          metricsByFolderId={computed?.metricsByFolderId || {}}
          onSelectFolder={navigateToFolder}
          onSelectDashboard={handleGoHome}
          onSelectBaseline={() => setViewMode('baseline')}
          onSelectAudit={() => setViewMode('audit')}
          onTriggerNewFolder={() => handleTriggerNewFolder()}
          onTriggerUploadFiles={() => handleTriggerUploadFiles()}
          onTriggerUploadDirectory={() => handleTriggerUploadDirectory()}
        />

        {/* Center + Optional Right Info Panel */}
        <main className="flex-1 min-w-0 flex overflow-hidden">
          {syncError && !rootFolder && (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="bg-white border border-red-200 rounded-2xl p-6 max-w-lg w-full space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      No se pudo cargar el repositorio documental
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">{syncError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Reintentar carga
                </button>
              </div>
            </div>
          )}

          {!syncError && (initializing || !rootFolder || !computed) && (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center space-y-3 shadow-xs">
                <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
                <h2 className="text-sm font-bold text-slate-900">
                  Cargando estructura documental...
                </h2>
                <p className="text-xs text-slate-500">
                  Preparando carpetas, subcarpetas y registros de control sin inicio de sesión.
                </p>
              </div>
            </div>
          )}

          {rootFolder && computed && (
            <>
              {viewMode === 'dashboard' && (
                <div className="flex-1 overflow-y-auto">
                  <ExecutiveDashboard
                    rootFolder={rootFolder}
                    metricsByFolderId={computed.metricsByFolderId}
                    allFolders={computed.allFolders}
                    globalMetrics={computed.globalMetrics}
                    alerts={computed.alerts}
                    onOpenFolder={navigateToFolder}
                    onOpenBaselineConfig={() => setViewMode('baseline')}
                  />
                </div>
              )}

              {viewMode === 'explorer' && currentFolder && (
                <>
                  <VisualExplorer
                    currentFolder={currentFolder}
                    breadcrumbs={breadcrumbs}
                    metricsByFolderId={computed.metricsByFolderId}
                    controls={controls}
                    userRole={userRole}
                    showInfoPanel={showInfoPanel}
                    onToggleInfoPanel={() => setShowInfoPanel((v) => !v)}
                    onNavigateFolder={navigateToFolder}
                    onNavigateDashboard={handleGoHome}
                    onEvaluateFile={(file, folder) =>
                      setEvaluatingTarget({ file, folder })
                    }
                    onPreviewFile={(file) => setPreviewFile(file)}
                    onDropEntries={handleDropEntries}
                    onReplaceFile={handleReplaceFile}
                    onDeleteFile={handleDeleteFile}
                    onConfigureFolderBaseline={(folder) =>
                      setBaselineEditFolder(folder)
                    }
                    onTriggerNewFolder={handleTriggerNewFolder}
                    onTriggerUploadFiles={handleTriggerUploadFiles}
                    onTriggerUploadDirectory={handleTriggerUploadDirectory}
                  />
                  {showInfoPanel && (
                    <FolderInfoPanel
                      folder={currentFolder}
                      metrics={computed.metricsByFolderId[currentFolder.id]}
                      userRole={userRole}
                      onClose={() => setShowInfoPanel(false)}
                      onEditBaseline={(folder) => setBaselineEditFolder(folder)}
                    />
                  )}
                </>
              )}

              {viewMode === 'baseline' && (
                <div className="flex-1 overflow-y-auto">
                  <BaselineMatrixView
                    allFolders={computed.allFolders}
                    baselines={baselines}
                    userRole={userRole}
                    onSaveBaseline={(folder, reqCount, respName) =>
                      saveFolderBaseline(folder, reqCount, respName, operatorName)
                    }
                    onApplySuggestedBatch={() =>
                      applySuggestedBaselinesBatch(computed.allFolders, operatorName)
                    }
                  />
                </div>
              )}

              {viewMode === 'audit' && (
                <div className="flex-1 overflow-y-auto">
                  <AuditAndRolesView
                    settings={settings}
                    validationHistory={validationHistory}
                    userRole={userRole}
                    operatorName={operatorName}
                    onChangeRole={handleChangeRole}
                    onChangeOperatorName={handleChangeOperatorName}
                    onSaveSettings={(rootId, repoName) =>
                      saveRepositorySettings(rootId, repoName, operatorName)
                    }
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Google Drive-style Floating Bottom-Right Upload Progress Queue */}
      <UploadQueueToast
        tasks={uploadTasks}
        onClose={() => setUploadTasks([])}
      />

      {/* Modals */}
      {evaluatingTarget && (
        <QualityEvaluationModal
          file={evaluatingTarget.file}
          folder={evaluatingTarget.folder}
          controls={controls}
          history={validationHistory}
          userRole={userRole}
          onClose={() => setEvaluatingTarget(null)}
          onSaveEvaluation={({ status, criteria, observations }) =>
            saveDocumentEvaluation({
              file: evaluatingTarget.file,
              folder: evaluatingTarget.folder,
              status,
              criteria,
              observations,
              reviewerName: operatorName || 'Revisor',
            })
          }
        />
      )}

      {previewFile && (
        <DocumentPreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {baselineEditFolder && (
        <QuickBaselineModal
          folder={baselineEditFolder}
          existingBaseline={baselines[baselineEditFolder.id]}
          onClose={() => setBaselineEditFolder(null)}
          onSave={(folder, reqCount, respName) =>
            saveFolderBaseline(folder, reqCount, respName, operatorName)
          }
        />
      )}

      {newFolderParent && (
        <NewFolderModal
          parentFolder={newFolderParent}
          onClose={() => setNewFolderParent(null)}
          onCreate={async (folderName) => {
            const created = await createSubfolder(newFolderParent, folderName);
            navigateToFolder(created.id);
          }}
        />
      )}

      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DocumentHubApp />
    </ErrorBoundary>
  );
}
