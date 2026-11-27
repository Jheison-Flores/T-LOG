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
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Filter,
  HardHat,
  History,
  Image,
  PenLine,
  Search,
  Sparkles,
  TrendingUp,
  X,
  Zap,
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

// ─── constants ──────────────────────────────────────────────────────────────

const FREQUENCIES: OperationFrequency[] = [
  "DIARIO",
  "SEMANAL",
  "QUINCENAL",
  "MENSUAL",
  "ESPECIFICO",
];

const FREQUENCY_LABEL: Record<OperationFrequency, string> = {
  DIARIO: "Diarios",
  SEMANAL: "Semanales",
  QUINCENAL: "Quincenales",
  MENSUAL: "Mensuales",
  ESPECIFICO: "Específicos",
};

const FREQUENCY_COLOR: Record<
  OperationFrequency,
  { bg: string; text: string; dot: string }
> = {
  DIARIO: { bg: "bg-orange-100", text: "text-orange-800", dot: "bg-orange-500" },
  SEMANAL: { bg: "bg-blue-100", text: "text-blue-800", dot: "bg-blue-500" },
  QUINCENAL: {
    bg: "bg-violet-100",
    text: "text-violet-800",
    dot: "bg-violet-500",
  },
  MENSUAL: { bg: "bg-teal-100", text: "text-teal-800", dot: "bg-teal-500" },
  ESPECIFICO: { bg: "bg-rose-100", text: "text-rose-800", dot: "bg-rose-500" },
};

const CATEGORY_COLORS = [
  "from-orange-500 to-amber-500",
  "from-blue-600 to-cyan-500",
  "from-violet-600 to-purple-500",
  "from-teal-600 to-emerald-500",
  "from-rose-600 to-pink-500",
  "from-indigo-600 to-blue-500",
  "from-green-600 to-lime-500",
];

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const today = new Date().toISOString().slice(0, 10);

// ─── helpers ────────────────────────────────────────────────────────────────

