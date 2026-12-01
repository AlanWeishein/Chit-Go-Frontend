import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  crearPlato,
  destacarPlato,
  editarPlato,
  listarCategorias,
  listarEtiquetas,
  subirImagenDePlato,
  type CategoriaAdmin,
  type EtiquetaAdmin,
  type PlatoAdmin,
} from '../../../compartido/api/admin'
import { textoDelError } from '../../../compartido/api/errores'
import iconoAlerta from '../../../compartido/ui/iconos/alert.svg'
import iconoElegida from '../../../compartido/ui/iconos/check-16.svg'
import iconoGuardar from '../../../compartido/ui/iconos/check-blanco.svg'
import iconoDesplegar from '../../../compartido/ui/iconos/chevron-d.svg'
import iconoSubir from '../../../compartido/ui/iconos/download.svg'
import iconoPlato from '../../../compartido/ui/iconos/plate-36.svg'
import iconoMas from '../../../compartido/ui/iconos/plus.svg'
import iconoCancelar from '../../../compartido/ui/iconos/x.svg'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'
import { useGuardiaDeSalida } from '../guardiaDeSalida'
import {
  DESCRIPCION_MAX,
  NOMBRE_MAX,
  errorDeArchivo,
  errorDeNombre,
  leerPrecio,
} from '../validarPlato'
import ErrorDeCampo from './ErrorDeCampo'

// P-14b (HU-12): el alta y la edición de un plato, en un <dialog> sobre la carta (ST-39). No tiene ruta propia, así
// el id no se ve en la URL. El plato llega de la carta: no hay un GET de un plato solo.
//
// El back guarda en pedidos separados: el plato (POST o PUT /{id}), la foto (POST /{id}/imagen) y el destacado
// (PATCH /{id}/destacado). Al editar, la foto se sube apenas se elige.

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'
const focoDelCampo = 'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primario'
const rotulo = 'text-[13px] leading-[normal] font-medium'
const botonContorno = `flex items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-primario px-[18px] font-semibold text-primario disabled:opacity-[.38] ${foco}`
const botonLleno = `flex items-center justify-center gap-2 rounded-[14px] bg-primario px-[18px] font-semibold text-texto-boton disabled:opacity-[.38] ${foco}`

// El borde del campo con error pasa a 2 px, como los de Nombre y Precio en el Mockup.
const bordeDe = (conError: boolean) => (conError ? 'border-2 border-primario' : 'border-[1.25px] border-secundario')
const campo = (conError: boolean) =>
  `h-12 w-full rounded-xl bg-tarjeta px-3.5 text-[15px] leading-[normal] text-texto placeholder:text-secundario ${bordeDe(conError)} ${foco}`

const mismasEtiquetas = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id))

// La vista previa de la imagen: la del plato, la que se acaba de elegir, o el ícono si no hay o no carga. Con `key` en la URL se reinicia
// cuando cambia, para que una imagen rota no deje el ícono pegado.
function VistaPrevia({ url }: { url: string | null }) {
  const [fallo, setFallo] = useState(false)
  return (
    <div className="flex h-[130px] items-center justify-center overflow-hidden rounded-xl bg-tarjeta">
      {url && !fallo ? (
        <img src={url} alt="Vista previa de la imagen" className="size-full object-cover" onError={() => setFallo(true)} />
      ) : (
        <img src={iconoPlato} alt="" width={36} height={36} />
      )}
    </div>
  )
}

interface Datos {
  categorias: CategoriaAdmin[]
  etiquetas: EtiquetaAdmin[]
  plato: PlatoAdmin | null // null: es un alta
}

// Lo que comparten la carga y los campos con el diálogo que los contiene.
interface Contexto {
  alCerrar: (aviso?: string) => void
  // El alta creó el plato pero falló la foto o el destacado: se pasa a su edición con ese aviso.
  alCrear: (plato: PlatoAdmin, aviso: string) => void
  // Los campos dejan acá su forma de cerrar, que pregunta si hay cambios sin guardar.
  pedirCierreRef: RefObject<(() => void) | null>
}

