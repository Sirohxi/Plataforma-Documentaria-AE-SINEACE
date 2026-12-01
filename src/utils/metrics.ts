import {
  DocumentAlert,
  DocumentControl,
  DocumentStatus,
  DriveFileItem,
  DriveFolderNode,
  FolderBaseline,
  FolderMetrics,
  GlobalDashboardMetrics,
  QualityCriteria,
  TrafficLightLevel,
} from '../types/documentHub';

export interface EffectiveFileState {
  status: DocumentStatus;
  replacedAfterValidation: boolean;
  isOutdated: boolean;
  control?: DocumentControl;
}

const OUTDATED_THRESHOLD_DAYS = 180;

export function isFileModifiedSinceValidation(
  file: DriveFileItem,
  control?: DocumentControl
): boolean {
  if (!control) return false;
  if (control.replacedAfterValidation) return true;
  if (control.status !== 'validado' && control.status !== 'observado' && control.status !== 'en_revision') {
    return false;
  }
  const currentVer = file.version || file.modifiedTime || '1';
  if (control.driveVersion && currentVer && control.driveVersion !== currentVer) {
    return true;
  }
  if (control.driveModifiedTime && file.modifiedTime && control.driveModifiedTime !== file.modifiedTime) {
    return true;
  }
  return false;
}

export function getEffectiveFileState(
  file: DriveFileItem,
  controls: Record<string, DocumentControl>,
  nowMs: number = Date.now()
): EffectiveFileState {
  const control = controls[file.id];
  const modifiedTimeMs = file.modifiedTime ? new Date(file.modifiedTime).getTime() : 0;
  const ageDays = modifiedTimeMs ? (nowMs - modifiedTimeMs) / (1000 * 60 * 60 * 24) : 0;
  const isOutdated = ageDays > OUTDATED_THRESHOLD_DAYS;

  if (!control) {
    return {
      status: 'cargado',
      replacedAfterValidation: false,
      isOutdated,
    };
  }

  const replaced = isFileModifiedSinceValidation(file, control);
  if (replaced) {
    return {
      status: 'cargado',
      replacedAfterValidation: true,
      isOutdated,
      control,
    };
  }

  return {
    status: control.status,
    replacedAfterValidation: false,
    isOutdated,
    control,
  };
}

export function getTrafficLight(percentage: number | null): TrafficLightLevel {
  if (percentage === null) return 'sin_linea_base';
  if (percentage >= 90) return 'verde';
  if (percentage >= 70) return 'amarillo';
  if (percentage >= 40) return 'naranja';
  return 'rojo';
}

export function evaluateCriteriaPass(criteria: QualityCriteria): {
  canValidate: boolean;
  hasNoCumple: boolean;
  allEvaluated: boolean;
} {
  const values = Object.values(criteria);
  const hasNoCumple = values.some((v) => v === 'no_cumple');
  const hasSinEvaluar = values.some((v) => v === 'sin_evaluar');
  const hasAtLeastOneCumple = values.some((v) => v === 'cumple');
  return {
    canValidate: !hasNoCumple && !hasSinEvaluar && hasAtLeastOneCumple,
    hasNoCumple,
    allEvaluated: !hasSinEvaluar,
  };
}

