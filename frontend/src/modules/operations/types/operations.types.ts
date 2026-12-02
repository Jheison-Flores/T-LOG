export type OperationFrequency =
  "DIARIO" | "SEMANAL" | "QUINCENAL" | "MENSUAL" | "ESPECIFICO";
export type ChecklistItemType = "CHECK" | "NUMBER" | "TEXT";

export interface ChecklistField {
  id: string;
  label: string;
  type?: ChecklistItemType;
  required?: boolean;
  min?: number;
  max?: number;
  unit?: string;
  statusOptions?: string[];
}

export interface ChecklistSection {
  title: string;
  items: ChecklistField[];
}

export interface OperationSignatureField {
  id: string;
  label: string;
  required: boolean;
}

export interface OperationConfiguration {
  headerFields?: ChecklistField[];
  sections?: ChecklistSection[];
  fixedTexts?: string[];
  requiredSignatures?: string[];
  signatureFields?: OperationSignatureField[];
  [key: string]: unknown;
}

export interface OperationTemplate {
  id: number;
  code: string;
  title: string;
  version: string;
  frequency: OperationFrequency;
  category: string;
  mine?: string | null;
  createdByUserId?: number | null;
  referenceImageUrl?: string | null;
  baseExcelUrl?: string | null;
  configuration: OperationConfiguration;
  active: boolean;
  createdAt: string;
}

export interface OperationRecord {
  id: number;
  template: OperationTemplate;
  user: { id: number; firstName: string; lastName: string; username: string };
  mine?: string | null;
  work?: string | null;
  labor?: string | null;
  shift?: string | null;
  equipmentCode?: string | null;
  inspectionDate: string;
  answers: Record<string, any>;
  hasObservations: boolean;
  state: "COMPLETADO" | "OBSERVADO";
  createdAt: string;
}