export default function FormularioDePlato({
  plato,
  alCerrar,
}: {
  plato: PlatoAdmin | null // null: alta
  alCerrar: (aviso?: string) => void
}) {
  // Después de un alta a medias, el mismo diálogo pasa a la edición del recién creado. La key reinicia el formulario.
  const [abierto, setAbierto] = useState<{ plato: PlatoAdmin | null; aviso: string | null }>({ plato, aviso: null })
  const dialogoRef = useRef<HTMLDialogElement>(null)
  const pedirCierreRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const dialogo = dialogoRef.current
    const abrio = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (dialogo && !dialogo.open) dialogo.showModal()
    return () => {
      dialogo?.close()
      if (abrio?.isConnected) abrio.focus()
    }
  }, [])

  // Escape, el fondo, la cruz y "Cancelar" pasan por la misma pregunta. Mientras carga, se cierra directo.
  function pedirCierre() {
    if (pedirCierreRef.current) pedirCierreRef.current()
    else alCerrar()
  }

  return (
    <dialog
      ref={dialogoRef}
      aria-labelledby="titulo-plato"
      // El Escape se toma en el keydown: Chrome no deja frenar el segundo `cancel` seguido sin un clic en el medio.
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || (e.target as Element).closest('dialog') !== e.currentTarget) return
        e.preventDefault()
        pedirCierre()
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        pedirCierre()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) pedirCierre()
      }}
      className="m-auto max-h-[calc(100dvh-48px)] w-[calc(100%-48px)] max-w-[1080px] overflow-y-auto rounded-3xl bg-fondo p-0 text-texto shadow-xl backdrop:bg-[rgba(0,0,0,0.42)]"
    >
      <Carga
        key={abierto.plato?.id ?? 'nuevo'}
        plato={abierto.plato}
        aviso={abierto.aviso}
        contexto={{ alCerrar, alCrear: (creado, aviso) => setAbierto({ plato: creado, aviso }), pedirCierreRef }}
      />
    </dialog>
  )
}

function Carga({ plato, aviso, contexto }: { plato: PlatoAdmin | null; aviso: string | null; contexto: Contexto }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    Promise.all([listarCategorias(), listarEtiquetas()])
      .then(([categorias, etiquetas]) => vigente && setDatos({ categorias, etiquetas, plato }))
      .catch((err) => vigente && setError(textoDelError(err)))
    return () => {
      vigente = false
    }
  }, [plato, intento])

  const titulo = (
    <h2 id="titulo-plato" className="sr-only">
      {plato ? plato.nombre : 'Nuevo plato'}
    </h2>
  )

  if (error) {
    return (
      <section className="flex flex-col items-center gap-4 bg-fondo px-8 py-10 font-inter text-texto">
        {titulo}
        <p role="alert">{error}</p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => {
              setError(null)
              setIntento((n) => n + 1)
            }}
            className={`h-11 text-[15px] ${botonContorno}`}
          >
            Probá de nuevo
          </button>
          <button type="button" onClick={() => contexto.alCerrar()} className={`h-11 text-[15px] ${botonContorno}`}>
            <img src={iconoCancelar} alt="" width={20} height={20} />
            Cerrar
          </button>
        </div>
      </section>
    )
  }
  if (!datos) {
    return (
      <section className="bg-fondo px-8 py-10 font-inter text-secundario">
        {titulo}
        <p className="text-center">{plato ? 'Cargando el plato…' : 'Cargando…'}</p>
      </section>
    )
  }
  return <CamposDelPlato datos={datos} avisoInicial={aviso} contexto={contexto} />
}

