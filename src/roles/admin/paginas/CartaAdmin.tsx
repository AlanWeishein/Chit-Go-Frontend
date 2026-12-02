import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  listarCategorias,
  listarPlatosAdmin,
  type CategoriaAdmin,
  type PlatoAdmin,
} from '../../../compartido/api/admin'
import { textoDelError } from '../../../compartido/api/errores'
import type { Pagina } from '../../../compartido/api/paginacion'
import iconoAnterior from '../../../compartido/ui/iconos/arrow-l-primario.svg'
import iconoSiguiente from '../../../compartido/ui/iconos/chevron-r-primario.svg'
import iconoCategorias from '../../../compartido/ui/iconos/list.svg'
import iconoEditar from '../../../compartido/ui/iconos/pencil.svg'
import iconoPlato from '../../../compartido/ui/iconos/plate-18.svg'
import iconoNuevo from '../../../compartido/ui/iconos/plus-blanco.svg'
import iconoBuscar from '../../../compartido/ui/iconos/search-18.svg'
import iconoDestacado from '../../../compartido/ui/iconos/star.svg'
import iconoEtiqueta from '../../../compartido/ui/iconos/tag.svg'
import FiltroDeCategorias from '../../../compartido/ui/FiltroDeCategorias'
import InterruptorDeDisponibilidad from '../../../compartido/ui/InterruptorDeDisponibilidad'
import { useCambioDeDisponibilidad } from '../../../compartido/ui/useCambioDeDisponibilidad'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'
import { cantidadDePlatos, precio } from '../../cliente/formato'
import FormularioDePlato from '../componentes/FormularioDePlato'

const POR_PAGINA = 7
const ESPERA = 300 // ms sin teclear antes de buscar (ST-42)

const rotulo = 'text-[11px] leading-[normal] font-semibold tracking-[0.66px] text-secundario uppercase'
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'
const botonContorno = 'boton boton-secundario flex h-11 px-[18px] text-[15px]'

// La imagen del plato es una URL o una ruta del front que carga el Admin. Si no hay o no carga, va el ícono del Mockup.
function ImagenDelPlato({ url }: { url: string | null }) {
  const [fallo, setFallo] = useState(false)
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-linea">
      {url && !fallo ? (
        <img src={url} alt="" width={40} height={40} className="size-full object-cover" onError={() => setFallo(true)} />
      ) : (
        <img src={iconoPlato} alt="" width={18} height={18} />
      )}
    </span>
  )
}

// `vez` cambia siempre: dos avisos iguales seguidos vuelven a contar los 5 segundos.
interface Aviso {
  texto: string
  vez: number
}

