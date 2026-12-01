import {
  Archive,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  File,
  FileSpreadsheet,
  FileText,
  Folder,
  Image as ImageIcon,
  Presentation,
  Video,
  AlertOctagon,
} from 'lucide-react';
import { DocumentStatus, FileCategory } from '../types/documentHub';

export function FileTypeIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: FileCategory;
  className?: string;
}) {
  switch (category) {
    case 'folder':
      return <Folder className={`${className} text-blue-600`} />;
    case 'pdf':
      return <FileText className={`${className} text-red-600`} />;
    case 'word':
      return <FileText className={`${className} text-blue-700`} />;
    case 'excel':
      return <FileSpreadsheet className={`${className} text-emerald-700`} />;
    case 'powerpoint':
      return <Presentation className={`${className} text-orange-600`} />;
    case 'image':
      return <ImageIcon className={`${className} text-teal-600`} />;
    case 'video':
      return <Video className={`${className} text-indigo-600`} />;
    case 'archive':
      return <Archive className={`${className} text-amber-700`} />;
    default:
      return <File className={`${className} text-slate-500`} />;
  }
}

export function getStatusMeta(status: DocumentStatus): {
  label: string;
  shortLabel: string;
  textClass: string;
  iconClass: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case 'validado':
      return {
        label: 'Validado',
        shortLabel: 'Validado',
        textClass: 'text-emerald-700',
        iconClass: 'text-emerald-600',
        Icon: CheckCircle2,
      };
    case 'observado':
      return {
        label: 'Observado',
        shortLabel: 'Observado',
        textClass: 'text-red-700',
        iconClass: 'text-red-600',
        Icon: AlertOctagon,
      };
    case 'en_revision':
      return {
        label: 'En revisión',
        shortLabel: 'En revisión',
        textClass: 'text-blue-700',
        iconClass: 'text-blue-600',
        Icon: Eye,
      };
    case 'cargado':
      return {
        label: 'Cargado (pendiente revisión)',
        shortLabel: 'Cargado',
        textClass: 'text-amber-700',
        iconClass: 'text-amber-600',
        Icon: Clock,
      };
    default:
      return {
        label: 'Pendiente de carga',
        shortLabel: 'Pendiente',
        textClass: 'text-slate-500',
        iconClass: 'text-slate-400',
        Icon: Circle,
      };
  }
}

export function DocumentStatusLabel({
  status,
  replacedAfterValidation,
}: {
  status: DocumentStatus;
  replacedAfterValidation?: boolean;
}) {
  const meta = getStatusMeta(status);
  const Icon = meta.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.iconClass}`} />
      <span>{replacedAfterValidation ? 'Reemplazado · Pend. revisión' : meta.shortLabel}</span>
    </span>
  );
}
