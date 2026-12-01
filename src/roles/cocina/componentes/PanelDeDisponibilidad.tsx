import { useEffect, useId, useRef } from 'react'
import FiltroDeCategorias from '../../../compartido/ui/FiltroDeCategorias'
import iconoBuscar from '../../../compartido/ui/iconos/search-18.svg'
import iconoCerrar from '../../../compartido/ui/iconos/x.svg'
import InterruptorDeDisponibilidad from '../../../compartido/ui/InterruptorDeDisponibilidad'
import { useListaDeDisponibilidad } from '../../../compartido/ui/useListaDeDisponibilidad'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'

// La disponibilidad de los platos en Cocina (ST-38, HU-09): un <dialog> modal de 480 px pegado a la derecha, que
// tapa la columna "Listo" y deja ver "En cola" y "En preparación", donde están los pedidos afectados. Es la opción A
// del lienzo de la ST-38; el estilo del <dialog> es el de FormularioDeMesa, sin sombra (DESIGN.md).
// Se cierra con Escape, con "Cerrar" o tocando el fondo, y el foco vuelve al botón que lo abrió. Cada vez que se abre
// pide la lista de nuevo: Cocina no recibe un evento cuando el Admin apaga un plato.
export default function PanelDeDisponibilidad({ alCerrar }: { alCerrar: () => void }) {
  const lista = useListaDeDisponibilidad()
  const { platos, error, recargar, categorias, categoriaElegida, filtrados } = lista
  const { alternar, cambiando, aviso, exito, dialogo, refDelSwitch } = lista
  const ref = useRef<HTMLDialogElement>(null)
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const idTitulo = useId()

  useEffect(() => {
    const panel = ref.current
    const abrio = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (panel && !panel.open) panel.showModal()
    // El foco arranca en "Cerrar" y no en el buscador, para que en la tablet no salte el teclado al abrir.
    cerrarRef.current?.focus()
    return () => {
      panel?.close()
      if (abrio?.isConnected) abrio.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      // El diálogo de afectados se dibuja adentro de este: React le pasa su Escape y sus clics al panel. Por eso
      // los dos miran que el evento sea del panel, y Escape con los dos abiertos cierra solo el de arriba.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        alCerrar()
      }}
      // El <dialog> no tiene padding: un clic que le llega directo es un clic en el fondo oscuro.
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar()
      }}
      className="m-0 ml-auto h-dvh max-h-none w-[480px] max-w-full border-l border-linea bg-tarjeta p-0 font-inter text-texto backdrop:bg-[rgba(0,0,0,0.3)]"
    >
      <div className="flex h-full flex-col gap-4 p-6 leading-[normal]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id={idTitulo} className="titulo text-[25px]">
              Disponibilidad
            </h2>
            <p className="text-[13px] text-secundario">Apagar un plato lo saca del menú de los clientes al instante.</p>
          </div>
          <button
            ref={cerrarRef}
            type="button"
            onClick={alCerrar}
            className={`flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] border-[1.5px] border-primario px-3.5 text-[15px] font-semibold text-primario ${foco}`}
          >
            <img src={iconoCerrar} alt="" width={20} height={20} />
            Cerrar
          </button>
        </div>

        <div className="relative shrink-0">
          <img
            src={iconoBuscar}
            alt=""
            width={18}
            height={18}
            className="pointer-events-none absolute top-1/2 left-[14px] -translate-y-1/2"
          />
          <input
            type="search"
            value={lista.busqueda}
            onChange={(e) => lista.setBusqueda(e.target.value)}
            placeholder="Buscar plato"
            aria-label="Buscar plato"
            className={`h-12 w-full rounded-xl border-[1.25px] border-secundario bg-tarjeta pr-[14px] pl-[42px] text-[15px] text-texto placeholder:text-secundario ${foco}`}
          />
        </div>

        {aviso && <AvisoDeFallo>{aviso}</AvisoDeFallo>}
        {exito && (
          <p role="status" className="rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-[15px] font-semibold">
            {exito}
          </p>
        )}

        {platos === null && !error ? (
          <p className="py-10 text-center text-[13px] text-secundario">Cargando la carta…</p>
        ) : error && platos === null ? (
          <div className="py-10 text-center">
            <p role="alert">{error}</p>
            <button
              type="button"
              onClick={recargar}
              className={`mt-4 h-11 rounded-[14px] border-[1.5px] border-primario px-[18px] text-[15px] font-semibold text-primario ${foco}`}
            >
              Probá de nuevo
            </button>
          </div>
        ) : platos?.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-secundario">Todavía no hay platos en la carta.</p>
        ) : (
          <>
            <div className="flex shrink-0 flex-wrap gap-2">
              <FiltroDeCategorias categorias={categorias} elegida={categoriaElegida} alElegir={lista.setCategoriaId} />
            </div>

            {error && (
              <p role="alert" className="text-[13px] text-secundario">
                {error}{' '}
                <button type="button" onClick={recargar} className={`inline-flex min-h-11 items-center font-semibold underline ${foco}`}>
                  Probá de nuevo
                </button>
              </p>
            )}

            {filtrados.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-secundario">No hay platos con ese filtro.</p>
            ) : (
              // Sin páginas: la lista scrollea sola y el resto del panel queda quieto.
              <ul className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6">
                {filtrados.map((p) => (
                  <li key={p.id} className="flex h-16 items-center justify-between gap-3 border-t border-linea">
                    <div className="min-w-0">
                      <p className={`truncate text-base font-semibold ${p.disponible ? 'text-texto' : 'text-secundario'}`}>
                        {p.nombre}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-secundario">{p.categoria.nombre}</p>
                    </div>
                    {/* Ancho fijo, así el riel no se corre cuando el texto pasa de "Disponible" a "No disponible". */}
                    <div className="w-[164px] shrink-0 text-[15px]">
                      <InterruptorDeDisponibilidad
                        ref={refDelSwitch(p.id)}
                        nombre={p.nombre}
                        activo={p.disponible}
                        textoActivo="Disponible"
                        textoInactivo="No disponible"
                        deshabilitado={cambiando === p.id}
                        alTocar={() => alternar(p)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {dialogo}
    </dialog>
  )
}
