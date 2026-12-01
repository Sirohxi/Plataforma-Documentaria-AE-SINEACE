import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  X,
} from 'lucide-react';
import {
  EMPTY_CRITERIA,
  QUALITY_CRITERIA_DEFINITIONS,
} from '../data/institutionalBaseline';
import {
  CriterionEvaluation,
  CriterionKey,
  DocumentControl,
  DocumentStatus,
  DriveFileItem,
  DriveFolderNode,
  QualityCriteria,
  UserRole,
  ValidationRecord,
} from '../types/documentHub';
import {
  evaluateCriteriaPass,
  formatDateTime,
  getEffectiveFileState,
} from '../utils/metrics';
import { DocumentStatusLabel, FileTypeIcon } from './FileTypeIcon';

interface QualityEvaluationModalProps {
  file: DriveFileItem;
  folder: DriveFolderNode;
  controls: Record<string, DocumentControl>;
  history: ValidationRecord[];
  userRole: UserRole;
  onClose: () => void;
  onSaveEvaluation: (params: {
    status: Exclude<DocumentStatus, 'pendiente'>;
    criteria: QualityCriteria;
    observations: string;
  }) => Promise<void>;
}

export function QualityEvaluationModal({
  file,
  folder,
  controls,
  history,
  userRole,
  onClose,
  onSaveEvaluation,
}: QualityEvaluationModalProps) {
  const effective = getEffectiveFileState(file, controls);
  const canReview = userRole === 'administrador' || userRole === 'revisor';

  const [criteria, setCriteria] = useState<QualityCriteria>(() =>
    effective.control?.criteria && !effective.replacedAfterValidation
      ? { ...EMPTY_CRITERIA, ...effective.control.criteria }
      : { ...EMPTY_CRITERIA }
  );
  const [observations, setObservations] = useState<string>(() =>
    !effective.replacedAfterValidation ? effective.control?.observations || '' : ''
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileHistory = useMemo(
    () => history.filter((h) => h.driveFileId === file.id),
    [history, file.id]
  );

  const checkResult = useMemo(() => evaluateCriteriaPass(criteria), [criteria]);
  const hasObservations = observations.trim().length > 0;
  const canApproveValidated =
    canReview && checkResult.canValidate && !hasObservations;

  const setCriterion = (key: CriterionKey, val: CriterionEvaluation) => {
    if (!canReview) return;
    setCriteria((prev) => ({ ...prev, [key]: val }));
    setErrorMsg(null);
  };

  const handleSubmit = async (targetStatus: Exclude<DocumentStatus, 'pendiente'>) => {
    if (!canReview) return;
    if (targetStatus === 'validado' && !checkResult.canValidate) {
      setErrorMsg(
        'Para validar el documento, todos los criterios aplicables deben evaluarse positivamente (Cumple o No aplica, con al menos un Cumple).'
      );
      return;
    }
    if (targetStatus === 'validado' && hasObservations) {
      setErrorMsg(
        'Existen observaciones registradas. Un documento con observaciones debe guardarse en estado Observado.'
      );
      return;
    }
    if (targetStatus === 'observado' && !hasObservations && !checkResult.hasNoCumple) {
      setErrorMsg(
        'Describe la deficiencia encontrada en el campo de observaciones o marca el criterio en No cumple.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveEvaluation({
        status: targetStatus,
        criteria,
        observations,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la evaluación.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full shadow-xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 shrink-0">
              <FileTypeIcon category={file.category} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 break-words">
                Evaluación de Calidad Documental
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 break-words">
                <span className="font-semibold text-slate-800">{file.name}</span>
                {' · '}
                <span>{folder.pathString}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                <DocumentStatusLabel
                  status={effective.status}
                  replacedAfterValidation={effective.replacedAfterValidation}
                />
                <a
                  href={
                    file.storageUrl || `/api/files/${encodeURIComponent(file.id)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                >
                  Abrir archivo
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar evaluación"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!canReview && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
              Tu rol actual (<span className="font-semibold">{userRole}</span>) es de solo consulta para evaluaciones. Solo un <span className="font-semibold">Revisor</span> o <span className="font-semibold">Administrador</span> puede validar u observar documentos.
            </div>
          )}

          {effective.replacedAfterValidation && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
              Este documento fue reemplazado o modificado en Google Drive después de su última revisión. Debe volver a evaluarse por completo.
            </div>
          )}

          {/* 7 Quality Criteria Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Criterio</th>
                  <th className="py-2.5 px-4">Evaluación</th>
                  <th className="py-2.5 px-4 text-right">Dictamen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {QUALITY_CRITERIA_DEFINITIONS.map((def) => {
                  const currentVal = criteria[def.key];
                  return (
                    <tr key={def.key} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {def.label}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {def.question}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {(
                            [
                              { id: 'cumple', label: 'Cumple', active: 'bg-emerald-600 text-white border-emerald-600' },
                              { id: 'no_cumple', label: 'No cumple', active: 'bg-red-600 text-white border-red-600' },
                              { id: 'no_aplica', label: 'No aplica', active: 'bg-slate-700 text-white border-slate-700' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={!canReview || saving}
                              onClick={() => setCriterion(def.key, opt.id)}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                                currentVal === opt.id
                                  ? opt.active
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                              } disabled:opacity-60`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Observations */}
          <div className="space-y-1.5">
            <label
              htmlFor="eval-observations"
              className="block text-xs font-semibold text-slate-800"
            >
              Observaciones de calidad
            </label>
            <p className="text-[11px] text-slate-500">
              Registra cualquier deficiencia o hallazgo. Si existen observaciones, el documento permanecerá en estado <span className="font-semibold">OBSERVADO</span> y no contará como validado.
            </p>
            <textarea
              id="eval-observations"
              rows={3}
              disabled={!canReview || saving}
              value={observations}
              onChange={(e) => {
                setObservations(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Escribe aquí las observaciones detectadas (dejar vacío si el documento cumple satisfactoriamente)..."
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
            />
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Historical Validation Log for this File */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <History className="w-4 h-4 text-slate-500" />
              <span>Historial de validaciones ({fileHistory.length})</span>
            </div>

            {fileHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no existen revisiones registradas para este documento.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {fileHistory.map((item) => (
                  <div key={item.id} className="p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DocumentStatusLabel status={item.resultStatus} />
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-800">
                          {item.reviewerName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500">
                        {formatDateTime(item.reviewedAt)} · v.{item.documentVersion.slice(0, 10)}
                      </span>
                    </div>
                    {item.observations && (
                      <p className="text-red-700 text-[11px]">{item.observations}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
          >
            Cerrar
          </button>

          {canReview && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit('en_revision')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-60"
              >
                <Clock className="w-3.5 h-3.5" />
                Marcar En revisión
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit('observado')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg disabled:opacity-60"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                Registrar Observado
              </button>

              <button
                type="button"
                disabled={saving || !canApproveValidated}
                onClick={() => handleSubmit('validado')}
                title={
                  !canApproveValidated
                    ? 'Requiere los 7 criterios en Cumple/No aplica y sin observaciones'
                    : 'Aprobar y validar documento'
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saving ? 'Guardando...' : 'Validar satisfactoriamente'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