function categoryGradient(category: string, categories: string[]) {
  const idx = categories.indexOf(category);
  return CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ─── main page ───────────────────────────────────────────────────────────────

export function OperationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role?.code === "ADMIN_OPERACIONES";
  const canManage = isAdmin || user?.role?.code === "OPERADOR";
  const [showArchived, setShowArchived] = useState(false);
  const [templates, setTemplates] = useState<OperationTemplate[]>([]);
  const [records, setRecords] = useState<OperationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"catalog" | "history">("catalog");
  const [search, setSearch] = useState("");
  const [frequency, setFrequency] = useState("");
  const [category, setCategory] = useState("");
  const [historyFilters, setHistoryFilters] = useState({
    templateId: "",
    mine: "",
    work: "",
    equipmentCode: "",
    shift: "",
    from: "",
    to: "",
  });
  const [registerTemplate, setRegisterTemplate] =
    useState<OperationTemplate | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<
    OperationTemplate | null | false
  >(false);
  const [saving, setSaving] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const loadTemplates = useCallback(async () => {
    const values = await operationsService.templates({
      includeInactive: Boolean(isAdmin && showArchived),
    });
    setTemplates(values);
  }, [isAdmin, showArchived]);

  const loadRecords = useCallback(async () => {
    const params: Record<string, string | number | undefined> = {
      ...historyFilters,
      templateId: historyFilters.templateId
        ? Number(historyFilters.templateId)
        : undefined,
    };
    setRecords(await operationsService.records(params));
  }, [historyFilters]);

  useEffect(() => {
    if (tab !== "history") return;
    const timer = window.setTimeout(() => {
      void loadRecords().catch(() =>
        setError("No se pudo aplicar el filtro del historial."),
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [tab, loadRecords]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      operationsService.templates({
        includeInactive: Boolean(isAdmin && showArchived),
      }),
      operationsService.records(),
    ])
      .then(([tpl, rec]) => {
        if (mounted) {
          setTemplates(tpl);
          setRecords(rec);
          setError("");
        }
      })
      .catch(() => {
        if (mounted)
          setError(
            "No se pudo cargar Operaciones. Revisa tu conexión y vuelve a intentar.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isAdmin, showArchived]);

  const categories = useMemo(
    () =>
      [...new Set(templates.map((item) => item.category))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [templates],
  );

  const filtered = useMemo(
    () =>
      templates.filter((item) => {
        const matchText = `${item.code} ${item.title}`
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase());
        return (
          matchText &&
          (!frequency || item.frequency === frequency) &&
          (!category || item.category === category) &&
          (showArchived || item.active)
        );
      }),
    [templates, search, frequency, category, showArchived],
  );

  // stats
  const completedToday = records.filter(
    (r) => r.inspectionDate === today && !r.hasObservations,
  ).length;
  const observedToday = records.filter(
    (r) => r.inspectionDate === today && r.hasObservations,
  ).length;

  async function refresh() {
    try {
      await Promise.all([loadTemplates(), loadRecords()]);
      setError("");
    } catch {
      setError("No se pudieron actualizar los datos.");
    }
  }

  async function saveRecord(input: RecordInput) {
    setSaving(true);
    try {
      const { photos = [], ...payload } = input;
      const record = await operationsService.createRecord(payload);
      setRegisterTemplate(null);
      setTab("history");
      try {
        for (const photo of photos)
          await operationsService.uploadPhoto(record.id, photo.itemId, photo.file);
        await refresh();
      } catch {
        setError(
          "La inspección se guardó, pero alguna foto no pudo adjuntarse.",
        );
        await refresh();
      }
    } catch (cause: any) {
      setError(
        cause?.response?.data?.message ?? "No se pudo guardar la inspección.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveTemplate(
    input: TemplateInput,
    image?: File,
    excel?: File,
    previousId?: number,
  ) {
    setSaving(true);
    try {
      if (!previousId && !excel)
        throw new Error("Sube el Excel oficial para detectar sus componentes.");
      const template = previousId
        ? await operationsService.createVersion(previousId, input)
        : await operationsService.createTemplate(input);
      if (image) await operationsService.uploadFile(template.id, "image", image);
      if (excel) await operationsService.uploadFile(template.id, "excel", excel);
      setEditingTemplate(false);
      await refresh();
    } catch (cause: any) {
      setError(
        cause?.response?.data?.message ?? "No se pudo guardar la plantilla.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleTemplate(template: OperationTemplate) {
    try {
      await operationsService.setActive(template.id, !template.active);
      await refresh();
    } catch {
      setError("No se pudo actualizar el estado de la plantilla.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      {/* ── HERO HEADER ─────────────────────────────────────── */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f2744] via-[#1a3f6b] to-[#0d6b6b] p-6 text-white shadow-2xl sm:p-8">
        {/* decorative circles */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-10 left-1/3 h-40 w-40 rounded-full bg-cyan-400/10" />
        <div className="pointer-events-none absolute right-1/4 top-4 h-24 w-24 rounded-full bg-orange-400/10" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          {/* left */}
          <div className="flex-1">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold tracking-wide uppercase backdrop-blur-sm">
              <Zap size={13} className="text-yellow-300" />
              Módulo de Operaciones
            </div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Operaciones
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/70">
              Gestión de checklists, inspecciones y registros de seguridad en
              tiempo real.
            </p>

            {/* quick stats */}
            <div className="mt-5 flex flex-wrap gap-3">
              <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2 backdrop-blur-sm">
                <ClipboardList size={16} className="text-cyan-300" />
                <span className="text-sm font-semibold">
                  {templates.filter((t) => t.active).length} formatos activos
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/25 px-4 py-2 backdrop-blur-sm">
                <CheckCircle2 size={16} className="text-emerald-300" />
                <span className="text-sm font-semibold">
                  {completedToday} OK hoy
                </span>
              </div>
              {observedToday > 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-amber-500/25 px-4 py-2 backdrop-blur-sm">
                  <AlertTriangle size={16} className="text-amber-300" />
                  <span className="text-sm font-semibold">
                    {observedToday} observado{observedToday > 1 ? "s" : ""} hoy
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* tab switcher */}
          <div className="flex shrink-0 flex-col gap-2">
            <div className="flex gap-1 rounded-2xl bg-black/20 p-1 backdrop-blur-sm">
              <button
                onClick={() => setTab("catalog")}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
                  tab === "catalog"
                    ? "bg-white text-[#0f2744] shadow-lg"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <ClipboardCheck size={16} />
                Catálogo
              </button>
              <button
                onClick={() => setTab("history")}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
                  tab === "history"
                    ? "bg-white text-[#0f2744] shadow-lg"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <History size={16} />
                Historial
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                  {records.length}
                </span>
              </button>
            </div>
            {canManage && tab === "catalog" && (
              <button
                onClick={() => setEditingTemplate(null)}
                className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:shadow-orange-500/40 hover:brightness-110"
              >
                <FilePlus2 size={16} />
                Nueva plantilla
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ── ALERT ─────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => setError("")}
            aria-label="Cerrar"
            className="rounded-lg p-1 hover:bg-red-100"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          CATÁLOGO
      ══════════════════════════════════════════════════════════ */}
      {tab === "catalog" && (
        <section className="space-y-5">
          {/* toolbar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              {/* search */}
              <div className="relative flex-1">
                <Search
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#1a3f6b] focus:ring-2 focus:ring-[#1a3f6b]/10"
                  placeholder="Buscar por código o nombre de formato…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* filters toggle */}
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                  showFilters || frequency || category
                    ? "border-[#1a3f6b] bg-[#1a3f6b] text-white"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Filter size={15} />
                Filtros
                {(frequency || category) && (
                  <span className="rounded-full bg-orange-400 px-1.5 py-0.5 text-xs text-white">
                    {[frequency, category].filter(Boolean).length}
                  </span>
                )}
              </button>

              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <div
                    onClick={() => setShowArchived(!showArchived)}
                    className={`relative h-5 w-9 rounded-full transition-colors ${showArchived ? "bg-[#1a3f6b]" : "bg-slate-200"}`}
                  >
                    <div
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${showArchived ? "translate-x-4" : "translate-x-0.5"}`}
                    />
                  </div>
                  Archivados
                </label>
              )}
            </div>

            {/* expandable filter row */}
            {showFilters && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1a3f6b]"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                >
                  <option value="">Todas las frecuencias</option>
                  {FREQUENCIES.map((v) => (
                    <option key={v} value={v}>
                      {FREQUENCY_LABEL[v]}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1a3f6b]"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">Todas las categorías</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                {(frequency || category) && (
                  <button
                    onClick={() => {
                      setFrequency("");
                      setCategory("");
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}
          </div>

          {/* category quick-filter chips */}
          {categories.length > 1 && !showFilters && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setCategory("")}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  !category
                    ? "bg-[#0f2744] text-white shadow"
                    : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                }`}
              >
                Todas
              </button>
              {categories.map((cat, idx) => (
                <button
                  key={cat}
                  onClick={() => setCategory(category === cat ? "" : cat)}
                  className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    category === cat
                      ? `bg-gradient-to-r ${CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} text-white shadow`
                      : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* grid */}
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((k) => (
                <div
                  key={k}
                  className="h-52 animate-pulse rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
                <ClipboardCheck size={28} className="text-slate-400" />
              </div>
              <h2 className="text-lg font-bold text-slate-800">
                No hay formatos para mostrar
              </h2>
              <p className="mt-2 max-w-xs text-sm text-slate-500">
                {canManage
                  ? "Crea una nueva plantilla para comenzar a registrar inspecciones."
                  : "Cambia los filtros para ver otros formatos."}
              </p>
              {canManage && (
                <button
                  onClick={() => setEditingTemplate(null)}
                  className="mt-5 flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0f2744] to-[#1a3f6b] px-5 py-2.5 text-sm font-bold text-white shadow hover:brightness-110"
                >
                  <FilePlus2 size={16} />
                  Nueva plantilla
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((template) => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  categories={categories}
                  canManage={canManage}
                  isAdmin={Boolean(isAdmin)}
                  onRegister={() => setRegisterTemplate(template)}
                  onEdit={() => setEditingTemplate(template)}
                  onToggle={() => void toggleTemplate(template)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════
          HISTORIAL
      ══════════════════════════════════════════════════════════ */}
      {tab === "history" && (
        <section className="space-y-5">
          {/* filter bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
              <Filter size={15} className="text-[#1a3f6b]" />
              Filtrar inspecciones
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-[#1a3f6b]"
                value={historyFilters.templateId}
                onChange={(e) =>
                  setHistoryFilters({ ...historyFilters, templateId: e.target.value })
                }
              >
                <option value="">Todos los formatos</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} · {t.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-[#1a3f6b]"
                placeholder="Unidad minera"
                value={historyFilters.mine}
                onChange={(e) =>
                  setHistoryFilters({ ...historyFilters, mine: e.target.value })
                }
              />
              <input
                type="text"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-[#1a3f6b]"
                placeholder="Código de equipo"
                value={historyFilters.equipmentCode}
                onChange={(e) =>
                  setHistoryFilters({ ...historyFilters, equipmentCode: e.target.value })
                }
              />
              <input
                type="text"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-[#1a3f6b]"
                placeholder="Turno"
                value={historyFilters.shift}
                onChange={(e) =>
                  setHistoryFilters({ ...historyFilters, shift: e.target.value })
                }
              />
              <input
                type="text"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-[#1a3f6b]"
                placeholder="Obra"
                value={historyFilters.work}
                onChange={(e) =>
                  setHistoryFilters({ ...historyFilters, work: e.target.value })
                }
              />
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500">
                  Desde
                </label>
                <input
                  type="date"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#1a3f6b]"
                  value={historyFilters.from}
                  onChange={(e) =>
                    setHistoryFilters({ ...historyFilters, from: e.target.value })
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-500">
                  Hasta
                </label>
                <input
                  type="date"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#1a3f6b]"
                  value={historyFilters.to}
                  onChange={(e) =>
                    setHistoryFilters({ ...historyFilters, to: e.target.value })
                  }
                />
              </div>
              {Object.values(historyFilters).some(Boolean) && (
                <button
                  onClick={() =>
                    setHistoryFilters({
                      templateId: "",
                      mine: "",
                      work: "",
                      equipmentCode: "",
                      shift: "",
                      from: "",
                      to: "",
                    })
                  }
                  className="self-end rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-500 hover:bg-slate-50"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {/* summary strip */}
          {records.length > 0 && (
            <div className="flex flex-wrap gap-3">
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 size={16} className="text-emerald-600" />
                {records.filter((r) => !r.hasObservations).length} completados
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800">
                <AlertTriangle size={16} className="text-amber-600" />
                {records.filter((r) => r.hasObservations).length} observados
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
                <TrendingUp size={16} className="text-slate-500" />
                {records.length} registros totales
              </div>
            </div>
          )}

          {/* records list */}
          {records.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
                <CalendarDays size={28} className="text-slate-400" />
              </div>
              <h2 className="text-lg font-bold text-slate-800">
                Sin registros todavía
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Las inspecciones que registres aparecerán aquí.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((record) => (
                <RecordCard key={record.id} record={record} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── MODALS ─────────────────────────────────────────────── */}
      {registerTemplate && (
        <RecordModal
          template={registerTemplate}
          mineDefault={user?.warehouse?.name ?? ""}
          lockMine={!isAdmin}
          saving={saving}
          onClose={() => setRegisterTemplate(null)}
          onSave={saveRecord}
        />
      )}
      {editingTemplate !== false && canManage && (
        <TemplateModal
          template={editingTemplate || undefined}
          mineName={user?.warehouse?.name ?? ""}
          isAdmin={Boolean(isAdmin)}
          saving={saving}
          onClose={() => setEditingTemplate(false)}
          onSave={(input, image, excel) =>
            saveTemplate(
              input,
              image,
              excel,
              editingTemplate ? editingTemplate.id : undefined,
            )
          }
        />
      )}
    </div>
  );
}

// ─── template card ────────────────────────────────────────────────────────────

function TemplateCard({
  template,
  categories,
  canManage,
  isAdmin,
  onRegister,
  onEdit,
  onToggle,
}: {
  template: OperationTemplate;
  categories: string[];
  canManage: boolean;
  isAdmin: boolean;
  onRegister: () => void;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const freq = FREQUENCY_COLOR[template.frequency];
  const gradient = categoryGradient(template.category, categories);
  const totalItems =
    template.configuration.sections?.reduce(
      (s, sec) => s + sec.items.length,
      0,
    ) ?? 0;

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
        template.active ? "border-slate-200" : "border-slate-200 opacity-60"
      }`}
    >
      {/* top gradient bar */}
      <div
        className={`h-1.5 bg-gradient-to-r ${gradient} transition-all duration-300 group-hover:h-2`}
      />

      <div className="flex flex-1 flex-col p-5">
        {/* header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-black tracking-wider text-slate-500">
                {template.code}
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-500">
                V.{template.version}
              </span>
              {!template.active && (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-500">
                  Archivada
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-bold leading-tight text-slate-900">
              {template.title}
            </h2>
          </div>

          {template.referenceImageUrl ? (
            <img
              className="h-14 w-14 shrink-0 rounded-xl border border-slate-100 object-cover shadow-sm"
              src={`${API_BASE}${template.referenceImageUrl}`}
              alt="Referencia"
            />
          ) : (
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${gradient} shadow-sm`}
            >
              <HardHat size={22} className="text-white/80" />
            </div>
          )}
        </div>

        {/* chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span
            className={`flex items-center gap-1 rounded-full ${freq.bg} px-2.5 py-1 text-xs font-bold ${freq.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${freq.dot}`} />
            {FREQUENCY_LABEL[template.frequency]}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
            {template.category}
          </span>
          {isAdmin && template.mine && (
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-800">
              {template.mine}
            </span>
          )}
          {totalItems > 0 && (
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
              {totalItems} ítems
            </span>
          )}
        </div>

        {/* spacer */}
        <div className="flex-1" />

        {/* action row */}
        <div className="mt-4 flex gap-2">
          {template.active && (
            <button
              onClick={onRegister}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r ${gradient} px-4 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110 hover:shadow-lg`}
            >
              <PenLine size={15} />
              Registrar
            </button>
          )}
          {canManage && (
            <>
              <button
                onClick={onEdit}
                title="Reemplazar formato"
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <FileSpreadsheet size={14} />
                Reemplazar
              </button>
              <button
                onClick={onToggle}
                title={template.active ? "Archivar" : "Activar"}
                className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50"
              >
                {template.active ? <Archive size={15} /> : <Check size={15} />}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

// ─── record card ──────────────────────────────────────────────────────────────

function RecordCard({ record }: { record: OperationRecord }) {
  const [open, setOpen] = useState(false);
  const evidence = Object.entries(record.answers).flatMap(([key, value]) =>
    Array.isArray((value as any)?.photos)
      ? (value as any).photos.map((photo: string) => ({ key, photo }))
      : [],
  );

  const isObserved = record.hasObservations;

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md ${
        isObserved ? "border-amber-200" : "border-emerald-200"
      }`}
    >
      {/* status strip */}
      <div
        className={`h-1 ${isObserved ? "bg-gradient-to-r from-amber-400 to-orange-400" : "bg-gradient-to-r from-emerald-400 to-teal-400"}`}
      />

      <button
        onClick={() => setOpen(!open)}
        className="flex w-full flex-col gap-3 p-4 text-left sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-black text-slate-500">
              {record.template.code}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black ${
                isObserved
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {isObserved ? (
                <AlertTriangle size={11} />
              ) : (
                <CheckCircle2 size={11} />
              )}
              {isObserved ? "OBSERVADO" : "COMPLETADO"}
            </span>
          </div>

          <h3 className="mt-1 truncate font-bold text-slate-900">
            {record.template.title}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <CalendarDays size={12} />
              {formatDate(record.inspectionDate)}
            </span>
            {record.mine && (
              <span className="flex items-center gap-1">
                <HardHat size={12} />
                {record.mine}
              </span>
            )}
            {record.equipmentCode && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">
                {record.equipmentCode}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock size={12} />
              {record.user.firstName} {record.user.lastName}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            onClick={(e) => {
              e.stopPropagation();
              void operationsService.export(record.id, "pdf");
            }}
          >
            <Download size={14} />
            PDF
          </button>
          <button
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            onClick={(e) => {
              e.stopPropagation();
              void operationsService.export(record.id, "xlsx");
            }}
          >
            <Download size={14} />
            Excel
          </button>
          <div
            className={`rounded-lg p-1.5 transition-transform ${open ? "rotate-180" : ""}`}
          >
            <ChevronDown size={16} className="text-slate-400" />
          </div>
        </div>
      </button>

      {/* expanded detail */}
      {open && (
        <div className="border-t border-slate-100 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ["Obra", record.work],
              ["Labor", record.labor],
              ["Turno", record.shift],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white p-3 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    {k}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800">
                    {v}
                  </p>
                </div>
              ))}
          </div>

          {evidence.length > 0 && (
            <div className="mt-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                Evidencias fotográficas
              </p>
              <div className="flex flex-wrap gap-2">
                {evidence.map(({ key, photo }) => (
                  <a
                    key={`${key}-${photo}`}
                    href={`${API_BASE}${photo}`}
                    target="_blank"
                    rel="noreferrer"
                    className="group/img relative"
                  >
                    <img
                      src={`${API_BASE}${photo}`}
                      alt={`Evidencia ${key}`}
                      className="h-24 w-24 rounded-xl border border-slate-200 object-cover shadow-sm transition group-hover/img:shadow-md"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          <details className="mt-3">
            <summary className="cursor-pointer text-xs font-bold text-slate-400 hover:text-slate-600">
              Ver respuestas completas (JSON)
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-slate-800 p-3 text-xs text-slate-200">
              {JSON.stringify(record.answers, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </article>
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
  const [extraSignatureFields, setExtraSignatureFields] = useState<
    OperationSignatureField[]
  >([]);
  const [newSignatureName, setNewSignatureName] = useState("");

  const sections = template.configuration.sections ?? [];
  const signatureFields = template.configuration.signatureFields?.length
    ? template.configuration.signatureFields
    : (template.configuration.requiredSignatures ?? []).map((label) => ({
        id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        label,
        required: true,
      }));
  const allSignatureFields = [...signatureFields, ...extraSignatureFields];
  const fixedTexts = [
    ...new Set(
      (template.configuration.fixedTexts ?? [])
        .flatMap((text) => text.split("|"))
        .map((text) => text.trim())
        .filter(Boolean),
    ),
  ];

  function updateAnswer(key: string, patch: Record<string, unknown>) {
    setAnswers((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? {}), ...patch },
    }));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const required = headerFields.filter(
      (field) => field.required && !header[field.id]?.trim(),
    );
    if (required.length) {
      window.alert(`Completa: ${required.map((f) => f.label).join(", ")}`);
      return;
    }
    const requiredItems = sections
      .flatMap((section) => section.items)
      .filter(
        (item) =>
          item.required &&
          !answers[item.id]?.status &&
          answers[item.id]?.value === undefined,
      );
    if (requiredItems.length) {
      window.alert(
        `Completa el ítem obligatorio: ${requiredItems[0].label}`,
      );
      return;
    }
    const missingSignature = signatureFields.find(
      (f) => f.required && !answers.signatures?.[f.id],
    );
    if (missingSignature) {
      window.alert(`Registra la firma de ${missingSignature.label}.`);
      return;
    }

    const photos = sections.flatMap((section) =>
      section.items.flatMap((item) =>
        answers[item.id]?.photoFile
          ? [{ itemId: item.id, file: answers[item.id].photoFile as File }]
          : [],
      ),
    );
    const cleanAnswers = Object.fromEntries(
      Object.entries(answers).map(([key, value]) => {
        if (!value || typeof value !== "object" || !("photoFile" in value))
          return [key, value];
        const { photoFile: _photoFile, ...rest } = value as Record<
          string,
          unknown
        >;
        return [key, rest];
      }),
    );
    const metadataKeys = new Set(["mine", "work", "labor", "shift", "equipmentCode"]);
    const extras = Object.fromEntries(
      Object.entries(header).filter(([k]) => !metadataKeys.has(k)),
    );
    const dynamicSignatureLabels = Object.fromEntries(
      extraSignatureFields.map((f) => [f.id, f.label]),
    );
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
        signatureLabels: {
          ...(cleanAnswers.signatureLabels ?? {}),
          ...dynamicSignatureLabels,
        },
      },
      photos,
    });
  }

  return (
    <ModalShell
      title="Registrar inspección"
      subtitle={`${template.code} · ${template.title}`}
      onClose={onClose}
      accentGradient="from-[#0f2744] to-[#0d6b6b]"
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {fixedTexts.length > 0 && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            {fixedTexts.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}

        {template.referenceImageUrl && (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <img
              src={`${API_BASE}${template.referenceImageUrl}`}
              alt="Referencia del equipo"
              className="mx-auto max-h-64 object-contain"
            />
          </div>
        )}

        {/* general info */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#0f2744]">
            <CalendarDays size={16} className="text-teal-600" />
            Información general
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
              Fecha de inspección *
              <input
                type="date"
                required
                value={inspectionDate}
                onChange={(e) => setInspectionDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
            {headerFields.map((field) => (
              <label
                key={field.id}
                className="flex flex-col gap-1 text-sm font-semibold text-slate-700"
              >
                {field.label}
                {field.required && (
                  <span className="text-rose-500"> *</span>
                )}
                <input
                  type={field.type === "NUMBER" ? "number" : "text"}
                  value={
                    header[field.id] ??
                    (/mina|unidad minera/i.test(field.label) ? mineDefault : "")
                  }
                  readOnly={
                    lockMine && /mina|unidad minera/i.test(field.label)
                  }
                  onChange={(e) =>
                    setHeader({ ...header, [field.id]: e.target.value })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100"
                />
              </label>
            ))}
          </div>
        </div>

        {/* checklist sections */}
        {sections.map((section, sectionIndex) => (
          <div
            key={`${section.title}-${sectionIndex}`}
            className="overflow-hidden rounded-2xl border border-slate-200"
          >
            <div className="flex items-center gap-2 bg-gradient-to-r from-[#0f2744] to-[#1a3f6b] px-4 py-3">
              <ChevronRight size={16} className="text-white/70" />
              <h3 className="font-bold text-white">{section.title}</h3>
              <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold text-white">
                {section.items.length} ítems
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {section.items.map((item, itemIndex) => (
                <ChecklistItem
                  key={`${item.id}-${itemIndex}`}
                  item={item}
                  answer={answers[item.id] ?? {}}
                  onChange={(patch) => updateAnswer(item.id, patch)}
                />
              ))}
            </div>
          </div>
        ))}

        {/* signatures */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-bold text-[#0f2744]">
                <PenLine size={16} className="text-teal-600" />
                Firmas
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Puedes añadir firmantes adicionales para este registro.
              </p>
            </div>
            <div className="flex min-w-56 flex-1 gap-2 sm:max-w-xs">
              <input
                type="text"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                placeholder="Nombre o cargo…"
                value={newSignatureName}
                onChange={(e) => setNewSignatureName(e.target.value)}
              />
              <button
                type="button"
                disabled={!newSignatureName.trim()}
                onClick={() => {
                  const label = newSignatureName.trim();
                  const id = `extra-${Date.now()}`;
                  setExtraSignatureFields((c) => [
                    ...c,
                    { id, label, required: false },
                  ]);
                  setNewSignatureName("");
                }}
                className="rounded-xl bg-[#0f2744] px-3 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
              >
                + Agregar
              </button>
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {allSignatureFields.map((field) => {
              const signature = answers.signatures?.[field.id];
              return (
                <div
                  key={field.id}
                  className={`rounded-xl border p-3 ${
                    signature
                      ? "border-teal-200 bg-teal-50"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-800">{field.label}</p>
                      <p className="text-xs text-slate-500">
                        {field.required ? "Obligatoria" : "Opcional"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSignature(field)}
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        signature
                          ? "border border-teal-300 text-teal-800 hover:bg-teal-100"
                          : "bg-[#0f2744] text-white hover:brightness-110"
                      }`}
                    >
                      <PenLine size={12} />
                      {signature ? "Cambiar" : "Firmar"}
                    </button>
                  </div>
                  {signature && (
                    <img
                      src={signature}
                      alt={`Firma de ${field.label}`}
                      className="mt-2 h-14 w-full rounded-lg border border-teal-100 bg-white object-contain"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* footer */}
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0f2744] to-[#0d6b6b] px-6 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? (
              <span className="flex items-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Guardando…
              </span>
            ) : (
              <>
                <Check size={16} />
                Guardar inspección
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
              signatures: {
                ...(prev.signatures ?? {}),
                [activeSignature.id]: data,
              },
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
    if (!file.type.startsWith("image/")) {
      window.alert("Selecciona una imagen.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      window.alert("La foto no debe superar 5 MB.");
      return;
    }
    setPhotoName(file.name);
    onChange({ photoFile: file });
  }

  const statusOptions = item.statusOptions?.length
    ? item.statusOptions
    : ["BUENO", "MALO", "N/A"];

  const statusSelected = answer.status;

  function statusClasses(status: string) {
    if (statusSelected !== status) {
      return "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50";
    }
    const up = status.toUpperCase();
    if (["MALO", "M"].includes(up))
      return "bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-sm";
    if (["BUENO", "B"].includes(up))
      return "bg-gradient-to-r from-emerald-600 to-green-500 text-white shadow-sm";
    return "bg-gradient-to-r from-slate-600 to-slate-500 text-white shadow-sm";
  }

  return (
    <div className="p-4 transition-colors hover:bg-slate-50/50">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex-1">
          <p className="font-semibold text-slate-800">
            {item.label}
            {item.required && <span className="ml-1 text-rose-500">*</span>}
          </p>

          {/* CHECK type */}
          {(item.type === "CHECK" || !item.type) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {statusOptions.map((status) => (
                <button
                  type="button"
                  key={status}
                  onClick={() => onChange({ status })}
                  className={`min-h-10 rounded-xl px-4 text-sm font-bold transition-all ${statusClasses(status)}`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}

          {/* NUMBER type */}
          {item.type === "NUMBER" && (
            <div className="mt-2 max-w-xs">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={answer.value ?? ""}
                  onChange={(e) => onChange({ value: e.target.value })}
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm outline-none transition focus:ring-2 ${
                    outOfRange
                      ? "border-amber-400 bg-amber-50 focus:border-amber-500 focus:ring-amber-100"
                      : "border-slate-200 focus:border-teal-500 focus:ring-teal-100"
                  }`}
                />
                {item.unit && (
                  <span className="rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-bold text-slate-600">
                    {item.unit}
                  </span>
                )}
              </div>
              {(item.min !== undefined || item.max !== undefined) && (
                <p className="mt-1 text-xs text-slate-500">
                  Rango: {item.min ?? "—"} · {item.max ?? "—"}
                </p>
              )}
              {outOfRange && (
                <p className="mt-1 flex items-center gap-1 text-xs font-bold text-amber-700">
                  <AlertTriangle size={12} />
                  Fuera del rango permitido
                </p>
              )}
            </div>
          )}

          {/* TEXT type */}
          {item.type === "TEXT" && (
            <input
              type="text"
              className="mt-2 w-full max-w-xl rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              value={answer.value ?? ""}
              onChange={(e) => onChange({ value: e.target.value })}
            />
          )}
        </div>

        {/* photo upload */}
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-500 transition hover:border-teal-400 hover:text-teal-700">
          <Image size={16} />
          <span>Foto</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void setPhoto(e.target.files?.[0])}
          />
          {photoName && (
            <span className="max-w-24 truncate text-teal-600">{photoName}</span>
          )}
        </label>
      </div>

      {/* observation */}
      <textarea
        className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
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
      subtitle="Firma dentro del recuadro con el dedo o el mouse."
      onClose={onCancel}
      accentGradient="from-teal-600 to-cyan-600"
    >
      <div className="space-y-4">
        <SignatureCanvas label={field.label} onChange={setSignature} />
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!signature}
            onClick={() => onSave(signature)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110 disabled:opacity-40"
          >
            <Check size={15} />
            Guardar firma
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

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#0f2744";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
    if (drawing.current) {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  }

  function clear() {
    const canvas = canvasRef.current;
    if (canvas)
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    onChange("");
  }

  function finish() {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(canvasRef.current?.toDataURL("image/png") ?? "");
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-slate-700">
          Firma de <span className="text-teal-700">{label}</span>
        </span>
        <button
          type="button"
          className="rounded-lg px-3 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
          onClick={clear}
        >
          Limpiar
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={900}
        height={220}
        className="h-32 w-full touch-none rounded-2xl border-2 border-dashed border-slate-300 bg-white shadow-inner"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={point}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <p className="mt-1 text-xs text-slate-400">
        Usa el recuadro para firmar. La imagen se guardará con fondo transparente.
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
  const [signatureFields, setSignatureFields] = useState<
    OperationSignatureField[]
  >(
    template?.configuration.signatureFields ??
      defaultSignatureFields(template?.code ?? "", template?.title ?? ""),
  );
  const [signatureFieldsTouched, setSignatureFieldsTouched] = useState(
    Boolean(template?.configuration.signatureFields?.length),
  );
  const [image, setImage] = useState<File>();
  const [excel, setExcel] = useState<File>();

  function updateFormatIdentity(nextCode: string, nextTitle: string) {
    if (!signatureFieldsTouched)
      setSignatureFields(defaultSignatureFields(nextCode, nextTitle));
  }

  function updateSignature(
    index: number,
    patch: Partial<OperationSignatureField>,
  ) {
    setSignatureFieldsTouched(true);
    setSignatureFields((current) =>
      current.map((field, fieldIndex) => {
        if (fieldIndex !== index) return field;
        const nextLabel = patch.label ?? field.label;
        return {
          ...field,
          ...patch,
          id: patch.label
            ? nextLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")
            : field.id,
        };
      }),
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    onSave(
      {
        code,
        title,
        version,
        frequency,
        category,
        configuration: {
          ...(template?.configuration ?? {}),
          signatureFields,
          requiredSignatures: signatureFields
            .filter((f) => f.required)
            .map((f) => f.label),
        },
      } as TemplateInput,
      image,
      excel,
    );
  }

  return (
    <ModalShell
      title={template ? `Reemplazar ${template.code}` : "Nuevo formato"}
      subtitle="Al guardar, el catálogo conservará un único formato vigente por código."
      onClose={onClose}
      accentGradient="from-violet-700 to-indigo-600"
    >
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Código *
            <input
              required
              maxLength={40}
              value={code}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setCode(next);
                updateFormatIdentity(next, title);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Versión *
            <input
              required
              maxLength={10}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
            Nombre del formato *
            <input
              required
              maxLength={250}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                updateFormatIdentity(code, e.target.value);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Frecuencia
            <select
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as OperationFrequency)}
            >
              {FREQUENCIES.map((v) => (
                <option key={v} value={v}>
                  {FREQUENCY_LABEL[v]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Categoría *
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="SSOMA, Perforación…"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
        </div>

        {/* hint */}
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          <div className="flex items-start gap-2">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-teal-600" />
            <div>
              El Excel oficial define automáticamente los campos, secciones y
              componentes que verá el inspector.
              <span className="mt-1 block text-xs text-teal-700">
                {isAdmin
                  ? "Este formato será general y estará disponible para todas las minas."
                  : `Este formato quedará asignado a ${mineName || "tu unidad minera"}.`}
              </span>
              {template?.configuration.sections?.length ? (
                <span className="mt-1 block text-xs text-teal-700">
                  Formato actual:{" "}
                  {template.configuration.sections.reduce(
                    (c, s) => c + s.items.length,
                    0,
                  )}{" "}
                  componentes detectados.
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* signatures */}
        <div className="rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-[#0f2744]">Firmas del formato</h3>
              <p className="text-xs text-slate-500">
                Define quién firma y si cada firma es obligatoria.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSignatureFieldsTouched(true);
                setSignatureFields((c) => [
                  ...c,
                  {
                    id: `firmante-${c.length + 1}`,
                    label: "Nuevo firmante",
                    required: false,
                  },
                ]);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              + Agregar firmante
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {signatureFields.map((field, index) => (
              <div
                key={`${field.id}-${index}`}
                className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center"
              >
                <input
                  aria-label="Nombre del firmante"
                  value={field.label}
                  onChange={(e) =>
                    updateSignature(index, { label: e.target.value })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
                />
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) =>
                      updateSignature(index, { required: e.target.checked })
                    }
                    className="accent-violet-600"
                  />
                  Obligatoria
                </label>
                <button
                  type="button"
                  className="rounded-xl px-3 py-1.5 text-sm font-bold text-rose-600 hover:bg-rose-50"
                  onClick={() => {
                    setSignatureFieldsTouched(true);
                    setSignatureFields((c) =>
                      c.filter((_, i) => i !== index),
                    );
                  }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* file uploads */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-dashed border-slate-300 p-4 text-sm transition hover:border-violet-400">
            <span className="flex items-center gap-2 font-semibold text-slate-700">
              <Image size={16} className="text-violet-500" />
              Imagen de referencia
            </span>
            <span className="text-xs text-slate-400">PNG o JPG</span>
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => setImage(e.target.files?.[0])}
            />
            {image && (
              <span className="truncate text-xs font-semibold text-violet-700">
                ✓ {image.name}
              </span>
            )}
          </label>
          <label className="flex cursor-pointer flex-col gap-2 rounded-xl border-2 border-dashed border-slate-300 p-4 text-sm transition hover:border-teal-400">
            <span className="flex items-center gap-2 font-semibold text-slate-700">
              <FileSpreadsheet size={16} className="text-teal-600" />
              Excel base (.xlsx)
            </span>
            <span className="text-xs text-slate-400">
              {template ? "Opcional: sube solo si deseas actualizar" : "Obligatorio"}
            </span>
            <input
              type="file"
              required={!template}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => setExcel(e.target.files?.[0])}
            />
            {excel && (
              <span className="truncate text-xs font-semibold text-teal-700">
                ✓ {excel.name}
              </span>
            )}
          </label>
        </div>

        {/* footer */}
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? (
              <span className="flex items-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Guardando…
              </span>
            ) : template ? (
              "Reemplazar formato"
            ) : (
              "Guardar formato"
            )}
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
  accentGradient = "from-[#0f2744] to-[#0d6b6b]",
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
  accentGradient?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[94dvh] w-full max-w-3xl overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header
          className={`flex items-start justify-between bg-gradient-to-r ${accentGradient} px-5 py-5 sm:px-7`}
        >
          <div>
            <h2 className="text-xl font-black text-white">{title}</h2>
            <p className="mt-1 text-sm text-white/70">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>
        <div className="max-h-[calc(94dvh-88px)] overflow-y-auto p-5 sm:p-7">
          {children}
        </div>
      </div>
    </div>
  );
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function nextVersion(value: string) {
  const number = Number(value);
  return Number.isFinite(number)
    ? String(number + 1).padStart(Math.max(2, value.length), "0")
    : `${value}-01`;
}

function defaultSignatureFields(
  code: string,
  title: string,
): OperationSignatureField[] {
  if (/FO-MA-006/i.test(code) || /JACK\s*LEG/i.test(title))
    return [
      { id: "perforista", label: "Perforista", required: true },
      { id: "supervisor", label: "Supervisor", required: false },
    ];
  return [{ id: "inspector", label: "Inspector", required: true }];
}
