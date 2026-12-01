import { CriterionKey, QualityCriteria } from '../types/documentHub';

export const DEFAULT_ROOT_FOLDER_ID = '1hcy5DNjQhboLAVm-ZkZ-SM2UyCgKEIBi';
export const DEFAULT_REPOSITORY_NAME = 'Repositorio Documental Institucional';
export const WORKSPACE_ID = 'document_hub_main';

export const QUALITY_CRITERIA_DEFINITIONS: {
  key: CriterionKey;
  label: string;
  question: string;
}[] = [
  {
    key: 'correspondencia',
    label: 'Correspondencia',
    question: '¿El documento corresponde a la evidencia solicitada?',
  },
  {
    key: 'integridad',
    label: 'Integridad',
    question: '¿Contiene toda la información requerida?',
  },
  {
    key: 'actualizacion',
    label: 'Actualización',
    question: '¿Se encuentra vigente y actualizado?',
  },
  {
    key: 'formalidad',
    label: 'Formalidad',
    question: '¿Cuenta con las firmas, aprobaciones o responsables correspondientes, cuando sean exigibles?',
  },
  {
    key: 'trazabilidad',
    label: 'Trazabilidad',
    question: '¿Permite identificar su origen, fecha y responsable?',
  },
  {
    key: 'pertinencia',
    label: 'Pertinencia',
    question: '¿Demuestra efectivamente el cumplimiento del requisito?',
  },
  {
    key: 'legibilidad',
    label: 'Legibilidad',
    question: '¿Su contenido puede leerse y comprenderse correctamente?',
  },
];

export const EMPTY_CRITERIA: QualityCriteria = {
  correspondencia: 'sin_evaluar',
  integridad: 'sin_evaluar',
  actualizacion: 'sin_evaluar',
  formalidad: 'sin_evaluar',
  trazabilidad: 'sin_evaluar',
  pertinencia: 'sin_evaluar',
  legibilidad: 'sin_evaluar',
};

export const ROLE_LABELS: Record<string, { label: string; description: string }> = {
  administrador: {
    label: 'Administrador',
    description: 'Configuración integral, línea base, gestión de roles, carga y validación.',
  },
  responsable: {
    label: 'Responsable documental',
    description: 'Carga y actualización de documentos en Google Drive.',
  },
  revisor: {
    label: 'Revisor',
    description: 'Evaluación de criterios de calidad, observaciones y validación documental.',
  },
  consultor: {
    label: 'Usuario consultor',
    description: 'Visualización, navegación jerárquica y seguimiento ejecutivo.',
  },
};

/**
 * Referencia de la estructura documental institucional (4 Dimensiones · Estándares · Ciclo PHVA).
 * Se utiliza únicamente como catálogo de referencia para configurar la línea base de documentos requeridos
 * sin alterar ni sobrescribir los nombres originales recuperados de Google Drive.
 */
export interface BaselineTemplateNode {
  name: string;
  defaultRequiredCount: number;
  children?: BaselineTemplateNode[];
}

function makePhva(prefix: string): BaselineTemplateNode[] {
  return [
    { name: `${prefix}_01-P`, defaultRequiredCount: 2 },
    { name: `${prefix}_02-H`, defaultRequiredCount: 3 },
    { name: `${prefix}_03-V`, defaultRequiredCount: 2 },
    { name: `${prefix}_04-A`, defaultRequiredCount: 1 },
  ];
}

export const INSTITUTIONAL_DIMENSION_TEMPLATES: BaselineTemplateNode[] = [
  {
    name: '01. Dimensión Resultados',
    defaultRequiredCount: 0,
    children: [
      'RE.E01.01', 'RE.E01.02', 'RE.E02.01', 'RE.E02.02',
      'RE.E03.01', 'RE.E03.02', 'RE.E03.03', 'RE.E03.04',
    ].map((code) => ({
      name: code,
      defaultRequiredCount: 0,
      children: makePhva(code),
    })),
  },
  {
    name: '02. Dimensión Gestión Estratégica y Administrativa',
    defaultRequiredCount: 0,
    children: [
      'GE.E04.01', 'GE.E04.02', 'GE.E04.03',
      'GE.E05.01', 'GE.E05.02', 'GE.E05.03', 'GE.E05.04', 'GE.E05.05',
      'GE.E06.01', 'GE.E06.02', 'GE.E06.03', 'GE.E06.04',
      'GE.E07.01', 'GE.E07.02', 'GE.E07.03',
      'GE.E08.01', 'GE.E08.02', 'GE.E08.03', 'GE.E08.04',
      'GE.E09.01', 'GE.E09.02', 'GE.E09.03',
    ].map((code) => ({
      name: code,
      defaultRequiredCount: 0,
      children: makePhva(code),
    })),
  },
  {
    name: '03. Dimensión Gestión Pedagógica',
    defaultRequiredCount: 0,
    children: [
      'GP.E10.01', 'GP.E10.02',
      'GP.E11.01', 'GP.E11.02', 'GP.E11.03',
      'GP.E12.01', 'GP.E12.02', 'GP.E12.03',
    ].map((code) => ({
      name: code,
      defaultRequiredCount: 0,
      children: makePhva(code),
    })),
  },
  {
    name: '04. Dimensión Gestión Comunitaria y del Bienestar',
    defaultRequiredCount: 0,
    children: [
      {
        name: 'GC.E13.01',
        defaultRequiredCount: 0,
        children: [
          { name: 'GC.13.01_01-P', defaultRequiredCount: 2 },
          { name: 'GC.13.01_02-H', defaultRequiredCount: 3 },
          { name: 'GC.13.01_03-V', defaultRequiredCount: 2 },
          { name: 'GC.13.01_04-A', defaultRequiredCount: 1 },
        ],
      },
      {
        name: 'GC.E13.02',
        defaultRequiredCount: 0,
        children: [
          { name: 'GC.13.02_01-P', defaultRequiredCount: 2 },
          { name: 'GC.13.02_02-H', defaultRequiredCount: 3 },
          { name: 'GC.13.02_03-V', defaultRequiredCount: 2 },
          { name: 'GC.13.02_03-A', defaultRequiredCount: 1 },
        ],
      },
      ...['GC.E13.03', 'GC.E14.01', 'GC.E14.02', 'GC.E14.03', 'GC.E14.04'].map((code) => ({
        name: code,
        defaultRequiredCount: 0,
        children: makePhva(code),
      })),
      {
        name: 'GC.E14.05',
        defaultRequiredCount: 0,
        children: makePhva('GC.E14.05'),
      },
    ],
  },
];
