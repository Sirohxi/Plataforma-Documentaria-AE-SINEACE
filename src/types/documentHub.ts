export type UserRole = 'administrador' | 'responsable' | 'revisor' | 'consultor';

export type DocumentStatus =
  | 'pendiente'
  | 'cargado'
  | 'en_revision'
  | 'validado'
  | 'observado';

export type CriterionEvaluation = 'cumple' | 'no_cumple' | 'no_aplica' | 'sin_evaluar';

export interface QualityCriteria {
  correspondencia: CriterionEvaluation;
  integridad: CriterionEvaluation;
  actualizacion: CriterionEvaluation;
  formalidad: CriterionEvaluation;
  trazabilidad: CriterionEvaluation;
  pertinencia: CriterionEvaluation;
  legibilidad: CriterionEvaluation;
}

export type CriterionKey = keyof QualityCriteria;

export type FileCategory =
  | 'all'
  | 'folder'
  | 'pdf'
  | 'word'
  | 'excel'
  | 'powerpoint'
  | 'image'
  | 'video'
  | 'archive'
  | 'other';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  modifiedTime: string;
  size?: number;
  webViewLink?: string;
  webContentLink?: string;
  storageUrl?: string;
  uploadedBy?: string;
  version?: string;
  category: FileCategory;
  extension: string;
}

export interface DriveFolderNode {
  id: string;
  name: string;
  parentId: string | null;
  path: string[];
  pathString: string;
  dimension: string;
  modifiedTime: string;
  webViewLink?: string;
  subfolders: DriveFolderNode[];
  files: DriveFileItem[];
  restricted?: boolean;
  errorMessage?: string;
}

export interface FolderNodeRecord {
  id: string;
  name: string;
  parentId: string;
  pathString: string;
  dimension: string;
  modifiedTime: string;
  driveUrl?: string;
  workspaceId: string;
  updatedAt?: unknown;
}

export interface FileItemRecord {
  id: string;
  name: string;
  folderId: string;
  mimeType: string;
  size: number;
  modifiedTime: string;
  version: string;
  storageUrl: string;
  uploadedBy: string;
  workspaceId: string;
  updatedAt?: unknown;
}

export interface UploadTaskItem {
  id: string;
  name: string;
  relativePath?: string;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
}

export interface TeamMember {
  uid: string;
  displayName: string;
  role: UserRole;
  workspaceId: string;
  updatedAt?: unknown;
}

export interface RepositorySettings {
  rootFolderId: string;
  repositoryName: string;
  workspaceId: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface FolderBaseline {
  driveFolderId: string;
  folderName: string;
  folderPath: string;
  dimension: string;
  requiredCount: number;
  responsibleName?: string;
  workspaceId: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DocumentControl {
  driveFileId: string;
  fileName: string;
  driveFolderId: string;
  folderPath: string;
  dimension: string;
  mimeType: string;
  driveModifiedTime: string;
  driveVersion: string;
  status: DocumentStatus;
  criteria: QualityCriteria;
  observations: string;
  lastReviewerName?: string;
  lastReviewedAt?: unknown;
  replacedAfterValidation: boolean;
  workspaceId: string;
  updatedAt?: unknown;
}

export interface ValidationRecord {
  id: string;
  driveFileId: string;
  fileName: string;
  driveFolderId: string;
  folderPath: string;
  reviewerName: string;
  reviewedAt: Date | null;
  resultStatus: Exclude<DocumentStatus, 'pendiente'>;
  criteria: QualityCriteria;
  observations: string;
  documentVersion: string;
  workspaceId: string;
}

export type TrafficLightLevel = 'verde' | 'amarillo' | 'naranja' | 'rojo' | 'sin_linea_base';

export interface FolderMetrics {
  folderId: string;
  folderName: string;
  folderPath: string;
  dimension: string;
  directSubfolders: number;
  totalSubfolders: number;
  directFiles: number;
  requiredCount: number;
  loadedCount: number;
  validatedCount: number;
  observedCount: number;
  inReviewCount: number;
  pendingReviewCount: number;
  pendingLoadCount: number;
  loadPercentage: number | null;
  validationPercentage: number | null;
  loadTrafficLight: TrafficLightLevel;
  validationTrafficLight: TrafficLightLevel;
  responsibleName: string;
  lastModifiedTime: string;
  fileTypesSummary: string[];
}

export type AlertType =
  | 'empty_folder'
  | 'pending_review'
  | 'observed_doc'
  | 'outdated_doc'
  | 'replaced_after_validation'
  | 'low_progress';

export interface DocumentAlert {
  id: string;
  type: AlertType;
  severity: 'alta' | 'media' | 'baja';
  title: string;
  description: string;
  folderId: string;
  folderPath: string;
  fileId?: string;
  fileName?: string;
}

export interface GlobalDashboardMetrics {
  totalFoldersAndSubfolders: number;
  totalRequired: number;
  totalLoaded: number;
  totalValidated: number;
  totalObserved: number;
  totalPendingLoad: number;
  totalPendingReview: number;
  totalInReview: number;
  globalLoadPercentage: number | null;
  globalValidationPercentage: number | null;
  globalLoadTrafficLight: TrafficLightLevel;
  globalValidationTrafficLight: TrafficLightLevel;
}

export type AppViewMode = 'dashboard' | 'explorer' | 'baseline' | 'audit';
