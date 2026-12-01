import { AlertCircle, CheckCircle2, AlertTriangle, XCircle, MinusCircle } from 'lucide-react';
import { TrafficLightLevel } from '../types/documentHub';

export function getTrafficLightMeta(level: TrafficLightLevel): {
  label: string;
  barClass: string;
  textClass: string;
  dotClass: string;
  Icon: typeof CheckCircle2;
} {
  switch (level) {
    case 'verde':
      return {
        label: 'Óptimo (90–100%)',
        barClass: 'bg-emerald-600',
        textClass: 'text-emerald-700',
        dotClass: 'bg-emerald-600',
        Icon: CheckCircle2,
      };
    case 'amarillo':
      return {
        label: 'Aceptable (70–89%)',
        barClass: 'bg-amber-400',
        textClass: 'text-amber-700',
        dotClass: 'bg-amber-400',
        Icon: AlertCircle,
      };
    case 'naranja':
      return {
        label: 'En riesgo (40–69%)',
        barClass: 'bg-orange-500',
        textClass: 'text-orange-700',
        dotClass: 'bg-orange-500',
        Icon: AlertTriangle,
      };
    case 'rojo':
      return {
        label: 'Crítico (<40%)',
        barClass: 'bg-red-600',
        textClass: 'text-red-700',
        dotClass: 'bg-red-600',
        Icon: XCircle,
      };
    default:
      return {
        label: 'Sin línea base',
        barClass: 'bg-slate-300',
        textClass: 'text-slate-500',
        dotClass: 'bg-slate-300',
        Icon: MinusCircle,
      };
  }
}

interface DualProgressBarProps {
  loadPercentage: number | null;
  validationPercentage: number | null;
  loadLight: TrafficLightLevel;
  validationLight: TrafficLightLevel;
  compact?: boolean;
}

export function DualProgressBar({
  loadPercentage,
  validationPercentage,
  loadLight,
  validationLight,
  compact = false,
}: DualProgressBarProps) {
  const loadMeta = getTrafficLightMeta(loadLight);
  const valMeta = getTrafficLightMeta(validationLight);
  const LoadIcon = loadMeta.Icon;
  const ValIcon = valMeta.Icon;

  if (loadPercentage === null) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-slate-500 py-1">
        <MinusCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>Sin línea base definida</span>
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div>
        <div className="flex items-center justify-between gap-2 text-xs mb-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <LoadIcon className={`w-3.5 h-3.5 shrink-0 ${loadMeta.textClass}`} />
            Carga
          </span>
          <span className={`font-mono tabular-nums font-semibold ${loadMeta.textClass}`}>
            {loadPercentage.toFixed(1).replace(/\.0$/, '')}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${loadMeta.barClass}`}
            style={{ width: `${Math.min(100, Math.max(0, loadPercentage))}%` }}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 text-xs mb-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <ValIcon className={`w-3.5 h-3.5 shrink-0 ${valMeta.textClass}`} />
            Validación
          </span>
          <span className={`font-mono tabular-nums font-semibold ${valMeta.textClass}`}>
            {(validationPercentage ?? 0).toFixed(1).replace(/\.0$/, '')}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${valMeta.barClass}`}
            style={{ width: `${Math.min(100, Math.max(0, validationPercentage ?? 0))}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function TrafficLightIndicator({
  level,
  percentage,
}: {
  level: TrafficLightLevel;
  percentage: number | null;
}) {
  const meta = getTrafficLightMeta(level);
  const Icon = meta.Icon;

  if (percentage === null) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        Sin línea base
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="font-mono tabular-nums font-semibold">
        {percentage.toFixed(1).replace(/\.0$/, '')}%
      </span>
    </span>
  );
}
