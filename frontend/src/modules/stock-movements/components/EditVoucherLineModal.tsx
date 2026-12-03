import { useEffect, useState, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { useProducts } from "@/modules/products/hooks/useProducts";
import type { StockMovement, UpdateVoucherLineDto, MovementType } from "../types/stock-movement.types";

interface Props {
  movement: StockMovement;
  saving?: boolean;
  serverError?: string;
  onClose: () => void;
  onSave: (data: UpdateVoucherLineDto) => void;
}

const typeLabels: Record<Exclude<MovementType, "TRANSFER">, string> = {
  ENTRY: "Entrada",
  OUTPUT: "Salida",
  ADJUSTMENT_IN: "Ajuste de entrada",
  ADJUSTMENT_OUT: "Ajuste de salida",
};

export function EditVoucherLineModal({ movement, saving = false, serverError = "", onClose, onSave }: Props) {
  const { data: products = [] } = useProducts();
  const product = movement.sourceInventory?.product ?? movement.destinationInventory?.product;
  const warehouse = movement.sourceInventory?.warehouse ?? movement.destinationInventory?.warehouse;
  const isVoucher = Boolean(movement.voucherPrefix);
  const [movementType, setMovementType] = useState<Exclude<MovementType, "TRANSFER">>(movement.movementType as Exclude<MovementType, "TRANSFER">);
  const [productId, setProductId] = useState(String(product?.id ?? ""));
  const [quantity, setQuantity] = useState(String(movement.quantity));
  const [unitCost, setUnitCost] = useState(movement.unitCost == null ? "" : String(movement.unitCost));
  const [currency, setCurrency] = useState<"PEN" | "USD">(movement.currency === "USD" ? "USD" : "PEN");
  const [reason, setReason] = useState(movement.reason ?? "");
  const [date, setDate] = useState(movement.voucherDate?.slice(0, 10) ?? "");
  const [personnel, setPersonnel] = useState(movement.voucherPersonnel ?? "");
  const [deliveredBy, setDeliveredBy] = useState(movement.deliveredBy ?? "");
  const [receivedBy, setReceivedBy] = useState(movement.receivedBy ?? "");
  const [comments, setComments] = useState(movement.voucherComments ?? "");
  const [error, setError] = useState("");

  const requestClose = () => {
    if (window.confirm("¿Deseas salir? Se perderán los cambios que no hayas guardado.")) onClose();
  };

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!productId || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      setError("Selecciona un producto e indica una cantidad entera mayor a cero.");
      return;
    }
    setError("");
    onSave({
      movementType,
      productId: Number(productId),
      quantity: Number(quantity),
      reason,
      unitCost: unitCost ? Number(unitCost) : undefined,
      currency: unitCost ? currency : undefined,
      ...(isVoucher ? { voucherDate: date, voucherPersonnel: personnel, deliveredBy, receivedBy, voucherComments: comments } : {}),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" onMouseDown={event => event.target === event.currentTarget && requestClose()}>
      <form onSubmit={submit} className="max-h-[94vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            {isVoucher && <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">{movement.voucherPrefix}-{movement.voucherSeries}-{String(movement.voucherNumber ?? "").padStart(6, "0")}</p>}
            <h2 className="mt-1 text-xl font-bold text-slate-900">Editar movimiento</h2>
            <p className="mt-1 text-sm text-slate-500">{warehouse?.name ?? "Almacén"} · se actualizará el inventario.</p>
          </div>
           <button type="button" onClick={requestClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={20} /></button>
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Tipo
            <select className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5" value={movementType} onChange={event => setMovementType(event.target.value as Exclude<MovementType, "TRANSFER">)}>
              {(isVoucher ? ["ENTRY", "OUTPUT"] : ["ENTRY", "OUTPUT", "ADJUSTMENT_IN", "ADJUSTMENT_OUT"]).map(type => <option key={type} value={type}>{typeLabels[type as Exclude<MovementType, "TRANSFER">]}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Cantidad
            <input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" type="number" min="1" step="1" value={quantity} onChange={event => setQuantity(event.target.value)} />
          </label>
        </div>

        <label className="block text-sm font-medium text-slate-700">Producto
          <select className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5" value={productId} onChange={event => setProductId(event.target.value)}>
            {products.map(item => <option key={item.id} value={item.id}>{item.name} {item.sku ? `· ${item.sku}` : ""}</option>)}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Precio unitario
            <input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" type="number" min="0" step="0.0001" value={unitCost} onChange={event => setUnitCost(event.target.value)} />
          </label>
          <label className="text-sm font-medium text-slate-700">Moneda
            <select className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5" value={currency} onChange={event => setCurrency(event.target.value as "PEN" | "USD")}><option value="PEN">PEN · Soles</option><option value="USD">USD · Dólares</option></select>
          </label>
        </div>

        <label className="block text-sm font-medium text-slate-700">Motivo / referencia
          <input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" value={reason} onChange={event => setReason(event.target.value)} />
        </label>

        {isVoucher && <>
          <label className="block text-sm font-medium text-slate-700">Fecha del vale<input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Destinatario<input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" value={personnel} onChange={event => setPersonnel(event.target.value)} /></label>
            <label className="text-sm font-medium text-slate-700">Entregó<input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" value={deliveredBy} onChange={event => setDeliveredBy(event.target.value)} /></label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Recibió<input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" value={receivedBy} onChange={event => setReceivedBy(event.target.value)} /></label>
          <label className="block text-sm font-medium text-slate-700">Comentarios<textarea className="mt-1 w-full rounded-xl border border-slate-300 p-2.5" rows={3} value={comments} onChange={event => setComments(event.target.value)} /></label>
        </>}

        {(error || serverError) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || serverError}</p>}
        <footer className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button type="button" onClick={requestClose} className="rounded-xl px-4 py-2.5 font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-60"><Pencil size={16} />{saving ? "Guardando…" : "Guardar cambios"}</button>
        </footer>
      </form>
    </div>
  );
}
