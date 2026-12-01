import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BaselineTemplateNode,
  DEFAULT_REPOSITORY_NAME,
  DEFAULT_ROOT_FOLDER_ID,
  EMPTY_CRITERIA,
  INSTITUTIONAL_DIMENSION_TEMPLATES,
  WORKSPACE_ID,
} from '../data/institutionalBaseline';
import {
  DocumentControl,
  DocumentStatus,
  DriveFileItem,
  DriveFolderNode,
  FileItemRecord,
  FolderBaseline,
  FolderNodeRecord,
  QualityCriteria,
  RepositorySettings,
  ValidationRecord,
} from '../types/documentHub';
import { DroppedFileEntry } from '../utils/dragDrop';
import { classifyFileCategory, deleteFileBinary, uploadFileBinary } from './driveApi';
import { db, handleFirestoreError, OperationType } from './firebase';

export const ROOT_FOLDER_ID = 'ROOT_1hcy5DNjQhboLAVm';
export const ROOT_PARENT_SENTINEL = 'ROOT_NONE';

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean.slice(0, 128) || `id_${Date.now()}`;
}

function deterministicFolderId(pathSegments: string[]): string {
  const joined = pathSegments
    .join('__')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  if (joined.length <= 120) return `FLD_${joined}`;
  // Simple deterministic hash suffix for long paths
  let hash = 0;
  for (let i = 0; i < joined.length; i += 1) {
    hash = (hash * 31 + joined.charCodeAt(i)) >>> 0;
  }
  return `FLD_${joined.slice(0, 100)}_${hash.toString(36)}`;
}

function clampString(val: string | undefined | null, max: number): string {
  if (!val) return '';
  return val.slice(0, max);
}

/**
 * Seeds the complete exact institutional folder hierarchy into Firestore on first run.
 */