export function computeTreeMetrics(
  root: DriveFolderNode,
  baselines: Record<string, FolderBaseline>,
  controls: Record<string, DocumentControl>
): {
  metricsByFolderId: Record<string, FolderMetrics>;
  allFolders: DriveFolderNode[];
  allFilesWithFolder: { file: DriveFileItem; folder: DriveFolderNode; effective: EffectiveFileState }[];
  globalMetrics: GlobalDashboardMetrics;
  alerts: DocumentAlert[];
} {
  const metricsByFolderId: Record<string, FolderMetrics> = {};
  const allFolders: DriveFolderNode[] = [];
  const allFilesWithFolder: {
    file: DriveFileItem;
    folder: DriveFolderNode;
    effective: EffectiveFileState;
  }[] = [];
  const alerts: DocumentAlert[] = [];
  const nowMs = Date.now();

  function walk(node: DriveFolderNode): FolderMetrics {
    allFolders.push(node);

    let totalSubfolders = node.subfolders.length;
    const baseline = baselines[node.id];
    let requiredCount = baseline ? baseline.requiredCount : 0;
    let loadedCount = node.files.length;
    let validatedCount = 0;
    let observedCount = 0;
    let inReviewCount = 0;
    let pendingReviewCount = 0;
    let latestModMs = node.modifiedTime ? new Date(node.modifiedTime).getTime() : 0;
    const typeSet = new Set<string>();

    for (const file of node.files) {
      const effective = getEffectiveFileState(file, controls, nowMs);
      allFilesWithFolder.push({ file, folder: node, effective });
      typeSet.add(file.extension);

      const fileModMs = file.modifiedTime ? new Date(file.modifiedTime).getTime() : 0;
      if (fileModMs > latestModMs) latestModMs = fileModMs;

      if (effective.status === 'validado') {
        validatedCount += 1;
      } else if (effective.status === 'observado') {
        observedCount += 1;
        alerts.push({
          id: `obs_${file.id}`,
          type: 'observed_doc',
          severity: 'alta',
          title: `Documento observado: ${file.name}`,
          description:
            effective.control?.observations ||
            'Presenta observaciones pendientes de subsanación.',
          folderId: node.id,
          folderPath: node.pathString,
          fileId: file.id,
          fileName: file.name,
        });
      } else if (effective.status === 'en_revision') {
        inReviewCount += 1;
        pendingReviewCount += 1;
      } else {
        pendingReviewCount += 1;
      }

      if (effective.replacedAfterValidation) {
        alerts.push({
          id: `rep_${file.id}`,
          type: 'replaced_after_validation',
          severity: 'alta',
          title: `Reemplazado tras validación: ${file.name}`,
          description:
            'El archivo en Google Drive fue actualizado después de su última aprobación; requiere nueva revisión.',
          folderId: node.id,
          folderPath: node.pathString,
          fileId: file.id,
          fileName: file.name,
        });
      } else if (effective.isOutdated) {
        alerts.push({
          id: `out_${file.id}`,
          type: 'outdated_doc',
          severity: 'baja',
          title: `Documento con >180 días sin cambios: ${file.name}`,
          description: `Última modificación en Drive: ${formatDateShort(file.modifiedTime)}.`,
          folderId: node.id,
          folderPath: node.pathString,
          fileId: file.id,
          fileName: file.name,
        });
      }

      if (effective.status === 'cargado' && !effective.replacedAfterValidation) {
        alerts.push({
          id: `pen_${file.id}`,
          type: 'pending_review',
          severity: 'media',
          title: `Pendiente de revisión: ${file.name}`,
          description: 'Documento cargado en Drive que aún no inicia evaluación de calidad.',
          folderId: node.id,
          folderPath: node.pathString,
          fileId: file.id,
          fileName: file.name,
        });
      }
    }

    for (const sub of node.subfolders) {
      const subM = walk(sub);
      totalSubfolders += subM.totalSubfolders;
      requiredCount += subM.requiredCount;
      loadedCount += subM.loadedCount;
      validatedCount += subM.validatedCount;
      observedCount += subM.observedCount;
      inReviewCount += subM.inReviewCount;
      pendingReviewCount += subM.pendingReviewCount;
      const subModMs = subM.lastModifiedTime ? new Date(subM.lastModifiedTime).getTime() : 0;
      if (subModMs > latestModMs) latestModMs = subModMs;
      subM.fileTypesSummary.forEach((t) => typeSet.add(t));
    }

    const pendingLoadCount =
      requiredCount > 0 ? Math.max(0, requiredCount - loadedCount) : 0;
    const loadPercentage =
      requiredCount > 0
        ? Math.round(((loadedCount / requiredCount) * 100) * 10) / 10
        : null;
    const validationPercentage =
      requiredCount > 0
        ? Math.round(((validatedCount / requiredCount) * 100) * 10) / 10
        : null;

    const metrics: FolderMetrics = {
      folderId: node.id,
      folderName: node.name,
      folderPath: node.pathString,
      dimension: node.dimension,
      directSubfolders: node.subfolders.length,
      totalSubfolders,
      directFiles: node.files.length,
      requiredCount,
      loadedCount,
      validatedCount,
      observedCount,
      inReviewCount,
      pendingReviewCount,
      pendingLoadCount,
      loadPercentage,
      validationPercentage,
      loadTrafficLight: getTrafficLight(loadPercentage),
      validationTrafficLight: getTrafficLight(validationPercentage),
      responsibleName: baseline?.responsibleName || 'Sin asignar',
      lastModifiedTime: latestModMs ? new Date(latestModMs).toISOString() : node.modifiedTime,
      fileTypesSummary: Array.from(typeSet).slice(0, 8),
    };

    metricsByFolderId[node.id] = metrics;

    // Folder-level alerts (only for non-root folders)
    if (node.parentId !== null) {
      if (node.subfolders.length === 0 && node.files.length === 0) {
        alerts.push({
          id: `empty_${node.id}`,
          type: 'empty_folder',
          severity: 'media',
          title: `Carpeta vacía: ${node.name}`,
          description: 'No contiene documentos cargados ni subcarpetas en Google Drive.',
          folderId: node.id,
          folderPath: node.pathString,
        });
      } else if (
        loadPercentage !== null &&
        loadPercentage < 40 &&
        node.subfolders.length > 0
      ) {
        alerts.push({
          id: `low_${node.id}`,
          type: 'low_progress',
          severity: 'alta',
          title: `Avance crítico (${loadPercentage}%): ${node.name}`,
          description: `Carga documental inferior al 40% (${loadedCount}/${requiredCount} documentos).`,
          folderId: node.id,
          folderPath: node.pathString,
        });
      }
    }

    return metrics;
  }

  const rootMetrics = walk(root);

  const globalMetrics: GlobalDashboardMetrics = {
    totalFoldersAndSubfolders: rootMetrics.totalSubfolders,
    totalRequired: rootMetrics.requiredCount,
    totalLoaded: rootMetrics.loadedCount,
    totalValidated: rootMetrics.validatedCount,
    totalObserved: rootMetrics.observedCount,
    totalPendingLoad: rootMetrics.pendingLoadCount,
    totalPendingReview: rootMetrics.pendingReviewCount,
    totalInReview: rootMetrics.inReviewCount,
    globalLoadPercentage: rootMetrics.loadPercentage,
    globalValidationPercentage: rootMetrics.validationPercentage,
    globalLoadTrafficLight: rootMetrics.loadTrafficLight,
    globalValidationTrafficLight: rootMetrics.validationTrafficLight,
  };

  // Sort alerts by severity
  const severityWeight = { alta: 0, media: 1, baja: 2 };
  alerts.sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity]);

  return {
    metricsByFolderId,
    allFolders,
    allFilesWithFolder,
    globalMetrics,
    alerts,
  };
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(date?: Date | string | null): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return 'Google Docs';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function buildFolderMap(root: DriveFolderNode): Record<string, DriveFolderNode> {
  const map: Record<string, DriveFolderNode> = {};
  function walk(n: DriveFolderNode) {
    map[n.id] = n;
    n.subfolders.forEach(walk);
  }
  walk(root);
  return map;
}

export function buildBreadcrumbChain(
  folderId: string,
  folderMap: Record<string, DriveFolderNode>
): DriveFolderNode[] {
  const chain: DriveFolderNode[] = [];
  let current: DriveFolderNode | undefined = folderMap[folderId];
  while (current) {
    chain.unshift(current);
    current = current.parentId ? folderMap[current.parentId] : undefined;
  }
  return chain;
}
