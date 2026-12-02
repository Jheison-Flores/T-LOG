import { api } from "@/services/api";
import type {
  OperationRecord,
  OperationTemplate,
} from "../types/operations.types";

export interface TemplateInput extends Omit<
  OperationTemplate,
  "id" | "active" | "createdAt" | "referenceImageUrl" | "baseExcelUrl"
> {}
export interface RecordInput {
  templateId: number;
  mine?: string;
  work?: string;
  labor?: string;
  shift?: string;
  equipmentCode?: string;
  inspectionDate: string;
  answers: Record<string, unknown>;
  photos?: Array<{ itemId: string; file: File }>;
}

class OperationsService {
  async templates(filters: Record<string, string | boolean | undefined> = {}) {
    return (
      await api.get<OperationTemplate[]>("/operations/templates", {
        params: filters,
      })
    ).data;
  }
  async records(filters: Record<string, string | number | undefined> = {}) {
    return (
      await api.get<OperationRecord[]>("/operations/records", {
        params: filters,
      })
    ).data;
  }
  async createTemplate(data: TemplateInput) {
    return (await api.post<OperationTemplate>("/operations/templates", data))
      .data;
  }
  async createVersion(id: number, data: TemplateInput) {
    return (
      await api.post<OperationTemplate>(
        `/operations/templates/${id}/versions`,
        data,
      )
    ).data;
  }
  async setActive(id: number, active: boolean) {
    return (
      await api.patch<OperationTemplate>(`/operations/templates/${id}/active`, {
        active,
      })
    ).data;
  }
  async deleteTemplate(id: number) {
    return (await api.delete(`/operations/templates/${id}`)).data;
  }
  async uploadFile(id: number, kind: "image" | "excel", file: File) {
    const form = new FormData();
    form.append("file", file);
    return (
      await api.post<OperationTemplate>(
        `/operations/templates/${id}/files`,
        form,
        {
          params: { kind },
          headers: { "Content-Type": "multipart/form-data" },
        },
      )
    ).data;
  }
  async createRecord(data: RecordInput) {
    return (await api.post<OperationRecord>("/operations/records", data)).data;
  }
  async uploadPhoto(id: number, itemId: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    return (
      await api.post<OperationRecord>(
        `/operations/records/${id}/photos`,
        form,
        {
          params: { itemId },
          headers: { "Content-Type": "multipart/form-data" },
        },
      )
    ).data;
  }
  async record(id: number) {
    return (await api.get<OperationRecord>(`/operations/records/${id}`)).data;
  }
  async deleteRecord(id: number) {
    return (await api.delete(`/operations/records/${id}`)).data;
  }
  async export(id: number, format: "pdf" | "xlsx") {
    const blob = (
      await api.get<Blob>(`/operations/records/${id}.${format}`, {
        responseType: "blob",
      })
    ).data;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `operaciones-${id}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

export const operationsService = new OperationsService();