export async function ensureInitialFoldersSeeded(): Promise<void> {
  try {
    const checkQ = query(
      collection(db, 'folders'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(1)
    );
    const existingSnap = await getDocs(checkQ);
    if (!existingSnap.empty) return;

    const nowIso = new Date().toISOString();
    const records: FolderNodeRecord[] = [];

    records.push({
      id: ROOT_FOLDER_ID,
      name: 'CARPETA PRINCIPAL',
      parentId: ROOT_PARENT_SENTINEL,
      pathString: 'CARPETA PRINCIPAL',
      dimension: 'Raíz del Repositorio',
      modifiedTime: nowIso,
      driveUrl: `https://drive.google.com/drive/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      workspaceId: WORKSPACE_ID,
    });

    function collectNodes(
      nodes: BaselineTemplateNode[],
      parentId: string,
      parentPath: string[],
      topDimension: string
    ) {
      for (const node of nodes) {
        const currentPath = [...parentPath, node.name];
        const dimension = topDimension || node.name;
        const id = deterministicFolderId(currentPath.slice(1));
        records.push({
          id,
          name: node.name,
          parentId,
          pathString: currentPath.join(' / '),
          dimension,
          modifiedTime: nowIso,
          workspaceId: WORKSPACE_ID,
        });
        if (node.children && node.children.length > 0) {
          collectNodes(node.children, id, currentPath, dimension);
        }
      }
    }

    collectNodes(INSTITUTIONAL_DIMENSION_TEMPLATES, ROOT_FOLDER_ID, ['CARPETA PRINCIPAL'], '');

    const CHUNK = 400;
    for (let i = 0; i < records.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const rec of records.slice(i, i + CHUNK)) {
        batch.set(doc(db, 'folders', rec.id), {
          ...rec,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'folders (seed)');
  }
}

export function subscribeToFolders(onData: (folders: FolderNodeRecord[]) => void) {
  const path = 'folders';
  const q = query(collection(db, path), where('workspaceId', '==', WORKSPACE_ID));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FolderNodeRecord);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToFiles(onData: (files: FileItemRecord[]) => void) {
  const path = 'files';
  const q = query(collection(db, path), where('workspaceId', '==', WORKSPACE_ID));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FileItemRecord);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function buildFolderTreeFromRecords(
  folderRecords: FolderNodeRecord[],
  fileRecords: FileItemRecord[]
): DriveFolderNode | null {
  if (folderRecords.length === 0) return null;

  const filesByFolder: Record<string, DriveFileItem[]> = {};
  for (const f of fileRecords) {
    const { category, extension } = classifyFileCategory(f.mimeType, f.name);
    const item: DriveFileItem = {
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      parents: [f.folderId],
      modifiedTime: f.modifiedTime,
      size: f.size,
      storageUrl: f.storageUrl,
      webViewLink: f.storageUrl,
      webContentLink: `${f.storageUrl}?download=1`,
      uploadedBy: f.uploadedBy,
      version: f.version,
      category,
      extension,
    };
    if (!filesByFolder[f.folderId]) filesByFolder[f.folderId] = [];
    filesByFolder[f.folderId].push(item);
  }

  for (const list of Object.values(filesByFolder)) {
    list.sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );
  }

  const childrenByParent: Record<string, FolderNodeRecord[]> = {};
  let rootRecord: FolderNodeRecord | undefined;

  for (const rec of folderRecords) {
    if (rec.parentId === ROOT_PARENT_SENTINEL || rec.id === ROOT_FOLDER_ID) {
      rootRecord = rec;
    } else {
      if (!childrenByParent[rec.parentId]) childrenByParent[rec.parentId] = [];
      childrenByParent[rec.parentId].push(rec);
    }
  }

  if (!rootRecord) {
    rootRecord = folderRecords[0];
  }

  function buildNode(rec: FolderNodeRecord, parentPath: string[], parentId: string | null): DriveFolderNode {
    const currentPath = [...parentPath, rec.name];
    const children = (childrenByParent[rec.id] || []).slice().sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );

    return {
      id: rec.id,
      name: rec.name,
      parentId,
      path: currentPath,
      pathString: currentPath.join(' / '),
      dimension: rec.dimension,
      modifiedTime: rec.modifiedTime,
      webViewLink: rec.driveUrl,
      subfolders: children.map((c) => buildNode(c, currentPath, rec.id)),
      files: filesByFolder[rec.id] || [],
    };
  }

  return buildNode(rootRecord, [], null);
}

export function subscribeToRepositorySettings(
  onData: (settings: RepositorySettings) => void
) {
  const path = 'settings/repository';
  return onSnapshot(
    doc(db, 'settings', 'repository'),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as RepositorySettings);
      } else {
        onData({
          rootFolderId: DEFAULT_ROOT_FOLDER_ID,
          repositoryName: DEFAULT_REPOSITORY_NAME,
          workspaceId: WORKSPACE_ID,
          updatedBy: 'Sistema',
        });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeToFolderBaselines(
  onData: (baselines: Record<string, FolderBaseline>) => void
) {
  const path = 'folderBaselines';
  const q = query(collection(db, path), where('workspaceId', '==', WORKSPACE_ID));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, FolderBaseline> = {};
      for (const d of snap.docs) {
        const item = d.data() as FolderBaseline;
        map[item.driveFolderId] = item;
      }
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToDocumentControls(
  onData: (controls: Record<string, DocumentControl>) => void
) {
  const path = 'documentControls';
  const q = query(collection(db, path), where('workspaceId', '==', WORKSPACE_ID));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, DocumentControl> = {};
      for (const d of snap.docs) {
        const item = d.data() as DocumentControl;
        map[item.driveFileId] = item;
      }
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToValidationHistory(
  onData: (records: ValidationRecord[]) => void
) {
  const path = 'validationHistory';
  const q = query(collection(db, path), where('workspaceId', '==', WORKSPACE_ID));
  return onSnapshot(
    q,
    (snap) => {
      const list: ValidationRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const ts = raw.reviewedAt;
        const reviewedAt =
          ts instanceof Timestamp ? ts.toDate() : ts instanceof Date ? ts : null;
        return {
          id: d.id,
          driveFileId: String(raw.driveFileId || ''),
          fileName: String(raw.fileName || ''),
          driveFolderId: String(raw.driveFolderId || ''),
          folderPath: String(raw.folderPath || ''),
          reviewerName: String(raw.reviewerName || ''),
          reviewedAt,
          resultStatus: (raw.resultStatus as ValidationRecord['resultStatus']) || 'cargado',
          criteria: (raw.criteria as QualityCriteria) || EMPTY_CRITERIA,
          observations: String(raw.observations || ''),
          documentVersion: String(raw.documentVersion || '1'),
          workspaceId: String(raw.workspaceId || WORKSPACE_ID),
        };
      });
      list.sort((a, b) => (b.reviewedAt?.getTime() || 0) - (a.reviewedAt?.getTime() || 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createSubfolder(
  parentFolder: DriveFolderNode,
  folderName: string
): Promise<DriveFolderNode> {
  const cleanName = clampString(folderName.trim(), 240);
  if (!cleanName) throw new Error('El nombre de la carpeta no puede estar vacío.');

  // Reuse existing subfolder with exact same name if present
  const existing = parentFolder.subfolders.find((s) => s.name === cleanName);
  if (existing) return existing;

  const newId = sanitizeId(`FLD_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nextPath = [...parentFolder.path, cleanName];
  const dimension =
    parentFolder.parentId === null ? cleanName : parentFolder.dimension || cleanName;
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'folders', newId), {
      id: newId,
      name: cleanName,
      parentId: parentFolder.id,
      pathString: clampString(nextPath.join(' / '), 600),
      dimension: clampString(dimension, 180),
      modifiedTime: nowIso,
      workspaceId: WORKSPACE_ID,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `folders/${newId}`);
  }

  return {
    id: newId,
    name: cleanName,
    parentId: parentFolder.id,
    path: nextPath,
    pathString: nextPath.join(' / '),
    dimension,
    modifiedTime: nowIso,
    subfolders: [],
    files: [],
  };
}

export async function uploadSingleDocument(params: {
  folder: DriveFolderNode;
  file: File;
  existingFile?: DriveFileItem;
  operatorName: string;
}): Promise<void> {
  const { folder, file, existingFile, operatorName } = params;
  const fileId = existingFile
    ? sanitizeId(existingFile.id)
    : sanitizeId(`DOC_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const uploaded = await uploadFileBinary(fileId, file);
  const nowIso = new Date().toISOString();
  const nextVersion = existingFile?.version
    ? String(Number(existingFile.version) + 1 || Date.now())
    : '1';
  const mimeType = clampString(file.type || 'application/octet-stream', 160);
  const cleanOperator = clampString(operatorName.trim() || 'Equipo Documental', 120);

  let wasPreviouslyValidated = false;
  if (existingFile) {
    const ctrlSnap = await getDoc(doc(db, 'documentControls', fileId));
    if (ctrlSnap.exists()) {
      wasPreviouslyValidated = (ctrlSnap.data() as DocumentControl).status === 'validado';
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'files', fileId), {
    id: fileId,
    name: clampString(file.name, 260),
    folderId: sanitizeId(folder.id),
    mimeType,
    size: Math.floor(Math.max(0, uploaded.size)),
    modifiedTime: nowIso,
    version: clampString(nextVersion, 128),
    storageUrl: uploaded.storageUrl,
    uploadedBy: cleanOperator,
    workspaceId: WORKSPACE_ID,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'documentControls', fileId), {
    driveFileId: fileId,
    fileName: clampString(file.name, 260),
    driveFolderId: sanitizeId(folder.id),
    folderPath: clampString(folder.pathString, 600),
    dimension: clampString(folder.dimension || 'General', 180),
    mimeType,
    driveModifiedTime: nowIso,
    driveVersion: clampString(nextVersion, 128),
    status: 'cargado',
    criteria: EMPTY_CRITERIA,
    observations: '',
    replacedAfterValidation: wasPreviouslyValidated,
    workspaceId: WORKSPACE_ID,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `files/${fileId}`);
  }
}

export async function uploadEntriesBatch(params: {
  targetFolder: DriveFolderNode;
  entries: DroppedFileEntry[];
  operatorName: string;
  onTaskUpdate: (taskId: string, status: 'uploading' | 'done' | 'error', error?: string) => void;
  taskIds: string[];
}): Promise<void> {
  const { targetFolder, entries, operatorName, onTaskUpdate, taskIds } = params;

  // Cache created/resolved folders by relative path key
  const resolvedFolders = new Map<string, DriveFolderNode>();
  resolvedFolders.set('', targetFolder);

  async function resolveFolderPath(segments: string[]): Promise<DriveFolderNode> {
    let current = targetFolder;
    let accKey = '';
    for (const seg of segments) {
      accKey = accKey ? `${accKey}/${seg}` : seg;
      const cached = resolvedFolders.get(accKey);
      if (cached) {
        current = cached;
      } else {
        const created = await createSubfolder(current, seg);
        // Also push to current.subfolders in memory so subsequent siblings see it
        if (!current.subfolders.some((s) => s.id === created.id)) {
          current.subfolders.push(created);
        }
        resolvedFolders.set(accKey, created);
        current = created;
      }
    }
    return current;
  }

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const taskId = taskIds[i];
    onTaskUpdate(taskId, 'uploading');
    try {
      const destFolder = await resolveFolderPath(entry.folderSegments);
      // Check if a file with exact same name already exists in destFolder -> replace cleanly
      const existingFile = destFolder.files.find((f) => f.name === entry.file.name);
      await uploadSingleDocument({
        folder: destFolder,
        file: entry.file,
        existingFile,
        operatorName,
      });
      onTaskUpdate(taskId, 'done');
    } catch (err) {
      onTaskUpdate(
        taskId,
        'error',
        err instanceof Error ? err.message : 'Error al subir'
      );
    }
  }
}

export async function deleteDocumentAndControl(fileId: string): Promise<void> {
  const cleanId = sanitizeId(fileId);
  try {
    await deleteFileBinary(cleanId);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'files', cleanId));
    batch.delete(doc(db, 'documentControls', cleanId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `files/${cleanId}`);
  }
}

export async function saveRepositorySettings(
  rootFolderId: string,
  repositoryName: string,
  operatorName: string
): Promise<void> {
  const path = 'settings/repository';
  try {
    const ref = doc(db, 'settings', 'repository');
    const snap = await getDoc(ref);
    const payload = {
      rootFolderId: sanitizeId(rootFolderId),
      repositoryName: clampString(repositoryName.trim() || DEFAULT_REPOSITORY_NAME, 160),
      workspaceId: WORKSPACE_ID,
      updatedBy: clampString(operatorName.trim() || 'Administrador', 128),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        rootFolderId: payload.rootFolderId,
        repositoryName: payload.repositoryName,
        updatedBy: payload.updatedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFolderBaseline(
  folder: DriveFolderNode,
  requiredCount: number,
  responsibleName: string,
  operatorName: string
): Promise<void> {
  const folderId = sanitizeId(folder.id);
  const path = `folderBaselines/${folderId}`;
  const cleanCount = Math.floor(Math.max(0, Math.min(1000, requiredCount)));

  try {
    await setDoc(doc(db, 'folderBaselines', folderId), {
      driveFolderId: folderId,
      folderName: clampString(folder.name, 240),
      folderPath: clampString(folder.pathString, 600),
      dimension: clampString(folder.dimension || 'General', 180),
      requiredCount: cleanCount,
      responsibleName: clampString(responsibleName.trim(), 120),
      workspaceId: WORKSPACE_ID,
      updatedBy: clampString(operatorName.trim() || 'Administrador', 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function applySuggestedBaselinesBatch(
  folders: DriveFolderNode[],
  operatorName: string
): Promise<number> {
  const leafFolders = folders.filter((f) => f.subfolders.length === 0 && f.parentId !== null);
  if (leafFolders.length === 0) return 0;

  let updated = 0;
  const CHUNK_SIZE = 400;
  const actor = clampString(operatorName.trim() || 'Administrador', 128);

  for (let i = 0; i < leafFolders.length; i += CHUNK_SIZE) {
    const chunk = leafFolders.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const folder of chunk) {
      const folderId = sanitizeId(folder.id);
      let suggested = 2;
      if (folder.name.endsWith('_01-P')) suggested = 2;
      else if (folder.name.endsWith('_02-H')) suggested = 3;
      else if (folder.name.endsWith('_03-V')) suggested = 2;
      else if (folder.name.endsWith('_04-A')) suggested = 1;
      else if (folder.files.length > 0) suggested = folder.files.length;

      batch.set(doc(db, 'folderBaselines', folderId), {
        driveFolderId: folderId,
        folderName: clampString(folder.name, 240),
        folderPath: clampString(folder.pathString, 600),
        dimension: clampString(folder.dimension || 'General', 180),
        requiredCount: suggested,
        responsibleName: '',
        workspaceId: WORKSPACE_ID,
        updatedBy: actor,
        updatedAt: serverTimestamp(),
      });
      updated += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'folderBaselines (batch)');
    }
  }
  return updated;
}

export async function saveDocumentEvaluation(params: {
  file: DriveFileItem;
  folder: DriveFolderNode;
  status: Exclude<DocumentStatus, 'pendiente'>;
  criteria: QualityCriteria;
  observations: string;
  reviewerName: string;
}): Promise<void> {
  const { file, folder, status, criteria, observations, reviewerName } = params;
  const fileId = sanitizeId(file.id);
  const cleanObs = clampString(observations.trim(), 2000);
  const finalStatus: Exclude<DocumentStatus, 'pendiente'> =
    status === 'validado' && cleanObs.length > 0 ? 'observado' : status;

  const historyId = `${fileId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const docVersion = clampString(file.version || file.modifiedTime || '1', 128);
  const cleanReviewer = clampString(reviewerName.trim() || 'Revisor', 120);

  const batch = writeBatch(db);
  batch.set(doc(db, 'documentControls', fileId), {
    driveFileId: fileId,
    fileName: clampString(file.name, 260),
    driveFolderId: sanitizeId(folder.id),
    folderPath: clampString(folder.pathString, 600),
    dimension: clampString(folder.dimension || 'General', 180),
    mimeType: clampString(file.mimeType || 'application/octet-stream', 160),
    driveModifiedTime: clampString(file.modifiedTime, 64),
    driveVersion: docVersion,
    status: finalStatus,
    criteria,
    observations: cleanObs,
    lastReviewerName: cleanReviewer,
    lastReviewedAt: serverTimestamp(),
    replacedAfterValidation: false,
    workspaceId: WORKSPACE_ID,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'validationHistory', sanitizeId(historyId)), {
    driveFileId: fileId,
    fileName: clampString(file.name, 260),
    driveFolderId: sanitizeId(folder.id),
    folderPath: clampString(folder.pathString, 600),
    reviewerName: cleanReviewer,
    reviewedAt: serverTimestamp(),
    resultStatus: finalStatus,
    criteria,
    observations: cleanObs,
    documentVersion: docVersion,
    workspaceId: WORKSPACE_ID,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `documentControls/${fileId}`);
  }
}
