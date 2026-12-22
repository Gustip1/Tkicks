"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { Banknote, AlertCircle, Landmark, CreditCard, Bitcoin, ChevronDown, Plus } from 'lucide-react';
import { GiveawayInlinePriceClue } from '@/components/giveaway/GiveawayClue';
import { saveLead, waLink } from '@/lib/contact';
import { trackEvent } from '@/lib/analytics/track';
import { cn } from '@/lib/utils';

/* ─── tipos ─── */
interface Producto {
  nombre: string;
  categoria: string;
  talle: string;
  color: string;
  link: string;
  detalles: string;
  fotos: File[];
}

interface DatosPersonales {
  nombreCompleto: string;
  telefono: string;
  email: string;
  ciudad: string;
  direccion: string;
  notas: string;
}

type MetodoPago = "transferencia" | "efectivo" | "tarjeta" | "cripto" | "";

const CATEGORIAS = ["Zapatillas", "Ropa", "Accesorios", "Otro"];

const TALLES: Record<string, string[]> = {
  Zapatillas: ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45"],
  Ropa: ["XS", "S", "M", "L", "XL", "XXL"],
  Accesorios: ["Único"],
  Otro: ["Consultar"],
};

const PASOS = ["Producto", "Tus datos", "Pago"] as const;

/* ─── helpers ─── */
function productoVacio(): Producto {
  return { nombre: "", categoria: "Zapatillas", talle: "", color: "", link: "", detalles: "", fotos: [] };
}

