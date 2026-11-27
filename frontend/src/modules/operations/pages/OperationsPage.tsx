/**
 * OperationsPage
 * ─────────────────────────────────────────────────────────────────────────────
 * Dos paneles:
 *  · Formularios  – catálogo de plantillas que los admins/operadores gestionan.
 *  · Registros    – agrupados por plantilla (equipo), con imagen de portada,
 *                   cada grupo muestra todos los registros listos para descargar.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FilePlus2,
  Filter,
  HardHat,
  Image,
  PenLine,
  Search,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/modules/auth/contexts/AuthContexts";
import {
  operationsService,
  type RecordInput,
  type TemplateInput,
} from "../services/operations.service";
import type {
  ChecklistField,
  OperationFrequency,
  OperationRecord,
  OperationSignatureField,
  OperationTemplate,
} from "../types/operations.types";

// ─── constants ────────────────────────────────────────────────────────────────

const FREQUENCIES: OperationFrequency[] = [
  "DIARIO",
  "SEMANAL",
  "QUINCENAL",
  "MENSUAL",
  "ESPECIFICO",
];
const FREQUENCY_LABEL: Record<OperationFrequency, string> = {
  DIARIO: "Diario",
  SEMANAL: "Semanal",
  QUINCENAL: "Quincenal",
  MENSUAL: "Mensual",
  ESPECIFICO: "Específico",
};

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const today = new Date().toISOString().slice(0, 10);

// ─── helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString(
    "es-PE",
    { day: "2-digit", month: "short", year: "numeric" },
  );
}

// ─── main page ────────────────────────────────────────────────────────────────

type Panel = "forms" | "records";

export function OperationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role?.code === "ADMIN_OPERACIONES";
  const canManage = isAdmin || user?.role?.code === "OPERADOR";

  const [panel, setPanel] = useState<Panel>("forms");
  const [showArchived, setShowArchived] = useState(false);
  const [templates, setTemplates] = useState<OperationTemplate[]>([]);
  const [records, setRecords] = useState<OperationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // catalog filters
  const [search, setSearch] = useState("");
  const [filterFreq, setFilterFreq] = useState("");
  const [filterCat, setFilterCat] = useState("");

  // records panel
  const [selectedTemplate, setSelectedTemplate] =
    useState<OperationTemplate | null>(null);
  const [recFilters, setRecFilters] = useState({
    mine: "",
    equipmentCode: "",
    from: "",
    to: "",
  });

  // modals
  const [registerTpl, setRegisterTpl] = useState<OperationTemplate | null>(null);
  const [editingTpl, setEditingTpl] = useState<OperationTemplate | null | false>(false);
  const [saving, setSaving] = useState(false);

  // ── data loading ────────────────────────────────────────────────────────────

  const loadAll = useCallback(async () => {
    const [tpl, rec] = await Promise.all([
      operationsService.templates({
        includeInactive: Boolean(isAdmin && showArchived),
      }),
      operationsService.records(),
    ]);
    setTemplates(tpl);
    setRecords(rec);
  }, [isAdmin, showArchived]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadAll()
      .then(() => { if (alive) setError(""); })
      .catch(() => { if (alive) setError("No se pudo cargar el módulo. Verifica tu conexión."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [loadAll]);

  async function refresh() {
    try { await loadAll(); setError(""); } catch { setError("Error al actualizar."); }
  }

  // ── derived data ─────────────────────────────────────────────────────────────

  const categories = useMemo(
    () => [...new Set(templates.map((t) => t.category))].sort(),
    [templates],
  );

  const filteredTemplates = useMemo(() =>
    templates.filter((t) => {
      const q = `${t.code} ${t.title}`.toLowerCase();
      return (
        q.includes(search.toLowerCase()) &&
        (!filterFreq || t.frequency === filterFreq) &&
        (!filterCat || t.category === filterCat) &&
        (showArchived || t.active)
      );
    }),
    [templates, search, filterFreq, filterCat, showArchived],
  );

  // For records panel: group by templateId
  const recordsByTemplate = useMemo(() => {
    const map = new Map<number, OperationRecord[]>();
    for (const rec of records) {
      const list = map.get(rec.template.id) ?? [];
      list.push(rec);
      map.set(rec.template.id, list);
    }
    return map;
  }, [records]);

  // templates that have at least one record
  const templatesWithRecords = useMemo(() => {
    return templates.filter((t) => recordsByTemplate.has(t.id));
  }, [templates, recordsByTemplate]);

  // filter records for the detail view
  const filteredDetailRecords = useMemo(() => {
    if (!selectedTemplate) return [];
    const list = recordsByTemplate.get(selectedTemplate.id) ?? [];
    return list.filter((r) => {
      return (
        (!recFilters.mine || (r.mine ?? "").toLowerCase().includes(recFilters.mine.toLowerCase())) &&
        (!recFilters.equipmentCode || (r.equipmentCode ?? "").toLowerCase().includes(recFilters.equipmentCode.toLowerCase())) &&
        (!recFilters.from || r.inspectionDate >= recFilters.from) &&
        (!recFilters.to || r.inspectionDate <= recFilters.to)
      );
    });
  }, [selectedTemplate, recordsByTemplate, recFilters]);

  // ── actions ──────────────────────────────────────────────────────────────────

  async function saveRecord(input: RecordInput) {
    setSaving(true);
    try {
      const { photos = [], ...payload } = input;
      const rec = await operationsService.createRecord(payload);
      setRegisterTpl(null);
      setPanel("records");
      for (const p of photos)
        await operationsService.uploadPhoto(rec.id, p.itemId, p.file).catch(() => null);
      await refresh();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "No se pudo guardar la inspección.");
    } finally {
      setSaving(false);
    }
  }

  async function saveTemplate(input: TemplateInput, image?: File, excel?: File, prevId?: number) {
    setSaving(true);
    try {
      if (!prevId && !excel) throw new Error("Sube el Excel base del formato.");
      const tpl = prevId
        ? await operationsService.createVersion(prevId, input)
        : await operationsService.createTemplate(input);
      if (image) await operationsService.uploadFile(tpl.id, "image", image);
      if (excel) await operationsService.uploadFile(tpl.id, "excel", excel);
      setEditingTpl(false);
      await refresh();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "No se pudo guardar la plantilla.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTemplate(tpl: OperationTemplate) {
    try { await operationsService.setActive(tpl.id, !tpl.active); await refresh(); }
    catch { setError("No se pudo cambiar el estado."); }
  }

  // ── render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full w-full flex-col">
      {/* ── TOP BAR ───────────────────────────────────────────────────────── */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* title */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#17345B]">
              <ClipboardCheck size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-none">Operaciones</h1>
              <p className="text-xs text-slate-500 mt-0.5">Checklists e inspecciones</p>
            </div>
          </div>

          {/* panel tabs */}
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm font-medium">
            <button
              onClick={() => { setPanel("forms"); setSelectedTemplate(null); }}
              className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 transition-all ${
                panel === "forms"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <FileSpreadsheet size={15} />
              Formularios
              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-xs font-bold text-slate-600">
                {templates.filter((t) => t.active).length}
              </span>
            </button>
            <button
              onClick={() => { setPanel("records"); setSelectedTemplate(null); }}
              className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 transition-all ${
                panel === "records"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <ClipboardList size={15} />
              Registros
              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-xs font-bold text-slate-600">
                {records.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ── ERROR ─────────────────────────────────────────────────────────── */}
      {error && (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:mx-6">
          <div className="flex items-center gap-2">
            <XCircle size={15} className="shrink-0" />
            {error}
          </div>
          <button onClick={() => setError("")} className="rounded p-0.5 hover:bg-red-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── CONTENT ───────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6">

        {/* ══ PANEL: FORMULARIOS ══════════════════════════════════════════ */}
        {panel === "forms" && (
          <div className="space-y-4">
            {/* toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              {/* search */}
              <div className="relative min-w-48 flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#17345B] focus:ring-2 focus:ring-[#17345B]/10"
                  placeholder="Buscar por código o nombre…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* freq filter */}
              <div className="flex items-center gap-1.5">
                <Filter size={14} className="text-slate-400" />
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-[#17345B]"
                  value={filterFreq}
                  onChange={(e) => setFilterFreq(e.target.value)}
                >
                  <option value="">Todas las frecuencias</option>
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>
                  ))}
                </select>
              </div>

              {/* category filter */}
              <select
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-[#17345B]"
                value={filterCat}
                onChange={(e) => setFilterCat(e.target.value)}
              >
                <option value="">Todas las categorías</option>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>

              {/* archived toggle */}
              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 select-none">
                  <span
                    onClick={() => setShowArchived(!showArchived)}
                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${showArchived ? "bg-[#17345B]" : "bg-slate-200"}`}
                  >
                    <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${showArchived ? "translate-x-4" : "translate-x-0"}`} />
                  </span>
                  Archivados
                </label>
              )}

              {/* new template */}
              {canManage && (
                <button
                  onClick={() => setEditingTpl(null)}
                  className="ml-auto flex items-center gap-1.5 rounded-lg border border-[#17345B] bg-[#17345B] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1a3f6b]"
                >
                  <FilePlus2 size={15} />
                  Nueva plantilla
                </button>
              )}
            </div>

            {/* grid */}
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-56 animate-pulse rounded-xl bg-slate-200" />
                ))}
              </div>
            ) : filteredTemplates.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck size={32} className="text-slate-300" />}
                title="No hay formularios"
                description={canManage ? "Crea una plantilla para comenzar." : "Cambia los filtros para ver resultados."}
                action={canManage ? (
                  <button
                    onClick={() => setEditingTpl(null)}
                    className="mt-3 flex items-center gap-1.5 rounded-lg bg-[#17345B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a3f6b]"
                  >
                    <FilePlus2 size={15} />
                    Nueva plantilla
                  </button>
                ) : undefined}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredTemplates.map((tpl) => (
                  <TemplateCard
                    key={tpl.id}
                    template={tpl}
                    recordCount={recordsByTemplate.get(tpl.id)?.length ?? 0}
                    canManage={canManage}
                    isAdmin={Boolean(isAdmin)}
                    onRegister={() => setRegisterTpl(tpl)}
                    onEdit={() => setEditingTpl(tpl)}
                    onToggle={() => void toggleTemplate(tpl)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══ PANEL: REGISTROS ════════════════════════════════════════════ */}
        {panel === "records" && !selectedTemplate && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                {templatesWithRecords.length === 0
                  ? "Aún no hay registros."
                  : `${templatesWithRecords.length} tipo${templatesWithRecords.length !== 1 ? "s" : ""} de registro · ${records.length} inspecciones en total`}
              </p>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-52 animate-pulse rounded-xl bg-slate-200" />
                ))}
              </div>
            ) : templatesWithRecords.length === 0 ? (
              <EmptyState
                icon={<ClipboardList size={32} className="text-slate-300" />}
                title="Sin registros todavía"
                description="Las inspecciones guardadas aparecerán aquí agrupadas por equipo."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {templatesWithRecords.map((tpl) => (
                  <RecordGroupCard
                    key={tpl.id}
                    template={tpl}
                    records={recordsByTemplate.get(tpl.id) ?? []}
                    onClick={() => {
                      setSelectedTemplate(tpl);
                      setRecFilters({ mine: "", equipmentCode: "", from: "", to: "" });
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══ PANEL: DETALLE DE REGISTROS ════════════════════════════════ */}
        {panel === "records" && selectedTemplate && (
          <div className="space-y-4">
            {/* breadcrumb / back */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setSelectedTemplate(null)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                <ChevronLeft size={15} />
                Registros
              </button>
              <span className="text-sm text-slate-400">/</span>
              <span className="text-sm font-semibold text-slate-700">
                {selectedTemplate.code} · {selectedTemplate.title}
              </span>
            </div>

            {/* filter bar */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
              <input
                type="text"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none focus:border-[#17345B]"
                placeholder="Unidad minera"
                value={recFilters.mine}
                onChange={(e) => setRecFilters({ ...recFilters, mine: e.target.value })}
              />
              <input
                type="text"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none focus:border-[#17345B]"
                placeholder="Equipo"
                value={recFilters.equipmentCode}
                onChange={(e) => setRecFilters({ ...recFilters, equipmentCode: e.target.value })}
              />
              <div className="flex items-center gap-1 text-xs text-slate-500">
                Desde
                <input
                  type="date"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm outline-none focus:border-[#17345B]"
                  value={recFilters.from}
                  onChange={(e) => setRecFilters({ ...recFilters, from: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-1 text-xs text-slate-500">
                Hasta
                <input
                  type="date"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm outline-none focus:border-[#17345B]"
                  value={recFilters.to}
                  onChange={(e) => setRecFilters({ ...recFilters, to: e.target.value })}
                />
              </div>
              {Object.values(recFilters).some(Boolean) && (
                <button
                  onClick={() => setRecFilters({ mine: "", equipmentCode: "", from: "", to: "" })}
                  className="ml-auto text-xs text-slate-400 hover:text-slate-600"
                >
                  Limpiar
                </button>
              )}
              <span className="ml-auto text-xs text-slate-400">
                {filteredDetailRecords.length} resultado{filteredDetailRecords.length !== 1 ? "s" : ""}
              </span>
            </div>

            {/* records table / list */}
            {filteredDetailRecords.length === 0 ? (
              <EmptyState
                icon={<CalendarDays size={32} className="text-slate-300" />}
                title="Sin registros"
                description="No hay inspecciones que coincidan con los filtros aplicados."
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Fecha</th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Mina</th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Equipo</th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Turno</th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Inspector</th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-600">Estado</th>
                      <th className="px-4 py-3 text-right font-semibold text-slate-600">Descargar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDetailRecords.map((rec) => (
                      <RecordRow key={rec.id} record={rec} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── MODALS ────────────────────────────────────────────────────────── */}
      {registerTpl && (
        <RecordModal
          template={registerTpl}
          mineDefault={user?.warehouse?.name ?? ""}
          lockMine={!isAdmin}
          saving={saving}
          onClose={() => setRegisterTpl(null)}
          onSave={saveRecord}
        />
      )}
      {editingTpl !== false && canManage && (
        <TemplateModal
          template={editingTpl ?? undefined}
          mineName={user?.warehouse?.name ?? ""}
          isAdmin={Boolean(isAdmin)}
          saving={saving}
          onClose={() => setEditingTpl(false)}
          onSave={(input, img, excel) =>
            saveTemplate(input, img, excel, editingTpl ? editingTpl.id : undefined)
          }
        />
      )}
    </div>
  );
}

// ─── template card ────────────────────────────────────────────────────────────

function TemplateCard({
  template,
  recordCount,
  canManage,
  isAdmin,
  onRegister,
  onEdit,
  onToggle,
}: {
  template: OperationTemplate;
  recordCount: number;
  canManage: boolean;
  isAdmin: boolean;
  onRegister: () => void;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <article
      className={`flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm transition hover:shadow-md ${
        template.active ? "border-slate-200" : "border-slate-200 opacity-60"
      }`}
    >
      {/* cover image */}
      <div className="relative h-36 w-full overflow-hidden bg-slate-100">
        {template.referenceImageUrl ? (
          <img
            src={`${API_BASE}${template.referenceImageUrl}`}
            alt={template.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <HardHat size={40} className="text-slate-300" />
          </div>
        )}
        {/* badges overlay */}
        <div className="absolute bottom-2 left-2 flex flex-wrap gap-1">
          <span className="rounded-md bg-white/90 px-2 py-0.5 text-xs font-bold text-slate-700 shadow-sm">
            {FREQUENCY_LABEL[template.frequency]}
          </span>
          {!template.active && (
            <span className="rounded-md bg-slate-700/80 px-2 py-0.5 text-xs font-bold text-white">
              Archivada
            </span>
          )}
        </div>
        {recordCount > 0 && (
          <div className="absolute right-2 top-2 rounded-md bg-[#17345B]/90 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
            {recordCount} registro{recordCount !== 1 ? "s" : ""}
          </div>
        )}
      </div>

      {/* body */}
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-xs font-bold text-slate-400 tracking-wider">
          {template.code} &nbsp;·&nbsp; v{template.version}
        </p>
        <h2 className="mt-1 text-sm font-bold leading-snug text-slate-900 line-clamp-2">
          {template.title}
        </h2>
        <p className="mt-1 text-xs text-slate-500">{template.category}</p>
        {isAdmin && template.mine && (
          <p className="mt-0.5 text-xs text-slate-400">{template.mine}</p>
        )}

        <div className="mt-auto pt-3 flex gap-1.5">
          {template.active && (
            <button
              onClick={onRegister}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#17345B] py-2 text-xs font-semibold text-white transition hover:bg-[#1a3f6b]"
            >
              <PenLine size={13} />
              Registrar
            </button>
          )}
          {canManage && (
            <>
              <button
                onClick={onEdit}
                title="Reemplazar formato"
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-slate-500 transition hover:bg-slate-50"
              >
                <FileSpreadsheet size={14} />
              </button>
              <button
                onClick={onToggle}
                title={template.active ? "Archivar" : "Restaurar"}
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-slate-500 transition hover:bg-slate-50"
              >
                {template.active ? <Archive size={14} /> : <Check size={14} />}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

// ─── record group card ────────────────────────────────────────────────────────

function RecordGroupCard({
  template,
  records,
  onClick,
}: {
  template: OperationTemplate;
  records: OperationRecord[];
  onClick: () => void;
}) {
  const lastDate = records[0]?.inspectionDate ?? "";
  const observed = records.filter((r) => r.hasObservations).length;

  return (
    <button
      onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:shadow-md hover:border-slate-300 focus:outline-none"
    >
      {/* cover */}
      <div className="relative h-36 w-full overflow-hidden bg-slate-100">
        {template.referenceImageUrl ? (
          <img
            src={`${API_BASE}${template.referenceImageUrl}`}
            alt={template.title}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <HardHat size={40} className="text-slate-300" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between">
          <span className="rounded-md bg-white/95 px-2 py-0.5 text-xs font-bold text-slate-800 shadow-sm">
            {records.length} registro{records.length !== 1 ? "s" : ""}
          </span>
          {observed > 0 && (
            <span className="flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 shadow-sm">
              <AlertTriangle size={10} />
              {observed} obs.
            </span>
          )}
        </div>
      </div>

      {/* info */}
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-xs font-bold text-slate-400 tracking-wider">
          {template.code}
        </p>
        <h3 className="mt-1 text-sm font-bold leading-snug text-slate-900 line-clamp-2">
          {template.title}
        </h3>
        {lastDate && (
          <p className="mt-auto pt-2 flex items-center gap-1 text-xs text-slate-400">
            <CalendarDays size={12} />
            Último: {fmtDate(lastDate)}
          </p>
        )}
      </div>
    </button>
  );
}

// ─── record row (tabla) ───────────────────────────────────────────────────────

function RecordRow({ record }: { record: OperationRecord }) {
  const [downloading, setDownloading] = useState<"pdf" | "xlsx" | null>(null);

  async function download(fmt: "pdf" | "xlsx") {
    setDownloading(fmt);
    try { await operationsService.export(record.id, fmt); }
    finally { setDownloading(null); }
  }

  return (
    <tr className="transition hover:bg-slate-50/60">
      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-700">
        {fmtDate(record.inspectionDate)}
      </td>
      <td className="px-4 py-2.5 text-sm text-slate-700">{record.mine || "—"}</td>
      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{record.equipmentCode || "—"}</td>
      <td className="px-4 py-2.5 text-sm text-slate-700">{record.shift || "—"}</td>
      <td className="px-4 py-2.5 text-sm text-slate-700">
        {record.user.firstName} {record.user.lastName}
      </td>
      <td className="px-4 py-2.5">
        {record.hasObservations ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
            <AlertTriangle size={10} /> OBSERVADO
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 size={10} /> OK
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right">
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => void download("pdf")}
            disabled={!!downloading}
            className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={12} />
            {downloading === "pdf" ? "…" : "PDF"}
          </button>
          <button
            onClick={() => void download("xlsx")}
            disabled={!!downloading}
            className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={12} />
            {downloading === "xlsx" ? "…" : "Excel"}
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── empty state ──────────────────────────────────────────────────────────────

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
      <div className="mb-3">{icon}</div>
      <p className="font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-slate-400">{description}</p>
      {action}
    </div>
  );
}

// ─── record modal ─────────────────────────────────────────────────────────────

function RecordModal({
  template,
  mineDefault,
  lockMine,
  saving,
  onClose,
  onSave,
}: {
  template: OperationTemplate;
  mineDefault: string;
  lockMine: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (input: RecordInput) => void;
}) {
  const headerFields = template.configuration.headerFields?.length
    ? template.configuration.headerFields
    : [
        { id: "mine", label: "Unidad minera" },
        { id: "work", label: "Obra" },
        { id: "labor", label: "Labor" },
        { id: "shift", label: "Turno" },
        { id: "equipmentCode", label: "Código de equipo" },
      ];

  const [header, setHeader] = useState<Record<string, string>>({
    mine: mineDefault,
    work: "",
    labor: "",
    shift: "",
    equipmentCode: "",
  });
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [inspectionDate, setInspectionDate] = useState(today);
  const [activeSignature, setActiveSignature] =
    useState<OperationSignatureField | null>(null);
  const [extraSigFields, setExtraSigFields] = useState<OperationSignatureField[]>([]);
  const [newSigName, setNewSigName] = useState("");

  const sections = template.configuration.sections ?? [];
  const signatureFields: OperationSignatureField[] =
    template.configuration.signatureFields?.length
      ? template.configuration.signatureFields
      : (template.configuration.requiredSignatures ?? []).map((label) => ({
          id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          label,
          required: true,
        }));
  const allSigFields = [...signatureFields, ...extraSigFields];

  const fixedTexts = [
    ...new Set(
      (template.configuration.fixedTexts ?? [])
        .flatMap((t) => t.split("|"))
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];

  function updateAnswer(key: string, patch: Record<string, unknown>) {
    setAnswers((prev) => ({ ...prev, [key]: { ...(prev[key] ?? {}), ...patch } }));
  }

  /** Clear a signature for a given field id */
  function clearSignature(id: string) {
    setAnswers((prev) => ({
      ...prev,
      signatures: { ...(prev.signatures ?? {}), [id]: undefined },
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const reqHeader = headerFields.filter(
      (f) => (f as any).required && !header[f.id]?.trim(),
    );
    if (reqHeader.length) {
      window.alert(`Completa: ${reqHeader.map((f) => f.label).join(", ")}`);
      return;
    }
    const missingSig = signatureFields.find(
      (f) => f.required && !answers.signatures?.[f.id],
    );
    if (missingSig) {
      window.alert(`Registra la firma de "${missingSig.label}".`);
      return;
    }

    const photos = sections.flatMap((sec) =>
      sec.items.flatMap((item) =>
        answers[item.id]?.photoFile
          ? [{ itemId: item.id, file: answers[item.id].photoFile as File }]
          : [],
      ),
    );

    const cleanAnswers = Object.fromEntries(
      Object.entries(answers).map(([k, v]) => {
        if (!v || typeof v !== "object" || !("photoFile" in v)) return [k, v];
        const { photoFile: _, ...rest } = v as Record<string, unknown>;
        return [k, rest];
      }),
    );

    const metaKeys = new Set(["mine", "work", "labor", "shift", "equipmentCode"]);
    const extras = Object.fromEntries(
      Object.entries(header).filter(([k]) => !metaKeys.has(k)),
    );
    const dynLabels = Object.fromEntries(extraSigFields.map((f) => [f.id, f.label]));

    onSave({
      templateId: template.id,
      mine: header.mine,
      work: header.work,
      labor: header.labor,
      shift: header.shift,
      equipmentCode: header.equipmentCode,
      inspectionDate,
      answers: {
        ...cleanAnswers,
        ...extras,
        signatureLabels: { ...(cleanAnswers.signatureLabels ?? {}), ...dynLabels },
      },
      photos,
    });
  }

  return (
    <ModalShell
      title={`${template.code} · ${template.title}`}
      subtitle="Registrar inspección"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* fixed texts */}
        {fixedTexts.length > 0 && (
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
            {fixedTexts.map((t) => <p key={t}>{t}</p>)}
          </div>
        )}

        {/* reference image */}
        {template.referenceImageUrl && (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <img
              src={`${API_BASE}${template.referenceImageUrl}`}
              alt="Referencia"
              className="mx-auto max-h-56 object-contain"
            />
          </div>
        )}

        {/* general info */}
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
            Información general
          </legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              Fecha *
              <input
                type="date"
                required
                value={inspectionDate}
                onChange={(e) => setInspectionDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            {headerFields.map((field) => (
              <label key={field.id} className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                {field.label}
                <input
                  type={(field as any).type === "NUMBER" ? "number" : "text"}
                  value={header[field.id] ?? (/mina|unidad/i.test(field.label) ? mineDefault : "")}
                  readOnly={lockMine && /mina|unidad/i.test(field.label)}
                  onChange={(e) => setHeader({ ...header, [field.id]: e.target.value })}
                  className={INPUT_CLASS + (lockMine && /mina|unidad/i.test(field.label) ? " bg-slate-50" : "")}
                />
              </label>
            ))}
          </div>
        </fieldset>

        {/* checklist sections */}
        {sections.map((sec, si) => (
          <fieldset key={`${sec.title}-${si}`} className="rounded-xl border border-slate-200">
            <legend className="ml-3 px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
              {sec.title}
            </legend>
            <div className="divide-y divide-slate-100">
              {sec.items.map((item, ii) => (
                <ChecklistItem
                  key={`${item.id}-${ii}`}
                  item={item}
                  answer={answers[item.id] ?? {}}
                  onChange={(patch) => updateAnswer(item.id, patch)}
                />
              ))}
            </div>
          </fieldset>
        ))}

        {/* signatures */}
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
            Firmas
          </legend>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="text"
              className={INPUT_CLASS + " flex-1 min-w-40"}
              placeholder="Nombre o cargo del firmante adicional…"
              value={newSigName}
              onChange={(e) => setNewSigName(e.target.value)}
            />
            <button
              type="button"
              disabled={!newSigName.trim()}
              onClick={() => {
                const label = newSigName.trim();
                setExtraSigFields((c) => [...c, { id: `extra-${Date.now()}`, label, required: false }]);
                setNewSigName("");
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              + Agregar
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {allSigFields.map((field) => {
              const sig = answers.signatures?.[field.id];
              return (
                <div
                  key={field.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{field.label}</p>
                      <p className="text-xs text-slate-400">{field.required ? "Obligatoria" : "Opcional"}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveSignature(field)}
                        className="rounded-lg bg-[#17345B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3f6b]"
                      >
                        {sig ? "Cambiar" : "Firmar"}
                      </button>
                      {sig && (
                        <button
                          type="button"
                          onClick={() => clearSignature(field.id)}
                          title="Borrar firma"
                          className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-red-500 hover:bg-red-50"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  {sig ? (
                    <img
                      src={sig}
                      alt={`Firma de ${field.label}`}
                      className="mt-2 h-14 w-full rounded-lg border border-slate-200 bg-white object-contain"
                    />
                  ) : (
                    <div className="mt-2 flex h-14 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-400">
                      Sin firma
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>

        {/* footer */}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-[#17345B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1a3f6b] disabled:opacity-50"
          >
            {saving ? (
              <>
                <Spinner /> Guardando…
              </>
            ) : (
              <>
                <Check size={15} /> Guardar inspección
              </>
            )}
          </button>
        </div>
      </form>

      {activeSignature && (
        <SignatureDialog
          field={activeSignature}
          onCancel={() => setActiveSignature(null)}
          onSave={(data) => {
            setAnswers((prev) => ({
              ...prev,
              signatures: { ...(prev.signatures ?? {}), [activeSignature.id]: data },
            }));
            setActiveSignature(null);
          }}
        />
      )}
    </ModalShell>
  );
}

// ─── checklist item ───────────────────────────────────────────────────────────

function ChecklistItem({
  item,
  answer,
  onChange,
}: {
  item: ChecklistField;
  answer: Record<string, any>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const outOfRange =
    item.type === "NUMBER" &&
    answer.value !== undefined &&
    ((item.min !== undefined && Number(answer.value) < item.min) ||
      (item.max !== undefined && Number(answer.value) > item.max));

  const [photoName, setPhotoName] = useState("");

  async function setPhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { window.alert("Selecciona una imagen."); return; }
    if (file.size > 5 * 1024 * 1024) { window.alert("Máximo 5 MB."); return; }
    setPhotoName(file.name);
    onChange({ photoFile: file });
  }

  const statusOpts = item.statusOptions?.length ? item.statusOptions : ["BUENO", "MALO", "N/A"];

  function statusClass(status: string) {
    if (answer.status !== status)
      return "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50";
    const u = status.toUpperCase();
    if (["MALO", "M"].includes(u)) return "bg-red-600 text-white border-red-600";
    if (["BUENO", "B"].includes(u)) return "bg-emerald-600 text-white border-emerald-600";
    return "bg-slate-600 text-white border-slate-600";
  }

  return (
    <div className="p-4 hover:bg-slate-50/50">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex-1">
          <p className="text-sm font-semibold text-slate-800">
            {item.label}
            {item.required && <span className="ml-1 text-red-500">*</span>}
          </p>

          {/* CHECK */}
          {(!item.type || item.type === "CHECK") && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {statusOpts.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => onChange({ status: s })}
                  className={`min-h-9 rounded-lg border px-4 text-xs font-bold transition ${statusClass(s)}`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* NUMBER */}
          {item.type === "NUMBER" && (
            <div className="mt-2 max-w-xs">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={answer.value ?? ""}
                  onChange={(e) => onChange({ value: e.target.value })}
                  className={INPUT_CLASS + (outOfRange ? " border-amber-400 bg-amber-50" : "")}
                />
                {item.unit && (
                  <span className="rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
                    {item.unit}
                  </span>
                )}
              </div>
              {(item.min !== undefined || item.max !== undefined) && (
                <p className="mt-1 text-xs text-slate-400">
                  Rango: {item.min ?? "—"} – {item.max ?? "—"}
                </p>
              )}
              {outOfRange && (
                <p className="mt-1 flex items-center gap-1 text-xs font-bold text-amber-700">
                  <AlertTriangle size={11} /> Fuera del rango
                </p>
              )}
            </div>
          )}

          {/* TEXT */}
          {item.type === "TEXT" && (
            <input
              type="text"
              value={answer.value ?? ""}
              onChange={(e) => onChange({ value: e.target.value })}
              className={INPUT_CLASS + " mt-2 max-w-xl"}
            />
          )}
        </div>

        {/* photo upload */}
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2 text-xs text-slate-400 transition hover:border-slate-300 hover:text-slate-600">
          <Image size={15} />
          Foto
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void setPhoto(e.target.files?.[0])}
          />
          {photoName && (
            <span className="max-w-24 truncate text-xs font-semibold text-[#17345B]">
              {photoName}
            </span>
          )}
        </label>
      </div>

      {/* observation */}
      <textarea
        className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#17345B] focus:ring-2 focus:ring-[#17345B]/10"
        rows={2}
        placeholder="Observación o acción correctiva (opcional)"
        value={answer.observation ?? ""}
        onChange={(e) => onChange({ observation: e.target.value })}
      />
    </div>
  );
}

// ─── signature dialog ─────────────────────────────────────────────────────────

function SignatureDialog({
  field,
  onSave,
  onCancel,
}: {
  field: OperationSignatureField;
  onSave: (data: string) => void;
  onCancel: () => void;
}) {
  const [signature, setSignature] = useState("");
  return (
    <ModalShell
      title={`Firma · ${field.label}`}
      subtitle="Dibuja tu firma dentro del recuadro."
      onClose={onCancel}
    >
      <div className="space-y-4">
        <SignatureCanvas label={field.label} onChange={setSignature} />
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!signature}
            onClick={() => onSave(signature)}
            className="flex items-center gap-2 rounded-lg bg-[#17345B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1a3f6b] disabled:opacity-40"
          >
            <Check size={14} />
            Confirmar firma
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

// ─── signature canvas ─────────────────────────────────────────────────────────

function SignatureCanvas({
  label,
  onChange,
}: {
  label: string;
  onChange: (data: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  function getPoint(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function onDown(e: PointerEvent<HTMLCanvasElement>) {
    drawing.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function onUp() {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(canvasRef.current?.toDataURL("image/png") ?? "");
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    onChange("");
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <button
          type="button"
          onClick={clear}
          className="text-xs font-semibold text-red-500 hover:text-red-700"
        >
          Limpiar
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={900}
        height={240}
        className="h-36 w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <p className="mt-1 text-xs text-slate-400">
        Firma con el dedo o el ratón. Usa "Limpiar" para volver a intentarlo.
      </p>
    </div>
  );
}

// ─── template modal ───────────────────────────────────────────────────────────

function TemplateModal({
  template,
  mineName,
  isAdmin,
  saving,
  onClose,
  onSave,
}: {
  template?: OperationTemplate;
  mineName: string;
  isAdmin: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (input: TemplateInput, image?: File, excel?: File) => void;
}) {
  const [code, setCode] = useState(template?.code ?? "");
  const [title, setTitle] = useState(template?.title ?? "");
  const [version, setVersion] = useState(
    template ? nextVersion(template.version) : "00",
  );
  const [frequency, setFrequency] = useState<OperationFrequency>(
    template?.frequency ?? "DIARIO",
  );
  const [category, setCategory] = useState(template?.category ?? "");
  const [sigFields, setSigFields] = useState<OperationSignatureField[]>(
    template?.configuration.signatureFields ??
      defaultSignatureFields(template?.code ?? "", template?.title ?? ""),
  );
  const [sigTouched, setSigTouched] = useState(
    Boolean(template?.configuration.signatureFields?.length),
  );
  const [image, setImage] = useState<File>();
  const [excel, setExcel] = useState<File>();

  function updateIdentity(c: string, t: string) {
    if (!sigTouched) setSigFields(defaultSignatureFields(c, t));
  }

  function updateSig(idx: number, patch: Partial<OperationSignatureField>) {
    setSigTouched(true);
    setSigFields((cur) =>
      cur.map((f, i) => {
        if (i !== idx) return f;
        const nextLabel = patch.label ?? f.label;
        return {
          ...f,
          ...patch,
          id: patch.label ? nextLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") : f.id,
        };
      }),
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave(
      {
        code,
        title,
        version,
        frequency,
        category,
        configuration: {
          ...(template?.configuration ?? {}),
          signatureFields: sigFields,
          requiredSignatures: sigFields.filter((f) => f.required).map((f) => f.label),
        },
      } as TemplateInput,
      image,
      excel,
    );
  }

  return (
    <ModalShell
      title={template ? `Reemplazar ${template.code}` : "Nuevo formato"}
      subtitle="Al guardar se reemplazará el formato vigente con este código."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Código *
            <input
              required
              maxLength={40}
              value={code}
              onChange={(e) => { const v = e.target.value.toUpperCase(); setCode(v); updateIdentity(v, title); }}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Versión *
            <input
              required
              maxLength={10}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
            Nombre del formato *
            <input
              required
              maxLength={250}
              value={title}
              onChange={(e) => { setTitle(e.target.value); updateIdentity(code, e.target.value); }}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Frecuencia
            <select
              className={INPUT_CLASS}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as OperationFrequency)}
            >
              {FREQUENCIES.map((f) => <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Categoría *
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="SSOMA, Perforación…"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        {/* hint */}
        <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-slate-400" />
          <span>
            El Excel base define automáticamente las secciones e ítems del checklist.
            {!isAdmin && mineName && (
              <> Este formato quedará asignado a <strong>{mineName}</strong>.</>
            )}
            {template?.configuration.sections && (
              <> Formato actual: <strong>
                {template.configuration.sections.reduce((n, s) => n + s.items.length, 0)}
              </strong> ítems detectados.</>
            )}
          </span>
        </div>

        {/* signatures */}
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Firmas
            </legend>
            <button
              type="button"
              onClick={() => {
                setSigTouched(true);
                setSigFields((c) => [
                  ...c,
                  { id: `firmante-${c.length + 1}`, label: "Nuevo firmante", required: false },
                ]);
              }}
              className="text-xs font-semibold text-[#17345B] hover:underline"
            >
              + Agregar firmante
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {sigFields.map((f, i) => (
              <div
                key={`${f.id}-${i}`}
                className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center"
              >
                <input
                  aria-label="Nombre"
                  value={f.label}
                  onChange={(e) => updateSig(i, { label: e.target.value })}
                  className={INPUT_CLASS}
                />
                <label className="flex items-center gap-1.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => updateSig(i, { required: e.target.checked })}
                  />
                  Obligatoria
                </label>
                <button
                  type="button"
                  onClick={() => { setSigTouched(true); setSigFields((c) => c.filter((_, idx) => idx !== i)); }}
                  className="text-xs font-semibold text-red-500 hover:text-red-700"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        </fieldset>

        {/* uploads */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-dashed border-slate-200 p-4 text-sm transition hover:border-slate-300">
            <span className="flex items-center gap-2 font-medium text-slate-700">
              <Image size={15} className="text-slate-400" />
              Imagen de portada
            </span>
            <span className="text-xs text-slate-400">PNG o JPG (opcional)</span>
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => setImage(e.target.files?.[0])}
            />
            {image && <span className="truncate text-xs font-semibold text-[#17345B]">✓ {image.name}</span>}
          </label>
          <label className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-dashed border-slate-200 p-4 text-sm transition hover:border-slate-300">
            <span className="flex items-center gap-2 font-medium text-slate-700">
              <FileSpreadsheet size={15} className="text-slate-400" />
              Excel base (.xlsx)
            </span>
            <span className="text-xs text-slate-400">{template ? "Opcional: actualizar" : "Obligatorio"}</span>
            <input
              type="file"
              required={!template}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => setExcel(e.target.files?.[0])}
            />
            {excel && <span className="truncate text-xs font-semibold text-[#17345B]">✓ {excel.name}</span>}
          </label>
        </div>

        {/* footer */}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-[#17345B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1a3f6b] disabled:opacity-50"
          >
            {saving ? <><Spinner /> Guardando…</> : (template ? "Reemplazar formato" : "Guardar formato")}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ─── modal shell ──────────────────────────────────────────────────────────────

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="max-h-[94dvh] w-full max-w-3xl overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* header */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-bold text-slate-900">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
          >
            <X size={16} />
          </button>
        </div>
        {/* body */}
        <div className="max-h-[calc(94dvh-72px)] overflow-y-auto p-5 sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}

// ─── shared ───────────────────────────────────────────────────────────────────

const INPUT_CLASS =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-[#17345B] focus:ring-2 focus:ring-[#17345B]/10 w-full";

function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}

function nextVersion(value: string) {
  const n = Number(value);
  return Number.isFinite(n)
    ? String(n + 1).padStart(Math.max(2, value.length), "0")
    : `${value}-01`;
}

function defaultSignatureFields(code: string, title: string): OperationSignatureField[] {
  if (/FO-MA-006/i.test(code) || /JACK\s*LEG/i.test(title))
    return [
      { id: "perforista", label: "Perforista", required: true },
      { id: "supervisor", label: "Supervisor", required: false },
    ];
  return [{ id: "inspector", label: "Inspector", required: true }];
}
