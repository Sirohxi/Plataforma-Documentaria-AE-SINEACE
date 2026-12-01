import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileWarning,
  Folder,
  FolderOpen,
  Layers,
  AlertOctagon,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AlertType,
  DocumentAlert,
  DriveFolderNode,
  FolderMetrics,
  GlobalDashboardMetrics,
} from '../types/documentHub';
import { formatDateShort } from '../utils/metrics';
import { getTrafficLightMeta, TrafficLightIndicator } from './TrafficLightBar';

interface ExecutiveDashboardProps {
  rootFolder: DriveFolderNode;
  metricsByFolderId: Record<string, FolderMetrics>;
  allFolders: DriveFolderNode[];
  globalMetrics: GlobalDashboardMetrics;
  alerts: DocumentAlert[];
  onOpenFolder: (folderId: string) => void;
  onOpenBaselineConfig: () => void;
}

export function ExecutiveDashboard({
  rootFolder,
  metricsByFolderId,
  allFolders,
  globalMetrics,
  alerts,
  onOpenFolder,
  onOpenBaselineConfig,
}: ExecutiveDashboardProps) {
  const [dimensionFilter, setDimensionFilter] = useState<string>('all');
  const [folderQuery, setFolderQuery] = useState<string>('');
  const [responsibleFilter, setResponsibleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<string>('all');
  const [alertFilter, setAlertFilter] = useState<AlertType | 'all'>('all');

  const topDimensions = useMemo(() => {
    return rootFolder.subfolders.map((sub) => metricsByFolderId[sub.id]).filter(Boolean);
  }, [rootFolder, metricsByFolderId]);

  const uniqueDimensions = useMemo(() => {
    const set = new Set<string>();
    allFolders.forEach((f) => {
      if (f.parentId !== null && f.dimension) set.add(f.dimension);
    });
    return Array.from(set);
  }, [allFolders]);

  const uniqueResponsibles = useMemo(() => {
    const set = new Set<string>();
    Object.values(metricsByFolderId).forEach((m) => {
      if (m.responsibleName && m.responsibleName !== 'Sin asignar') {
        set.add(m.responsibleName);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [metricsByFolderId]);

  const filteredTableRows = useMemo(() => {
    const now = Date.now();
    const q = folderQuery.trim().toLowerCase();

    return allFolders
      .filter((f) => f.parentId !== null)
      .map((f) => metricsByFolderId[f.id])
      .filter((m): m is FolderMetrics => {
        if (!m) return false;
        if (dimensionFilter !== 'all' && m.dimension !== dimensionFilter) return false;
        if (responsibleFilter !== 'all' && m.responsibleName !== responsibleFilter) return false;
        if (
          q &&
          !m.folderName.toLowerCase().includes(q) &&
          !m.folderPath.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (statusFilter === 'validado' && m.validatedCount === 0) return false;
        if (statusFilter === 'observado' && m.observedCount === 0) return false;
        if (statusFilter === 'pendiente_revision' && m.pendingReviewCount === 0) return false;
        if (statusFilter === 'pendiente_carga' && m.pendingLoadCount === 0) return false;
        if (statusFilter === 'sin_linea_base' && m.requiredCount > 0) return false;

        if (periodFilter !== 'all' && m.lastModifiedTime) {
          const ageDays = (now - new Date(m.lastModifiedTime).getTime()) / (1000 * 60 * 60 * 24);
          if (periodFilter === '7d' && ageDays > 7) return false;
          if (periodFilter === '30d' && ageDays > 30) return false;
          if (periodFilter === '90d' && ageDays > 90) return false;
        }
        return true;
      });
  }, [
    allFolders,
    metricsByFolderId,
    dimensionFilter,
    responsibleFilter,
    folderQuery,
    statusFilter,
    periodFilter,
  ]);

  const tableTotals = useMemo(() => {
    // Only sum top-level items in filtered set or avoid double-counting when mixing depths:
    // If dimensionFilter === 'all' and no search query, sum the direct children of root; otherwise sum matching leaf folders.
    const isDefaultAll =
      dimensionFilter === 'all' &&
      !folderQuery.trim() &&
      responsibleFilter === 'all' &&
      statusFilter === 'all' &&
      periodFilter === 'all';

    if (isDefaultAll) {
      return {
        required: globalMetrics.totalRequired,
        loaded: globalMetrics.totalLoaded,
        validated: globalMetrics.totalValidated,
        observed: globalMetrics.totalObserved,
        loadPct: globalMetrics.globalLoadPercentage,
        valPct: globalMetrics.globalValidationPercentage,
      };
    }

    const rowIds = new Set(filteredTableRows.map((r) => r.folderId));
    // Sum only folders whose parent is NOT also in filteredTableRows to prevent double-counting
    const topMost = filteredTableRows.filter((r) => {
      const node = allFolders.find((f) => f.id === r.folderId);
      return !node?.parentId || !rowIds.has(node.parentId);
    });

    const required = topMost.reduce((acc, r) => acc + r.requiredCount, 0);
    const loaded = topMost.reduce((acc, r) => acc + r.loadedCount, 0);
    const validated = topMost.reduce((acc, r) => acc + r.validatedCount, 0);
    const observed = topMost.reduce((acc, r) => acc + r.observedCount, 0);
    return {
      required,
      loaded,
      validated,
      observed,
      loadPct: required > 0 ? Math.round(((loaded / required) * 100) * 10) / 10 : null,
      valPct: required > 0 ? Math.round(((validated / required) * 100) * 10) / 10 : null,
    };
  }, [
    filteredTableRows,
    allFolders,
    dimensionFilter,
    folderQuery,
    responsibleFilter,
    statusFilter,
    periodFilter,
    globalMetrics,
  ]);

  const filteredAlerts = useMemo(() => {
    if (alertFilter === 'all') return alerts;
    return alerts.filter((a) => a.type === alertFilter);
  }, [alerts, alertFilter]);

  // Donut Chart Calculations
  const donutSegments = useMemo(() => {
    const validados = globalMetrics.totalValidated;
    const enRevision = globalMetrics.totalInReview;
    const observados = globalMetrics.totalObserved;
    const pendRevision = Math.max(0, globalMetrics.totalPendingReview - enRevision);
    const pendCarga = globalMetrics.totalPendingLoad;
    const total = validados + enRevision + observados + pendRevision + pendCarga;

    const items = [
      { key: 'Validados', count: validados, color: '#16A34A' },
      { key: 'En revisión', count: enRevision, color: '#2563EB' },
      { key: 'Cargados (pend. rev.)', count: pendRevision, color: '#D97706' },
      { key: 'Observados', count: observados, color: '#DC2626' },
      { key: 'Pendientes de carga', count: pendCarga, color: '#CBD5E1' },
    ];

    let cumulative = 0;
    const radius = 52;
    const circumference = 2 * Math.PI * radius;

    return {
      total,
      circumference,
      radius,
      slices: items.map((item) => {
        const fraction = total > 0 ? item.count / total : 0;
        const dashLength = fraction * circumference;
        const offset = -cumulative * circumference;
        cumulative += fraction;
        return { ...item, fraction, dashLength, offset };
      }),
    };
  }, [globalMetrics]);

  const loadLightMeta = getTrafficLightMeta(globalMetrics.globalLoadTrafficLight);
  const valLightMeta = getTrafficLightMeta(globalMetrics.globalValidationTrafficLight);
  const LoadIcon = loadLightMeta.Icon;
  const ValIcon = valLightMeta.Icon;

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Dashboard Ejecutivo de Control Documental
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Seguimiento independiente de disponibilidad en Google Drive y validación de calidad en{' '}
            <span className="font-medium text-slate-800">{rootFolder.name}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenBaselineConfig}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            Matriz de Línea Base
          </button>
          <button
            type="button"
            onClick={() => onOpenFolder(rootFolder.id)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Explorar Carpeta Principal
          </button>
        </div>
      </div>

      {/* Missing baseline notice */}
      {globalMetrics.totalRequired === 0 && (
        <div className="bg-white border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Sin línea base de documentos requeridos definida
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Los porcentajes de avance se muestran como &ldquo;Sin línea base&rdquo; hasta que un Administrador configure los documentos requeridos por carpeta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBaselineConfig}
            className="px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Configurar línea base ahora
          </button>
        </div>
      )}

      {/* A. 7 General KPI Indicators */}
      <section aria-label="Indicadores generales">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            {
              label: 'Carpetas y subcarpetas',
              value: globalMetrics.totalFoldersAndSubfolders,
              sub: 'Niveles reales en Drive',
              color: 'text-slate-900',
            },
            {
              label: 'Docs. requeridos',
              value: globalMetrics.totalRequired,
              sub: globalMetrics.totalRequired > 0 ? 'Línea base activa' : 'Sin línea base',
              color: 'text-slate-900',
            },
            {
              label: 'Docs. cargados',
              value: globalMetrics.totalLoaded,
              sub: 'Evidencia en Drive',
              color: 'text-blue-700',
            },
            {
              label: 'Docs. validados',
              value: globalMetrics.totalValidated,
              sub: '7 criterios aprobados',
              color: 'text-emerald-700',
            },
            {
              label: 'Docs. observados',
              value: globalMetrics.totalObserved,
              sub: 'Con deficiencias',
              color: 'text-red-700',
            },
            {
              label: 'Pendientes de carga',
              value: globalMetrics.totalPendingLoad,
              sub: 'Faltantes en Drive',
              color: 'text-slate-700',
            },
            {
              label: 'Pendientes de revisión',
              value: globalMetrics.totalPendingReview,
              sub: 'Por evaluar calidad',
              color: 'text-amber-700',
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between"
            >
              <span className="text-xs font-medium text-slate-500 leading-snug">
                {kpi.label}
              </span>
              <div className="mt-2">
                <span className={`text-2xl font-bold font-mono tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">{kpi.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* B. Two Independent Percentages + Semáforo */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Avance de Carga Documental
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                (Documentos cargados / Documentos requeridos) × 100
              </p>
            </div>
            <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${loadLightMeta.textClass}`}>
              <LoadIcon className="w-4 h-4 shrink-0" />
              <span>{loadLightMeta.label}</span>
            </div>
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-3">
            <span className={`text-3xl font-bold font-mono tabular-nums ${loadLightMeta.textClass}`}>
              {globalMetrics.globalLoadPercentage !== null
                ? `${globalMetrics.globalLoadPercentage.toFixed(1).replace(/\.0$/, '')}%`
                : 'Sin línea base'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {globalMetrics.totalLoaded} de {globalMetrics.totalRequired} documentos
            </span>
          </div>

          <div className="mt-3 h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${loadLightMeta.barClass}`}
              style={{
                width: `${Math.min(100, Math.max(0, globalMetrics.globalLoadPercentage ?? 0))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Avance de Validación Documental
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                (Documentos validados / Documentos requeridos) × 100 · Excluye cargados sin revisión y observados
              </p>
            </div>
            <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${valLightMeta.textClass}`}>
              <ValIcon className="w-4 h-4 shrink-0" />
              <span>{valLightMeta.label}</span>
            </div>
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-3">
            <span className={`text-3xl font-bold font-mono tabular-nums ${valLightMeta.textClass}`}>
              {globalMetrics.globalValidationPercentage !== null
                ? `${globalMetrics.globalValidationPercentage.toFixed(1).replace(/\.0$/, '')}%`
                : 'Sin línea base'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {globalMetrics.totalValidated} de {globalMetrics.totalRequired} validados
            </span>
          </div>

          <div className="mt-3 h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${valLightMeta.barClass}`}
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, globalMetrics.globalValidationPercentage ?? 0)
                )}%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* Semáforo Reference Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Semáforo de control:</span>
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
            Rojo: &lt; 40%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
            Naranja: 40% – 69%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            Amarillo: 70% – 89%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Verde: 90% – 100%
          </span>
        </div>
      </div>

      {/* C. Bar Chart & Donut Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Bar Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Comparativa por Dimensión / Carpeta Principal
              </h2>
              <p className="text-xs text-slate-500">
                Porcentaje de carga frente a porcentaje de validación aprobada
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
                Carga %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                Validación %
              </span>
            </div>
          </div>

          {topDimensions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No hay subcarpetas en el nivel principal todavía.
            </div>
          ) : (
            <div className="space-y-4">
              {topDimensions.map((dim) => {
                const loadW = Math.min(100, dim.loadPercentage ?? 0);
                const valW = Math.min(100, dim.validationPercentage ?? 0);
                return (
                  <div
                    key={dim.folderId}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenFolder(dim.folderId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenFolder(dim.folderId);
                      }
                    }}
                    className="group cursor-pointer rounded-lg p-2 -mx-2 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                      <span className="font-semibold text-slate-800 group-hover:text-blue-700 truncate flex items-center gap-1.5">
                        <Folder className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        {dim.folderName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {dim.requiredCount > 0
                          ? `${dim.loadedCount} carg. · ${dim.validatedCount} val. / ${dim.requiredCount} req.`
                          : `${dim.loadedCount} carg. · Sin línea base`}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all duration-300"
                            style={{ width: `${loadW}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono tabular-nums text-[11px] text-slate-700">
                          {dim.loadPercentage !== null ? `${dim.loadPercentage}%` : '—'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${valW}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono tabular-nums text-[11px] text-emerald-700 font-medium">
                          {dim.validationPercentage !== null ? `${dim.validationPercentage}%` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Donut Ring Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Distribución por Estado Documental
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clasificación de evidencias y brecha de carga
            </p>
          </div>

          <div className="my-4 flex items-center justify-center">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
                <circle
                  cx="66"
                  cy="66"
                  r={donutSegments.radius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="16"
                />
                {donutSegments.total > 0 &&
                  donutSegments.slices.map((slice) =>
                    slice.count > 0 ? (
                      <circle
                        key={slice.key}
                        cx="66"
                        cy="66"
                        r={donutSegments.radius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth="16"
                        strokeDasharray={`${slice.dashLength} ${donutSegments.circumference}`}
                        strokeDashoffset={slice.offset}
                      />
                    ) : null
                  )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                  {globalMetrics.totalLoaded}
                </span>
                <span className="text-[11px] text-slate-500">En Drive</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {donutSegments.slices.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.key}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {s.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* D. Comparative Table by Dimension, Folder, Subfolder */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Seguimiento por Dimensión, Carpeta y Subcarpeta
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Haz clic en cualquier fila para navegar directamente a su ubicación en el explorador
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {filteredTableRows.length} carpetas mostradas
            </span>
          </div>

          {/* 5 Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              value={dimensionFilter}
              onChange={(e) => setDimensionFilter(e.target.value)}
              aria-label="Filtrar por dimensión"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todas las dimensiones</option>
              {uniqueDimensions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={folderQuery}
              onChange={(e) => setFolderQuery(e.target.value)}
              placeholder="Filtrar carpeta o subcarpeta..."
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <select
              value={responsibleFilter}
              onChange={(e) => setResponsibleFilter(e.target.value)}
              aria-label="Filtrar por responsable"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todos los responsables</option>
              {uniqueResponsibles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filtrar por estado documental"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Todos los estados</option>
              <option value="validado">Con documentos validados</option>
              <option value="observado">Con observaciones</option>
              <option value="pendiente_revision">Pendientes de revisión</option>
              <option value="pendiente_carga">Pendientes de carga</option>
              <option value="sin_linea_base">Sin línea base</option>
            </select>

            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              aria-label="Filtrar por periodo de actualización"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Cualquier periodo</option>
              <option value="7d">Últimos 7 días</option>
              <option value="30d">Últimos 30 días</option>
              <option value="90d">Últimos 90 días</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Carpeta / Subcarpeta</th>
                <th className="py-2.5 px-3">Responsable</th>
                <th className="py-2.5 px-3 text-right">Requeridos</th>
                <th className="py-2.5 px-3 text-right">Cargados</th>
                <th className="py-2.5 px-3 text-right">Validados</th>
                <th className="py-2.5 px-3 text-right">Observados</th>
                <th className="py-2.5 px-3 text-right">Avance carga</th>
                <th className="py-2.5 px-3 text-right">Avance validación</th>
                <th className="py-2.5 px-4 text-right">Últ. modif.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTableRows.slice(0, 80).map((row) => (
                <tr
                  key={row.folderId}
                  onClick={() => onOpenFolder(row.folderId)}
                  className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 max-w-xs">
                    <div className="flex items-center gap-2 font-medium text-slate-900 truncate">
                      <Folder className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{row.folderName}</span>
                      <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {row.folderPath}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {row.responsibleName}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {row.requiredCount}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                    {row.loadedCount}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                    {row.validatedCount}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                    {row.observedCount}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex justify-end">
                      <TrafficLightIndicator
                        level={row.loadTrafficLight}
                        percentage={row.loadPercentage}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex justify-end">
                      <TrafficLightIndicator
                        level={row.validationTrafficLight}
                        percentage={row.validationPercentage}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatDateShort(row.lastModifiedTime)}
                  </td>
                </tr>
              ))}
              {filteredTableRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-500">
                    No se encontraron carpetas que coincidan con los filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
            {filteredTableRows.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                  <td className="py-2.5 px-4" colSpan={2}>
                    TOTAL CONSOLIDADO
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {tableTotals.required}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {tableTotals.loaded}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {tableTotals.validated}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                    {tableTotals.observed}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {tableTotals.loadPct !== null ? `${tableTotals.loadPct}%` : 'Sin línea base'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {tableTotals.valPct !== null ? `${tableTotals.valPct}%` : 'Sin línea base'}
                  </td>
                  <td className="py-2.5 px-4" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* E. Automatic Alerts & Follow-up */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Alertas y Seguimiento Automático
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Detección de brechas, documentos observados, archivos reemplazados y carpetas sin carga
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'all', label: `Todas (${alerts.length})` },
              { id: 'observed_doc', label: 'Observados' },
              { id: 'replaced_after_validation', label: 'Reemplazados' },
              { id: 'pending_review', label: 'Pend. revisión' },
              { id: 'empty_folder', label: 'Carpetas vacías' },
              { id: 'low_progress', label: 'Avance <40%' },
              { id: 'outdated_doc', label: 'Desactualizados' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAlertFilter(tab.id as AlertType | 'all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  alertFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {filteredAlerts.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-2 text-slate-500">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <span className="text-xs font-medium text-slate-700">
                No hay alertas activas en esta categoría.
              </span>
            </div>
          ) : (
            filteredAlerts.slice(0, 60).map((alert) => {
              const Icon =
                alert.type === 'observed_doc' || alert.type === 'replaced_after_validation'
                  ? AlertOctagon
                  : alert.type === 'pending_review'
                  ? Clock
                  : alert.type === 'empty_folder'
                  ? Layers
                  : FileWarning;

              const iconColor =
                alert.severity === 'alta'
                  ? 'text-red-600'
                  : alert.severity === 'media'
                  ? 'text-amber-600'
                  : 'text-slate-500';

              return (
                <div
                  key={alert.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenFolder(alert.folderId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenFolder(alert.folderId);
                    }
                  }}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {alert.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {alert.description} · <span className="text-slate-400">{alert.folderPath}</span>
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-blue-600 shrink-0 whitespace-nowrap">
                    Ir a carpeta
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