/* ─── componente ─── */
export default function EncargosPage() {
  const [paso, setPaso] = useState(0);
  const [productos, setProductos] = useState<Producto[]>([productoVacio()]);
  const [datos, setDatos] = useState<DatosPersonales>({
    nombreCompleto: "",
    telefono: "",
    email: "",
    ciudad: "",
    direccion: "",
    notas: "",
  });
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("");
  const [errores, setErrores] = useState<string[]>([]);
  const fileRefs = useRef<(HTMLInputElement | null)[]>([]);

  /* ─── productos handlers ─── */
  const updateProducto = (idx: number, field: keyof Producto, value: string | File[]) => {
    setProductos((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      // al cambiar categoría, resetear talle
      if (field === "categoria") next[idx].talle = "";
      return next;
    });
  };

  const addProducto = () => setProductos((p) => [...p, productoVacio()]);

  const removeProducto = (idx: number) => {
    if (productos.length <= 1) return;
    setProductos((p) => p.filter((_, i) => i !== idx));
  };

  const handleFiles = (idx: number, files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files).slice(0, 3);
    updateProducto(idx, "fotos", arr);
  };

  /* ─── validaciones ─── */
  const validarProductos = (): boolean => {
    const errs: string[] = [];
    productos.forEach((p, i) => {
      if (!p.nombre.trim()) errs.push(productos.length > 1 ? `Producto ${i + 1}: escribí qué buscás` : "Escribí qué producto buscás");
      if (!p.talle) errs.push(productos.length > 1 ? `Producto ${i + 1}: elegí el talle` : "Elegí el talle");
    });
    setErrores(errs);
    return errs.length === 0;
  };

  const validarDatos = (): boolean => {
    const errs: string[] = [];
    if (!datos.nombreCompleto.trim()) errs.push("Escribí tu nombre y apellido");
    if (!datos.telefono.trim()) errs.push("Dejanos un teléfono para contactarte");
    if (!datos.ciudad.trim()) errs.push("Decinos en qué ciudad estás");
    setErrores(errs);
    return errs.length === 0;
  };

  const validarPago = (): boolean => {
    const errs: string[] = [];
    if (!metodoPago) errs.push("Elegí cómo preferís pagar la seña");
    setErrores(errs);
    return errs.length === 0;
  };

  /* ─── navegación ─── */
  const siguiente = () => {
    if (paso === 0 && !validarProductos()) return;
    if (paso === 1 && !validarDatos()) return;
    if (paso === 2) {
      if (!validarPago()) return;
      enviarWhatsApp();
      return;
    }
    setErrores([]);
    setPaso((p) => p + 1);
    window.scrollTo({ top: 0 });
  };

  const anterior = () => {
    setErrores([]);
    setPaso((p) => Math.max(0, p - 1));
    window.scrollTo({ top: 0 });
  };

  /* ─── WhatsApp ─── */
  const metodoLabel: Record<string, string> = {
    transferencia: "Transferencia bancaria",
    efectivo: "Efectivo",
    tarjeta: "Tarjeta de crédito/débito",
    cripto: "Criptomonedas",
  };

  const enviarWhatsApp = () => {
    let msg = "🛒 *NUEVO ENCARGO - TKICKS*\n\n";

    productos.forEach((p, i) => {
      msg += `━━━ Producto ${i + 1} ━━━\n`;
      msg += `• Nombre: ${p.nombre}\n`;
      msg += `• Categoría: ${p.categoria}\n`;
      msg += `• Talle: ${p.talle}\n`;
      if (p.color) msg += `• Color: ${p.color}\n`;
      if (p.link) msg += `• Link: ${p.link}\n`;
      if (p.detalles) msg += `• Detalles: ${p.detalles}\n`;
      msg += `• Fotos adjuntas: ${p.fotos.length}\n\n`;
    });

    msg += "━━━ Datos personales ━━━\n";
    msg += `• Nombre: ${datos.nombreCompleto}\n`;
    msg += `• Teléfono: ${datos.telefono}\n`;
    if (datos.email) msg += `• Email: ${datos.email}\n`;
    msg += `• Ciudad: ${datos.ciudad}\n`;
    if (datos.direccion) msg += `• Dirección: ${datos.direccion}\n`;
    if (datos.notas) msg += `• Notas: ${datos.notas}\n`;

    msg += "\n━━━ Pago ━━━\n";
    msg += `• Método: ${metodoLabel[metodoPago] || metodoPago}\n`;
    msg += `• Pago: 75% del total como seña para confirmar el pedido\n`;

    // Queda guardado en /admin/consultas aunque WhatsApp no se abra o no se envíe.
    // Sin esperar la respuesta: abrir WhatsApp tiene que pasar dentro del toque.
    void saveLead({
      kind: "custom_order",
      phone: datos.telefono,
      name: datos.nombreCompleto,
      message: msg,
    }).then((r) => r.ok && trackEvent("lead_saved", "contact", { kind: "custom_order", source: "encargos" }));

    window.open(waLink(msg), "_blank");
  };

  /* ─────────────── render ─────────────── */
  return (
    <div className="mx-auto max-w-2xl pb-14 pt-3 md:pt-0">
      <div className="flex items-center gap-3">
        <h1 className="t-display text-gray-900">Encargos</h1>
        <GiveawayInlinePriceClue clueId="/encargos" label="Encargos" position={3} digit="7" />
      </div>
      <p className="mt-2 text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">
        Contanos qué buscás y te contactamos por WhatsApp.
      </p>

      {/* Pasos, como en el checkout. A los que ya pasaste se puede volver. */}
      <ol className="mt-5 grid grid-cols-3 gap-2" aria-label="Pasos">
        {PASOS.map((label, i) => (
          <li key={label} aria-current={i === paso ? "step" : undefined}>
            <button
              type="button"
              disabled={i >= paso}
              onClick={() => {
                setErrores([]);
                setPaso(i);
              }}
              className="block min-h-[44px] w-full text-left"
            >
              <span aria-hidden className={cn("block h-1 rounded-full transition-colors duration-300", i <= paso ? "bg-[#1d1d1f]" : "bg-[#d2d2d7]")} />
              <span className={cn("mt-2 block text-[14px] tracking-[-0.016em]", i === paso ? "font-semibold text-gray-900" : "text-gray-600")}>
                {i + 1}. {label}
              </span>
            </button>
          </li>
        ))}
      </ol>

      {/* La seña, antes de cargar nada */}
      <div className="mt-4 rounded-[20px] bg-parchment px-4 py-4">
        <p className="text-[15px] font-semibold tracking-[-0.016em] text-gray-900">Se confirma con una seña del 75%</p>
        <p className="mt-1 text-[14px] leading-[1.43] tracking-[-0.016em] text-gray-600">
          Pedimos el producto cuando abonás el 75% del precio. Una vez confirmado,{" "}
          <span className="font-semibold text-gray-900">el encargo no se puede cancelar ni reembolsar</span>, y no tiene cambio.{" "}
          <Link href="/terminos#encargos" className="text-primary underline">
            Ver condiciones
          </Link>
        </p>
      </div>

      {/* ─── PASO 0: Productos ─── */}
      {paso === 0 && (
        <div className="mt-7 space-y-8">
          {productos.map((prod, idx) => (
            <section key={idx} aria-labelledby={`producto-${idx}`} className={cn(idx > 0 && "border-t border-[#d6d6d6] pt-7")}>
              <div className="flex min-h-[28px] items-center justify-between">
                <h2 id={`producto-${idx}`} className="t-tagline text-gray-900">
                  {productos.length > 1 ? `Producto ${idx + 1}` : "¿Qué buscás?"}
                </h2>
                {productos.length > 1 && (
                  <button type="button" onClick={() => removeProducto(idx)} className="-my-2 min-h-[44px] px-1 text-[15px] text-primary active:opacity-60">
                    Quitar
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 items-start gap-x-3 gap-y-4">
                <label className="col-span-2 block">
                  <span className="field-label">Producto</span>
                  <input
                    type="text"
                    placeholder="Marca y modelo"
                    value={prod.nombre}
                    aria-invalid={errores.length > 0 && !prod.nombre.trim()}
                    onChange={(e) => updateProducto(idx, "nombre", e.target.value)}
                    className="field"
                  />
                </label>

                <label className="block">
                  <span className="field-label">Categoría</span>
                  <SelectBox value={prod.categoria} onChange={(v) => updateProducto(idx, "categoria", v)}>
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </SelectBox>
                </label>
                <label className="block">
                  <span className="field-label">Talle</span>
                  <SelectBox value={prod.talle} invalid={errores.length > 0 && !prod.talle} onChange={(v) => updateProducto(idx, "talle", v)}>
                    <option value="">Elegí</option>
                    {(TALLES[prod.categoria] || []).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </SelectBox>
                </label>

                <label className="col-span-2 block">
                  <span className="field-label">
                    Color <Opcional />
                  </span>
                  <input type="text" value={prod.color} onChange={(e) => updateProducto(idx, "color", e.target.value)} className="field" />
                </label>
                <label className="col-span-2 block">
                  <span className="field-label">
                    Link de referencia <Opcional />
                  </span>
                  <input
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    value={prod.link}
                    onChange={(e) => updateProducto(idx, "link", e.target.value)}
                    className="field"
                  />
                </label>
                <label className="col-span-2 block">
                  <span className="field-label">
                    Detalles <Opcional />
                  </span>
                  <textarea rows={3} value={prod.detalles} onChange={(e) => updateProducto(idx, "detalles", e.target.value)} className="field resize-none" />
                </label>

                <div className="col-span-2">
                  <p className="field-label">
                    Fotos, hasta 3 <Opcional />
                  </p>
                  <div className="flex items-center gap-3.5">
                    <button type="button" onClick={() => fileRefs.current[idx]?.click()} className="btn-apple-ghost shrink-0">
                      Elegir fotos
                    </button>
                    <span className="min-w-0 text-[14px] leading-[1.4] tracking-[-0.016em] text-gray-600">
                      {prod.fotos.length > 0
                        ? `${prod.fotos.length === 1 ? "1 foto elegida" : `${prod.fotos.length} fotos elegidas`}. Mandalas en el chat de WhatsApp.`
                        : "Después las mandás en el chat de WhatsApp."}
                    </span>
                    <input
                      ref={(el) => {
                        fileRefs.current[idx] = el;
                      }}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFiles(idx, e.target.files)}
                    />
                  </div>
                </div>
              </div>
            </section>
          ))}

          <button type="button" onClick={addProducto} className="inline-flex min-h-[44px] items-center gap-1.5 text-[17px] tracking-[-0.022em] text-primary active:opacity-60">
            <Plus className="h-4 w-4" aria-hidden />
            Agregar otro producto
          </button>
        </div>
      )}

      {/* ─── PASO 1: Datos ─── */}
      {paso === 1 && (
        <section className="mt-7" aria-labelledby="datos-title">
          <h2 id="datos-title" className="t-tagline text-gray-900">
            Tus datos
          </h2>
          <div className="mt-3 grid grid-cols-2 items-start gap-x-3 gap-y-4">
            <label className="col-span-2 block">
              <span className="field-label">Nombre y apellido</span>
              <input
                type="text"
                autoComplete="name"
                value={datos.nombreCompleto}
                aria-invalid={errores.length > 0 && !datos.nombreCompleto.trim()}
                onChange={(e) => setDatos({ ...datos, nombreCompleto: e.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="field-label">Teléfono</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={datos.telefono}
                aria-invalid={errores.length > 0 && !datos.telefono.trim()}
                onChange={(e) => setDatos({ ...datos, telefono: e.target.value })}
                className="field"
              />
            </label>
            <label className="block">
              <span className="field-label">Ciudad</span>
              <input
                type="text"
                autoComplete="address-level2"
                value={datos.ciudad}
                aria-invalid={errores.length > 0 && !datos.ciudad.trim()}
                onChange={(e) => setDatos({ ...datos, ciudad: e.target.value })}
                className="field"
              />
            </label>
            <label className="col-span-2 block">
              <span className="field-label">
                Email <Opcional />
              </span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={datos.email}
                onChange={(e) => setDatos({ ...datos, email: e.target.value })}
                className="field"
              />
            </label>
            <label className="col-span-2 block">
              <span className="field-label">
                Dirección <Opcional />
              </span>
              <input
                type="text"
                autoComplete="street-address"
                value={datos.direccion}
                onChange={(e) => setDatos({ ...datos, direccion: e.target.value })}
                className="field"
              />
            </label>
            <label className="col-span-2 block">
              <span className="field-label">
                Algo que quieras aclarar <Opcional />
              </span>
              <textarea rows={3} value={datos.notas} onChange={(e) => setDatos({ ...datos, notas: e.target.value })} className="field resize-none" />
            </label>
          </div>
        </section>
      )}

      {/* ─── PASO 2: Pago ─── */}
      {paso === 2 && (
        <section className="mt-7" aria-labelledby="pago-title">
          <h2 id="pago-title" className="t-tagline text-gray-900">
            ¿Cómo preferís pagar la seña?
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {(
              [
                { value: "transferencia", label: "Transferencia", Icon: Landmark, desc: "CBU o alias" },
                { value: "efectivo", label: "Efectivo", Icon: Banknote, desc: "Pago en mano" },
                { value: "tarjeta", label: "Tarjeta", Icon: CreditCard, desc: "Crédito o débito" },
                { value: "cripto", label: "Cripto", Icon: Bitcoin, desc: "USDT, BTC y otras" },
              ] as const
            ).map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={metodoPago === m.value}
                onClick={() => setMetodoPago(m.value)}
                className={cn(
                  "flex min-h-[112px] flex-col justify-between rounded-[18px] p-4 text-left transition-[transform,box-shadow] duration-150 active:scale-[0.985]",
                  metodoPago === m.value ? "shadow-[inset_0_0_0_2px_#0071e3]" : "shadow-[inset_0_0_0_1px_#c7c7cc]"
                )}
              >
                <m.Icon className="h-6 w-6 text-gray-900" strokeWidth={1.6} aria-hidden />
                <span>
                  <span className="block text-[16px] font-semibold leading-tight tracking-[-0.022em] text-gray-900">{m.label}</span>
                  <span className="mt-0.5 block text-[14px] leading-tight tracking-[-0.016em] text-gray-600">{m.desc}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-[20px] bg-parchment p-5">
            <h3 className="text-[17px] font-semibold tracking-[-0.022em] text-gray-900">Tu encargo</h3>
            <ul className="mt-2.5 divide-y divide-[#d6d6d6] text-[15px] tracking-[-0.016em]">
              {productos.map((p, i) => (
                <li key={i} className="py-2.5 first:pt-0">
                  <span className="block font-semibold text-gray-900">{p.nombre || `Producto ${i + 1}`}</span>
                  <span className="mt-0.5 block text-[14px] text-gray-600">
                    {p.categoria}, talle {p.talle ? p.talle.replace("Único", "único") : "a definir"}
                  </span>
                </li>
              ))}
              {datos.ciudad && (
                <li className="flex justify-between gap-4 pt-2.5">
                  <span className="text-gray-600">Envío a</span>
                  <span className="text-right text-gray-900">{datos.ciudad}</span>
                </li>
              )}
            </ul>
          </div>
        </section>
      )}

      {errores.length > 0 && (
        <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-[16px] bg-red-50 px-4 py-3.5">
          <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-red-600" aria-hidden />
          <ul className="space-y-0.5 text-[15px] leading-[1.4] tracking-[-0.016em] text-red-700">
            {errores.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ─── Navegación ─── */}
      <div className="mt-6 space-y-1">
        <button type="button" onClick={siguiente} className="btn-apple min-h-[52px] w-full">
          {paso === 2 ? "Enviar por WhatsApp" : "Continuar"}
        </button>
        {paso > 0 && (
          <button type="button" onClick={anterior} className="min-h-[48px] w-full text-[17px] tracking-[-0.022em] text-primary active:opacity-60">
            Volver
          </button>
        )}
      </div>
    </div>
  );
}

function Opcional() {
  return <span className="font-normal text-gray-600">(opcional)</span>;
}

function SelectBox({
  value,
  onChange,
  invalid = false,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className="relative block">
      <select
        value={value}
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
        className={cn("field appearance-none truncate !pr-10", !value && "!text-[#6e6e73]")}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" aria-hidden />
    </span>
  );
}
