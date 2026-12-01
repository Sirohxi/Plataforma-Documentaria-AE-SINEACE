import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Folder,
  History,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { ROLE_LABELS } from '../data/institutionalBaseline';
import {
  DriveFolderNode,
  FolderBaseline,
  RepositorySettings,
  UserRole,
  ValidationRecord,
} from '../types/documentHub';
import { formatDateTime } from '../utils/metrics';
import { DocumentStatusLabel } from './FileTypeIcon';

interface BaselineMatrixViewProps {
  allFolders: DriveFolderNode[];
  baselines: Record<string, FolderBaseline>;
  userRole: UserRole;
  onSaveBaseline: (
    folder: DriveFolderNode,
    requiredCount: number,
    responsibleName: string
  ) => Promise<void>;
  onApplySuggestedBatch: () => Promise<number>;
}

export function BaselineMatrixView({
  allFolders,
  baselines,
  userRole,
  onSaveBaseline,
  onApplySuggestedBatch,
}: BaselineMatrixViewProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftCount, setDraftCount] = useState<number>(0);
  const [draftRespName, setDraftRespName] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);

  const isAdmin = userRole === 'administrador';

  const leafOrSelectableFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFolders
      .filter((f) => f.parentId !== null)
      .filter((f) => {
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.pathString.toLowerCase().includes(q)
        );
      });
  }, [allFolders, search]);

  const startEdit = (folder: DriveFolderNode) => {
    const base = baselines[folder.id];
    setEditingId(folder.id);
    setDraftCount(base?.requiredCount ?? 0);
    setDraftRespName(base?.responsibleName ?? '');
  };

  const handleSave = async (folder: DriveFolderNode) => {
    setSavingId(folder.id);
    try {
      await onSaveBaseline(folder, draftCount, draftRespName);
      setEditingId(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleBatch = async () => {
    setSavingId('BATCH');
    setBatchStatus(null);
    try {
      const count = await onApplySuggestedBatch();
      setBatchStatus(
        `Línea base sugerida aplicada a ${count} subcarpetas finales (01-P: 2, 02-H: 3, 03-V: 2, 04-A: 1).`
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Matriz de Documentos Requeridos (Línea Base)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Define cuántos documentos son exigibles por carpeta para calcular el avance real de carga y validación.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={savingId === 'BATCH'}
            onClick={handleBatch}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {savingId === 'BATCH'
              ? 'Aplicando línea base...'
              : 'Inicializar línea base sugerida PHVA'}
          </button>
        )}
      </div>

      {batchStatus && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
          {batchStatus}
        </div>
      )}

      {!isAdmin && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
          Vista de solo lectura. Cambia el perfil operativo a <span className="font-semibold">Administrador</span> en la barra superior para modificar la matriz de documentos requeridos.
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar carpeta o ruta para configurar..."
            className="w-full sm:w-80 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {leafOrSelectableFolders.length} carpetas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Carpeta / Subcarpeta</th>
                <th className="py-2.5 px-3">Dimensión</th>
                <th className="py-2.5 px-3 text-right">Cargados</th>
                <th className="py-2.5 px-3 text-right">Requeridos (Línea Base)</th>
                <th className="py-2.5 px-3">Responsable</th>
                {isAdmin && <th className="py-2.5 px-4 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {leafOrSelectableFolders.slice(0, 260).map((folder) => {
                const base = baselines[folder.id];
                const isEditing = editingId === folder.id;
                return (
                  <tr key={folder.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 max-w-sm">
                      <div className="flex items-center gap-2 font-medium text-slate-900 truncate">
                        <Folder className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {folder.pathString}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">
                      {folder.dimension}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {folder.files.length}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={draftCount}
                          onChange={(e) => setDraftCount(Number(e.target.value) || 0)}
                          className="w-20 px-2 py-1 text-right text-xs border border-blue-400 rounded-md bg-white"
                        />
                      ) : (
                        <span className={base?.requiredCount ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                          {base?.requiredCount ?? 0}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {isEditing ? (
                        <input
                          type="text"
                          value={draftRespName}
                          onChange={(e) => setDraftRespName(e.target.value)}
                          placeholder="Responsable..."
                          className="px-2 py-1 text-xs border border-blue-400 rounded-md bg-white max-w-[180px]"
                        />
                      ) : (
                        <span className="text-slate-600">
                          {base?.responsibleName || 'Sin asignar'}
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingId === folder.id}
                              onClick={() => handleSave(folder)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                            >
                              <Check className="w-3 h-3" />
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(folder)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            Editar
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface AuditAndRolesViewProps {
  settings: RepositorySettings;
  validationHistory: ValidationRecord[];
  userRole: UserRole;
  operatorName: string;
  onChangeRole: (role: UserRole) => void;
  onChangeOperatorName: (name: string) => void;
  onSaveSettings: (rootFolderId: string, repoName: string) => Promise<void>;
}

export function AuditAndRolesView({
  settings,
  validationHistory,
  userRole,
  operatorName,
  onChangeRole,
  onChangeOperatorName,
  onSaveSettings,
}: AuditAndRolesViewProps) {
  const isAdmin = userRole === 'administrador';
  const [nameInput, setNameInput] = useState(settings.repositoryName);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return validationHistory;
    return validationHistory.filter(
      (h) =>
        h.fileName.toLowerCase().includes(q) ||
        h.folderPath.toLowerCase().includes(q) ||
        h.reviewerName.toLowerCase().includes(q)
    );
  }, [validationHistory, historySearch]);

  const handleSaveRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      await onSaveSettings(settings.rootFolderId, nameInput.trim());
      setSettingsMsg('Nombre del repositorio actualizado.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Documento', 'Carpeta', 'Revisor', 'Fecha y hora', 'Resultado', 'Versión', 'Observaciones'];
    const rows = filteredHistory.map((r) => [
      r.fileName,
      r.folderPath,
      r.reviewerName,
      formatDateTime(r.reviewedAt),
      r.resultStatus,
      r.documentVersion,
      r.observations.replace(/\r?\n/g, ' '),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trazabilidad_validaciones_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          Auditoría, Trazabilidad y Perfil Operativo
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Registro histórico inmutable de validaciones y configuración del repositorio de acceso directo.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Repo Config */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Configuración del Repositorio
            </h2>
          </div>

          <form onSubmit={handleSaveRepo} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Nombre visible del repositorio
              </label>
              <input
                type="text"
                disabled={!isAdmin || savingSettings}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-900 disabled:opacity-70"
              />
            </div>

            {settingsMsg && (
              <p className="text-xs text-emerald-700">{settingsMsg}</p>
            )}

            {isAdmin && (
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
              >
                {savingSettings ? 'Guardando...' : 'Guardar configuración'}
              </button>
            )}
          </form>
        </div>

        {/* Active Role & Operator Profile */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Perfil Operativo Activo (Sin cuenta de correo)
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Nombre para registros de carga y auditoría
              </label>
              <input
                type="text"
                value={operatorName}
                onChange={(e) => onChangeOperatorName(e.target.value)}
                placeholder="Ej. Coordinación de Calidad"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Rol de trabajo en sesión
              </label>
              <select
                value={userRole}
                onChange={(e) => onChangeRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-900"
              >
                <option value="administrador">Administrador — Configuración integral, carga y validación</option>
                <option value="responsable">Responsable documental — Carga y actualización de archivos</option>
                <option value="revisor">Revisor — Evaluación de calidad y validación</option>
                <option value="consultor">Usuario consultor — Visualización y seguimiento</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {ROLE_LABELS[userRole]?.description}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Global Validation Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Historial de Validaciones ({filteredHistory.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Buscar documento, carpeta o revisor..."
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Documento</th>
                <th className="py-2.5 px-3">Carpeta de ubicación</th>
                <th className="py-2.5 px-3">Revisor</th>
                <th className="py-2.5 px-3">Fecha y hora</th>
                <th className="py-2.5 px-3">Resultado</th>
                <th className="py-2.5 px-3">Versión</th>
                <th className="py-2.5 px-4">Observaciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredHistory.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-4 font-medium text-slate-900 max-w-[220px] truncate">
                    {item.fileName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 max-w-[240px] truncate">
                    {item.folderPath}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                    {item.reviewerName}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatDateTime(item.reviewedAt)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <DocumentStatusLabel status={item.resultStatus} />
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                    {item.documentVersion.slice(0, 12)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">
                    {item.observations || '—'}
                  </td>
                </tr>
              ))}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    No existen registros históricos de validación todavía.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
