import { useState } from 'react';
import { FolderPlus, HelpCircle, X } from 'lucide-react';
import { QUALITY_CRITERIA_DEFINITIONS, ROLE_LABELS } from '../data/institutionalBaseline';
import { DriveFolderNode, FolderBaseline } from '../types/documentHub';

export function QuickBaselineModal({
  folder,
  existingBaseline,
  onClose,
  onSave,
}: {
  folder: DriveFolderNode;
  existingBaseline?: FolderBaseline;
  onClose: () => void;
  onSave: (
    folder: DriveFolderNode,
    requiredCount: number,
    responsibleName: string
  ) => Promise<void>;
}) {
  const [count, setCount] = useState<number>(existingBaseline?.requiredCount ?? 0);
  const [respName, setRespName] = useState<string>(existingBaseline?.responsibleName ?? '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(folder, count, respName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Configurar Línea Base de Carpeta
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 break-words">
              {folder.pathString}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Documentos requeridos en esta carpeta
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              value={count}
              onChange={(e) => setCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Usa 0 si la carpeta no define documentos directos requeridos (se mostrará &ldquo;Sin línea base&rdquo; salvo que sus subcarpetas tengan requisitos).
            </p>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Responsable documental asignado
            </label>
            <input
              type="text"
              value={respName}
              onChange={(e) => setRespName(e.target.value)}
              placeholder="Ej. Coordinación Académica o nombre del responsable"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar línea base'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function NewFolderModal({
  parentFolder,
  onClose,
  onCreate,
}: {
  parentFolder: DriveFolderNode;
  onClose: () => void;
  onCreate: (folderName: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreate(name.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Nueva carpeta
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 break-words">
                Ubicación: {parentFolder.pathString}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Nombre de la carpeta
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Evidencias 2026"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Creando...' : 'Crear carpeta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-5 my-auto max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Guía de Uso — Document Hub
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">
              1. Acceso Directo y Carga tipo Google Drive
            </h3>
            <p>
              La plataforma abre directamente el repositorio completo sin requerir cuenta de correo electrónico. Puedes arrastrar archivos o carpetas enteras desde tu computador directamente sobre el explorador o sobre cualquier subcarpeta, o usar el botón <span className="font-semibold">+ Nuevo</span> para crear carpetas, subir archivos múltiples o subir carpetas completas.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900 mb-1">
              2. Carga vs. Validación de Calidad
            </h3>
            <p>
              Subir un documento lo registra como <span className="font-semibold">Cargado</span>. Para que cuente como <span className="font-semibold">Validado</span>, un Revisor o Administrador debe evaluarlo mediante el botón de verificación (✓) aplicando los 7 criterios:
            </p>
            <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-slate-600">
              {QUALITY_CRITERIA_DEFINITIONS.map((c) => (
                <li key={c.key}>
                  <span className="font-medium text-slate-800">{c.label}:</span> {c.question}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900 mb-1">
              3. Semáforo de Control Documental
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-1">
              <div className="p-2 rounded-lg bg-red-50 text-red-800 font-medium">
                Rojo: &lt; 40%
              </div>
              <div className="p-2 rounded-lg bg-orange-50 text-orange-800 font-medium">
                Naranja: 40% – 69%
              </div>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-800 font-medium">
                Amarillo: 70% – 89%
              </div>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 font-medium">
                Verde: 90% – 100%
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900 mb-1">
              4. Perfiles Operativos
            </h3>
            <ul className="space-y-1 text-slate-600">
              {Object.entries(ROLE_LABELS).map(([k, v]) => (
                <li key={k}>
                  <span className="font-semibold text-slate-800">{v.label}:</span> {v.description}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