// P-14, la carta del Admin (HU-12). El back pagina, busca y filtra por categoría (ST-42): cada página es un
// GET /admin/platos. Las categorías de los chips vienen enteras. El switch de disponible y el diálogo de pedidos
// afectados son los de la P-10. El alta y la edición se abren en un diálogo sobre la carta (ST-39), sin el id en la
// URL. Desde el Dashboard se llega con `state: { abrir: 'nuevo' }`.
export default function CartaAdmin() {
  const location = useLocation()
  const navigate = useNavigate()

  const [page, setPage] = useState(0)
  const [busqueda, setBusqueda] = useState('') // lo que está escrito
  const [q, setQ] = useState('') // lo que se le pide al back, ESPERA ms después de la última tecla
  const [categoriaId, setCategoriaId] = useState<number | null>(null)
  const [intento, setIntento] = useState(0) // sube para volver a pedir la misma página y las categorías
  const [datos, setDatos] = useState<Pagina<PlatoAdmin> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [claveListo, setClaveListo] = useState<string | null>(null)
  const [categorias, setCategorias] = useState<CategoriaAdmin[] | null>(null)
  const [errorCategorias, setErrorCategorias] = useState<string | null>(null)
  // El plato del diálogo, o null para el alta. Sin diálogo, null afuera. `desdeAfuera`: lo abrió el Dashboard.
  const [formulario, setFormulario] = useState<{ plato: PlatoAdmin | null; desdeAfuera?: boolean } | null>(() =>
    (location.state as { abrir?: string } | null)?.abrir === 'nuevo' ? { plato: null, desdeAfuera: true } : null,
  )
  const [avisoDelFormulario, setAvisoDelFormulario] = useState<Aviso | null>(null)
  const ultimoPedido = useRef(0) // vale solo la última respuesta
  const vez = useRef(0)
  const refNuevo = useRef<HTMLButtonElement>(null)
  const focoANuevo = useRef(false)

  const clave = `${page}|${q}|${categoriaId ?? ''}|${intento}`
  const cargando = claveListo !== clave

  useEffect(() => {
    const numero = ++ultimoPedido.current
    listarPlatosAdmin(page, POR_PAGINA, { q: q || undefined, categoriaId: categoriaId ?? undefined })
      .then((pagina) => {
        if (numero !== ultimoPedido.current) return
        // La página quedó más allá de la última (al editar, un plato cambió de categoría y la lista filtrada se
        // achicó): se pide la última. Mientras llega, queda a la vista la que estaba.
        if (page > 0 && pagina.contenido.length === 0 && pagina.totalElementos > 0) {
          setPage(pagina.totalPaginas - 1)
          return
        }
        setDatos(pagina)
        setError(null)
        setClaveListo(clave)
      })
      .catch((err) => {
        if (numero !== ultimoPedido.current) return
        setError(textoDelError(err))
        setClaveListo(clave)
      })
  }, [clave, page, q, categoriaId])

  // Las categorías, enteras: los chips y la bajada. Se vuelven a pedir con la página, no al pasar de página.
  useEffect(() => {
    let vigente = true
    listarCategorias()
      .then((cats) => {
        if (!vigente) return
        setCategorias(cats)
        setErrorCategorias(null)
      })
      .catch((err) => vigente && setErrorCategorias(textoDelError(err)))
    return () => {
      vigente = false
    }
  }, [intento])

  // La búsqueda sale ESPERA ms después de la última tecla, y vuelve a la primera página en el mismo evento: un solo
  // pedido. Si el texto sin los espacios de los costados no cambió, no se pide nada.
  useEffect(() => {
    const texto = busqueda.trim()
    if (texto === q) return
    const id = setTimeout(() => {
      setQ(texto)
      setPage(0)
    }, ESPERA)
    return () => clearTimeout(id)
  }, [busqueda, q])

  function recargar() {
    setIntento((n) => n + 1)
  }

  // El pedido de abrir el alta (del Dashboard) se limpia, para que el diálogo no vuelva a abrirse al recargar.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // El aviso se va solo a los 5 segundos.
  useEffect(() => {
    if (!avisoDelFormulario) return
    const id = setTimeout(() => setAvisoDelFormulario(null), 5000)
    return () => clearTimeout(id)
  }, [avisoDelFormulario])

  // Si el diálogo lo abrió el Dashboard, el botón que lo abrió ya no está: al cerrar, el foco va a "Nuevo plato".
  // Corre después de que el diálogo devuelve el foco, que en ese caso queda en el body.
  useEffect(() => {
    if (formulario || !focoANuevo.current) return
    focoANuevo.current = false
    refNuevo.current?.focus()
  }, [formulario])

  const { alternar, cambiando, aviso, exito, dialogo, refDelSwitch } = useCambioDeDisponibilidad(recargar)

  // Cambiar de categoría vuelve a la primera página en el mismo evento, sin esperar.
  function elegirCategoria(id: number | null) {
    setCategoriaId(id)
    setPage(0)
  }

  const filas = datos?.contenido ?? []
  // Cada plato tiene una categoría, así que el total de la carta es la suma, sin importar el filtro.
  const totalPlatos = categorias?.reduce((suma, c) => suma + c.platos, 0) ?? null
  const errorDeArriba = error ?? errorCategorias

  return (
    <section className="flex min-h-full flex-col gap-[18px] bg-fondo px-8 pt-7 pb-6 font-inter text-texto">
      <header className="flex min-h-11 items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5 leading-[normal]">
          <h1 className="titulo text-[25px]">Menú</h1>
          {categorias && totalPlatos !== null && (
            <p className="text-[13px] text-secundario">
              {cantidadDePlatos(totalPlatos)} · {categorias.length === 1 ? '1 categoría' : `${categorias.length} categorías`}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2.5">
          <Link to="/admin/menu/categorias" className={botonContorno}>
            <img src={iconoCategorias} alt="" width={20} height={20} />
            Categorías
          </Link>
          <button
            ref={refNuevo}
            type="button"
            onClick={() => setFormulario({ plato: null })}
            className="boton boton-principal flex h-11 px-[18px] text-[15px]"
          >
            <img src={iconoNuevo} alt="" width={20} height={20} />
            Nuevo plato
          </button>
        </div>
      </header>

      {aviso && <AvisoDeFallo>{aviso}</AvisoDeFallo>}
      {avisoDelFormulario && (
        <p
          key={avisoDelFormulario.vez}
          role="status"
          className="rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-[15px] font-semibold"
        >
          {avisoDelFormulario.texto}
        </p>
      )}
      {exito && (
        <p role="status" className="rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-[15px] font-semibold">
          {exito}
        </p>
      )}

      {datos === null && error ? (
        <div className="py-10 text-center">
          <p role="alert">{error}</p>
          <button type="button" onClick={recargar} className={`mt-4 ${botonContorno} mx-auto`}>
            Probá de nuevo
          </button>
        </div>
      ) : datos === null ? (
        <p className="py-10 text-center text-secundario">Cargando la carta…</p>
      ) : totalPlatos === 0 ? (
        <p className="py-10 text-center text-secundario">Todavía no hay platos en la carta.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-[240px] shrink-0">
              <img
                src={iconoBuscar}
                alt=""
                width={18}
                height={18}
                className="pointer-events-none absolute top-1/2 left-[14px] -translate-y-1/2"
              />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar plato"
                aria-label="Buscar plato"
                className={`h-12 w-full rounded-xl border-[1.25px] border-secundario bg-tarjeta pr-[14px] pl-[42px] text-[15px] text-texto placeholder:text-secundario ${foco}`}
              />
            </div>
            <FiltroDeCategorias categorias={categorias ?? []} elegida={categoriaId} alElegir={elegirCategoria} />
          </div>

          {errorDeArriba && (
            <p role="alert" className="text-[13px] text-secundario">
              No se pudo actualizar la lista. {errorDeArriba}{' '}
              <button type="button" onClick={recargar} className={`inline-flex min-h-11 items-center font-semibold underline ${foco}`}>
                Probá de nuevo
              </button>
            </p>
          )}

          {filas.length === 0 ? (
            <p aria-busy={cargando} className="py-10 text-center text-secundario">
              No hay platos con ese filtro.
            </p>
          ) : (
            <>
              <div aria-busy={cargando} className={`overflow-x-auto ${cargando ? 'opacity-60' : ''}`}>
                <table className="w-full min-w-[860px] table-fixed border-collapse text-left text-[13px] leading-[normal]">
                  <thead>
                    <tr className={`h-[35px] border-b border-linea ${rotulo}`}>
                      <th className="px-2.5 font-semibold">Plato</th>
                      <th className="w-[110px] px-2.5 font-semibold">Categoría</th>
                      <th className="w-[90px] px-2.5 font-semibold">Precio</th>
                      <th className="w-[130px] px-2.5 font-semibold">Etiquetas</th>
                      <th className="w-[150px] px-2.5 font-semibold">Destacado</th>
                      <th className="w-[120px] px-2.5 font-semibold">Disponible</th>
                      <th className="w-[110px] px-2.5">
                        <span className="sr-only">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((p) => (
                      <tr key={p.id} className="h-[59px] last:h-[58px] not-first:border-t not-first:border-linea">
                        <td className="px-2.5">
                          <div className="flex items-center gap-1.5">
                            <ImagenDelPlato key={p.imagenUrl ?? ''} url={p.imagenUrl} />
                            <div className="flex min-w-0 flex-col">
                              <p className="truncate font-medium">{p.nombre}</p>
                              {p.descripcion && <p className="truncate text-secundario">{p.descripcion}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5">{p.categoria.nombre}</td>
                        <td className="px-2.5">{precio(p.precio)}</td>
                        <td className="px-2.5">
                          {p.etiquetas.length === 0 ? (
                            '—'
                          ) : (
                            <ul className="flex flex-wrap gap-1 py-1">
                              {p.etiquetas.map((e) => (
                                <li
                                  key={e.id}
                                  className="inline-flex items-center gap-1 rounded-md bg-linea py-1 pr-[9px] pl-[7px] text-xs leading-[normal] font-medium whitespace-nowrap"
                                >
                                  <img src={iconoEtiqueta} alt="" width={14} height={14} />
                                  {e.nombre}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="px-2.5">
                          {p.destacado ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-suave py-1 pr-[9px] pl-[7px] text-xs leading-[normal] font-medium whitespace-nowrap">
                              <img src={iconoDestacado} alt="" width={14} height={14} />
                              Menú del día
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-2.5">
                          <InterruptorDeDisponibilidad
                            ref={refDelSwitch(p.id)}
                            nombre={p.nombre}
                            activo={p.disponible}
                            textoActivo="Sí"
                            textoInactivo="No"
                            deshabilitado={cambiando === p.id}
                            alTocar={() => alternar(p)}
                          />
                        </td>
                        <td className="px-2.5">
                          <button
                            type="button"
                            onClick={() => setFormulario({ plato: p })}
                            aria-label={`Editar ${p.nombre}`}
                            className={`flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold underline ${foco}`}
                          >
                            <img src={iconoEditar} alt="" width={20} height={20} />
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-4">
                <p className="text-[13px] text-secundario">
                  Mostrando {filas.length} de {datos.totalElementos}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0 || cargando}
                    className={botonContorno}
                  >
                    <img src={iconoAnterior} alt="" width={20} height={20} />
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page >= datos.totalPaginas - 1 || cargando}
                    className={botonContorno}
                  >
                    <img src={iconoSiguiente} alt="" width={20} height={20} />
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {formulario && (
        <FormularioDePlato
          key={formulario.plato?.id ?? 'nuevo'}
          plato={formulario.plato}
          alCerrar={(texto) => {
            focoANuevo.current = !!formulario.desdeAfuera
            setFormulario(null)
            if (texto) setAvisoDelFormulario({ texto, vez: ++vez.current })
            // Se vuelve a pedir siempre: aunque se cierre sin guardar, pudo haber un alta a medias o una foto subida.
            recargar()
          }}
        />
      )}

      {dialogo}
    </section>
  )
}