function CamposDelPlato({
  datos: { categorias, etiquetas, ...datos },
  avisoInicial,
  contexto,
}: {
  datos: Datos
  avisoInicial: string | null
  contexto: Contexto
}) {
  const { alCerrar, alCrear, pedirCierreRef } = contexto
  const navigate = useNavigate()

  // `plato` es lo que tiene el back; los campos, lo que se ve. Si la edición sale a medias, pasa a ser lo guardado.
  const [plato, setPlato] = useState(datos.plato)
  const categoriaInicial = String(plato?.categoria.id ?? categorias[0]?.id ?? '')

  const [nombre, setNombre] = useState(plato?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(plato?.descripcion ?? '')
  // El precio se escribe como texto: con 9500,5 o 9.500 no hay un número hasta que se lee.
  const [precioTexto, setPrecioTexto] = useState(plato ? String(plato.precio) : '')
  const [categoriaId, setCategoriaId] = useState(categoriaInicial)
  const [etiquetaIds, setEtiquetaIds] = useState<number[]>(plato?.etiquetas.map((e) => e.id) ?? [])
  // La imagenUrl que va en el PUT. Al editar, la foto se sube en el momento y esta pasa a ser la ruta que devuelve
  // el back: si quedara la vieja, "Guardar plato" la volvería a poner.
  const [imagen, setImagen] = useState(plato?.imagenUrl ?? null)
  // En el alta no hay id al que subirla: la foto elegida espera al "Guardar plato" y se ve con una URL local.
  const [fotoPendiente, setFotoPendiente] = useState<File | null>(null)
  const [vistaLocal, setVistaLocal] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [errorDeFoto, setErrorDeFoto] = useState<string | null>(null)
  const [destacado, setDestacado] = useState(plato?.destacado ?? false)

  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Si el alta salió bien y la foto o el destacado no, se llega acá con ese aviso (ver `guardar`).
  const [aviso, setAviso] = useState<string | null>(avisoInicial)
  const [salida, setSalida] = useState<{ continuar: () => void } | null>(null)
  const ocupadoRef = useRef(false) // guardando o subiendo la foto: el estado llega un render tarde

  const refNombre = useRef<HTMLInputElement>(null)
  const refPrecio = useRef<HTMLInputElement>(null)
  const refArchivo = useRef<HTMLInputElement>(null)
  const refSeguirAca = useRef<HTMLButtonElement>(null)

  // Al abrir, el foco va al nombre (como FormularioDeEmpleado).
  useEffect(() => {
    refNombre.current?.focus()
  }, [])

  // La URL local de la foto pendiente se libera al cambiarla o al cerrar el diálogo.
  useEffect(() => {
    if (!fotoPendiente) return
    const url = URL.createObjectURL(fotoPendiente)
    setVistaLocal(url)
    return () => {
      URL.revokeObjectURL(url)
      setVistaLocal(null)
    }
  }, [fotoPendiente])

  const lectura = leerPrecio(precioTexto)
  const errores = {
    nombre: errorDeNombre(nombre),
    precio: lectura.error,
  }
  const mostrar = intentado ? errores : { nombre: null, precio: null }
  const sinCategorias = categorias.length === 0

  // La foto de la edición ya quedó guardada al subirla: no cuenta como cambio.
  const hayCambios = plato
    ? nombre !== plato.nombre ||
      descripcion !== (plato.descripcion ?? '') ||
      precioTexto !== String(plato.precio) ||
      categoriaId !== String(plato.categoria.id) ||
      !mismasEtiquetas(etiquetaIds, plato.etiquetas.map((e) => e.id)) ||
      destacado !== plato.destacado
    : !!nombre.trim() ||
      !!descripcion.trim() ||
      !!precioTexto.trim() ||
      categoriaId !== categoriaInicial ||
      etiquetaIds.length > 0 ||
      fotoPendiente !== null ||
      destacado

  // El marco consulta esta guardia antes de navegar desde su menú o de cerrar la sesión (como el empleado).
  const pedirSalida = useCallback((continuar: () => void) => {
    setSalida({ continuar })
    return true
  }, [])
  useGuardiaDeSalida(hayCambios && !guardando ? pedirSalida : null)

  // Recargar o cerrar la pestaña: el aviso es el del navegador.
  useEffect(() => {
    if (!hayCambios) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [hayCambios])

  useEffect(() => {
    if (salida) refSeguirAca.current?.focus()
  }, [salida])

  // La cruz, "Cancelar", Escape y el clic en el fondo. Mientras guarda o sube la foto, no se cierra.
  function cerrar() {
    if (ocupadoRef.current) return
    if (hayCambios) pedirSalida(() => alCerrar())
    else alCerrar()
  }

  // El diálogo de afuera llama a la versión de este render, que sabe si hay cambios.
  useEffect(() => {
    pedirCierreRef.current = cerrar
    return () => {
      pedirCierreRef.current = null
    }
  })

  // "Gestionar etiquetas" sale de la carta: con cambios, pregunta antes.
  function irAEtiquetas() {
    if (ocupadoRef.current) return
    const ir = () => navigate('/admin/menu/categorias')
    if (hayCambios) pedirSalida(ir)
    else ir()
  }

  function alternarEtiqueta(id: number) {
    setEtiquetaIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  async function elegirFoto(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // para que elegir el mismo archivo otra vez vuelva a disparar el cambio
    if (!archivo) return
    const error = errorDeArchivo(archivo)
    setErrorDeFoto(error)
    if (error) return
    if (!plato) {
      setFotoPendiente(archivo)
      return
    }
    ocupadoRef.current = true
    setSubiendo(true)
    try {
      const conFoto = await subirImagenDePlato(plato.id, archivo)
      setImagen(conFoto.imagenUrl)
    } catch (err) {
      setErrorDeFoto(textoDelError(err))
    } finally {
      ocupadoRef.current = false
      setSubiendo(false)
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (ocupadoRef.current) return
    setIntentado(true)
    setAviso(null)
    setSalida(null)
    if (errores.nombre || errores.precio) {
      ;(errores.nombre ? refNombre : refPrecio).current?.focus()
      return
    }
    if (lectura.precio === null) return
    ocupadoRef.current = true
    setGuardando(true)
    const nom = nombre.trim()
    try {
      const cuerpo = {
        nombre: nom,
        descripcion: descripcion.trim() || null,
        precio: lectura.precio,
        categoriaId: Number(categoriaId),
        imagenUrl: imagen,
        etiquetaIds,
      }
      // Primero el plato, después la foto del alta y, si el destacado cambió, el destacado: son llamadas aparte del back.
      // `actual` es lo último que devolvió el back.
      let actual = plato ? await editarPlato(plato.id, cuerpo) : await crearPlato(cuerpo)
      const fallas: string[] = []
      if (!plato && fotoPendiente) {
        try {
          actual = await subirImagenDePlato(actual.id, fotoPendiente)
        } catch (err) {
          fallas.push(`no se pudo subir la imagen. ${textoDelError(err)}`)
        }
      }
      if (destacado !== (plato?.destacado ?? false)) {
        try {
          await destacarPlato(actual.id, destacado)
          actual = { ...actual, destacado }
        } catch (err) {
          fallas.push(`no se pudo cambiar el menú del día. ${textoDelError(err)}`)
        }
      }
      if (fallas.length > 0) {
        // El plato ya quedó guardado: no se deja el alta abierta, para que otro "Guardar plato" no lo cree dos veces.
        const texto = `El plato se guardó, pero ${fallas.join(' Y ')}`
        if (plato) {
          setPlato(actual)
          setAviso(texto)
        } else alCrear(actual, texto)
        return
      }
      alCerrar(plato ? `Se guardaron los cambios de ${nom}.` : `Se dio de alta ${nom}.`)
    } catch (err) {
      setAviso(textoDelError(err))
    } finally {
      ocupadoRef.current = false
      setGuardando(false)
    }
  }

  const ocupado = guardando || subiendo

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-[18px] bg-fondo px-8 pt-7 pb-6 font-inter text-texto">
      <header className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5 leading-[normal]">
          <h2 id="titulo-plato" className="titulo truncate text-[25px]">
            {plato ? plato.nombre : 'Nuevo plato'}
          </h2>
          <p className="text-[13px] text-secundario">
            {plato
              ? 'Menú › Editar plato · los cambios quedan registrados en la auditoría'
              : 'Menú › Nuevo plato · el alta queda registrada en la auditoría'}
          </p>
        </div>
        <button
          type="button"
          onClick={cerrar}
          disabled={ocupado}
          className={`flex h-11 shrink-0 items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold underline disabled:opacity-[.38] ${foco}`}
        >
          <img src={iconoCancelar} alt="" width={20} height={20} />
          Cerrar
        </button>
      </header>

      {aviso && <AvisoDeFallo>{aviso}</AvisoDeFallo>}
      {sinCategorias && <AvisoDeFallo>Para cargar un plato necesitás al menos una categoría.</AvisoDeFallo>}
      {salida && hayCambios && (
        <div role="alert" className="flex flex-col gap-3 rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3.5">
          <div className="flex items-start gap-3">
            <img src={iconoAlerta} alt="" width={20} height={20} className="shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-[15px] font-semibold">Tenés cambios sin guardar</p>
              <p className="text-[13px] leading-[1.4]">Si salís ahora, se pierden.</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <button type="button" onClick={() => salida.continuar()} className={`h-11 text-[15px] ${botonContorno}`}>
              Salir sin guardar
            </button>
            <button ref={refSeguirAca} type="button" onClick={() => setSalida(null)} className={`h-11 text-[15px] ${botonLleno}`}>
              Seguir acá
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="plato-nombre" className={rotulo}>
              Nombre
            </label>
            <input
              ref={refNombre}
              id="plato-nombre"
              type="text"
              value={nombre}
              maxLength={NOMBRE_MAX}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej.: Milanesa napolitana con puré"
              aria-invalid={mostrar.nombre !== null}
              aria-describedby={mostrar.nombre ? 'plato-nombre-error' : undefined}
              className={campo(mostrar.nombre !== null)}
            />
            {mostrar.nombre && <ErrorDeCampo id="plato-nombre-error">{mostrar.nombre}</ErrorDeCampo>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="plato-descripcion" className={rotulo}>
              Descripción
            </label>
            <textarea
              id="plato-descripcion"
              value={descripcion}
              maxLength={DESCRIPCION_MAX}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej.: Con papas fritas o puré, a elección."
              className={`h-[88px] w-full resize-none rounded-xl bg-tarjeta px-3.5 pt-3 text-[15px] leading-[normal] text-texto placeholder:text-secundario ${bordeDe(false)} ${foco}`}
            />
          </div>

          <div className="flex items-start gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <label htmlFor="plato-precio" className={rotulo}>
                Precio
              </label>
              <div
                className={`flex h-12 w-full items-center gap-1 rounded-xl bg-tarjeta px-3.5 text-[15px] leading-[normal] ${bordeDe(mostrar.precio !== null)} ${focoDelCampo}`}
              >
                <span aria-hidden="true">$</span>
                <input
                  ref={refPrecio}
                  id="plato-precio"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={precioTexto}
                  onChange={(e) => setPrecioTexto(e.target.value)}
                  placeholder="0"
                  aria-invalid={mostrar.precio !== null}
                  aria-describedby={mostrar.precio ? 'plato-precio-error' : undefined}
                  className="h-full min-w-0 flex-1 bg-transparent text-texto placeholder:text-secundario focus:outline-none"
                />
              </div>
              {mostrar.precio && <ErrorDeCampo id="plato-precio-error">{mostrar.precio}</ErrorDeCampo>}
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <label htmlFor="plato-categoria" className={rotulo}>
                Categoría
              </label>
              <div className="relative">
                <select
                  id="plato-categoria"
                  value={categoriaId}
                  onChange={(e) => setCategoriaId(e.target.value)}
                  disabled={sinCategorias}
                  className={`${campo(false)} appearance-none pr-10`}
                >
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                <img
                  src={iconoDesplegar}
                  alt=""
                  width={18}
                  height={18}
                  className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
                />
              </div>
            </div>
          </div>

          <div role="group" aria-labelledby="plato-etiquetas" className="flex flex-col gap-3.5">
            <p id="plato-etiquetas" className={rotulo}>
              Etiquetas
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {etiquetas.map((et) => {
                const elegida = etiquetaIds.includes(et.id)
                return (
                  <button
                    key={et.id}
                    type="button"
                    aria-pressed={elegida}
                    onClick={() => alternarEtiqueta(et.id)}
                    className={`flex h-11 items-center rounded-full text-[13px] leading-[normal] ${foco} ${
                      elegida ? 'gap-1.5 bg-suave pr-3.5 pl-2.5 font-medium' : 'border border-secundario px-3.5'
                    }`}
                  >
                    {elegida && <img src={iconoElegida} alt="" width={16} height={16} />}
                    {et.nombre}
                  </button>
                )
              })}
              <button type="button" onClick={irAEtiquetas} disabled={ocupado} className={`h-11 text-[14px] ${botonContorno}`}>
                <img src={iconoMas} alt="" width={20} height={20} />
                Gestionar etiquetas
              </button>
            </div>
          </div>
        </div>

        <div className="flex w-[300px] shrink-0 flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-2xl bg-linea p-[18px]">
            <h3 className="text-[16px] leading-[normal] font-semibold">Imagen</h3>
            <VistaPrevia key={vistaLocal ?? imagen ?? ''} url={vistaLocal ?? imagen} />
            {/* El input del archivo no se ve: lo abre el botón del Mockup, que es el que recibe el foco. */}
            <input
              ref={refArchivo}
              type="file"
              accept="image/jpeg,image/png"
              onChange={elegirFoto}
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => refArchivo.current?.click()}
              disabled={ocupado}
              className={`h-11 w-full text-[14px] ${botonContorno}`}
            >
              <img src={iconoSubir} alt="" width={20} height={20} />
              {subiendo ? 'Subiendo…' : 'Subir imagen'}
            </button>
            {errorDeFoto && <AvisoDeFallo>{errorDeFoto}</AvisoDeFallo>}
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl bg-linea p-[18px]">
            <h3 className="text-[16px] leading-[normal] font-semibold">Destacado</h3>
            <label className="flex h-11 cursor-pointer items-center gap-2.5 text-[13px] leading-[normal]">
              <input
                type="checkbox"
                checked={destacado}
                onChange={(e) => setDestacado(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex size-[22px] shrink-0 items-center justify-center rounded-md border-[1.5px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primario ${
                  destacado ? 'border-primario bg-suave' : 'border-secundario bg-tarjeta'
                }`}
              >
                {destacado && <img src={iconoElegida} alt="" width={16} height={16} />}
              </span>
              Mostrarlo como menú del día
            </label>
            <p className="text-[13px] leading-[1.4]">
              Los destacados se muestran arriba en la carta del cliente. La disponibilidad del día se cambia en
              Disponibilidad rápida.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5">
        <button type="button" onClick={cerrar} disabled={ocupado} className={`h-12 text-[15px] ${botonContorno}`}>
          <img src={iconoCancelar} alt="" width={20} height={20} />
          Cancelar
        </button>
        <button type="submit" disabled={ocupado || sinCategorias} className={`h-12 text-[15px] ${botonLleno}`}>
          <img src={iconoGuardar} alt="" width={20} height={20} />
          {guardando ? 'Guardando…' : 'Guardar plato'}
        </button>
      </div>
    </form>
  )
}
