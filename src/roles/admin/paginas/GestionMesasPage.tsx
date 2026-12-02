import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  cambiarInhabilitada,
  darDeBajaMesa,
  listarMesas,
  listarPaginaDeMesas,
  resumenDeMesas,
  type ResumenDeMesas,
} from '../../../compartido/api/mesas'
import { statusDe, textoDelError } from '../../../compartido/api/errores'
import type { Pagina } from '../../../compartido/api/paginacion'
import { useSesion } from '../../../compartido/sesion/SesionContext'
import type { MesaAdmin } from '../../../compartido/tipos/mesas'
import iconoInhabilitada from '../../../compartido/ui/iconos/ban-blanco-14.svg'
import iconoInfo from '../../../compartido/ui/iconos/info.svg'
import iconoEditar from '../../../compartido/ui/iconos/pencil.svg'
import iconoAgregar from '../../../compartido/ui/iconos/plus-28.svg'
import iconoNueva from '../../../compartido/ui/iconos/plus-blanco.svg'
import iconoImprimirApagado from '../../../compartido/ui/iconos/printer.svg'
import iconoImprimir from '../../../compartido/ui/iconos/printer-primario.svg'
import Paginacion from '../../../compartido/ui/Paginacion'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'
import DialogoDeConfirmacion from '../componentes/DialogoDeConfirmacion'
import FormularioDeMesa from '../componentes/FormularioDeMesa'
import InhabilitarMesa from '../componentes/InhabilitarMesa'
import InterruptorDeMesa from '../componentes/InterruptorDeMesa'
import QrImpreso, { direccionDeLaMesa } from '../componentes/QrImpreso'

// `vez` cambia siempre: dos avisos iguales seguidos vuelven a contar los 5 segundos.
interface Aviso {
  texto: string
  error: boolean
  vez: number
}

const POR_PAGINA = 12 // 3 filas de 4 tarjetas a 1280 px (ST-35)

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'
const botonContorno = 'boton boton-secundario flex h-11 px-[18px] text-[15px]'

// Con localhost el QR apunta a la compu de quien lo abrió y el celular no llega (ver la ST-31).
const esLocal = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

function bajada({ total, inhabilitadas }: ResumenDeMesas): string {
  const partes = [total === 1 ? '1 mesa' : `${total} mesas`]
  if (inhabilitadas > 0) partes.push(inhabilitadas === 1 ? '1 inhabilitada' : `${inhabilitadas} inhabilitadas`)
  partes.push('un QR imprimible por mesa (codifica un token, no el número)')
  return partes.join(' · ')
}

// Qué página pedir: una por número, o la que contiene una mesa (la que se creó o se editó).
type Destino = { page: number } | { mesaId: number }

// P-15, las mesas del local y sus QR (HU-13, nodo 2009:6968). El back pagina y ordena (ST-42): cada página es un
// GET /admin/mesas, y la bajada sale de GET /admin/mesas/resumen. El back manda solo las activas: una mesa dada de
// baja sale de la lista al recargar. Imprimir monta P-38 (QrImpreso) fuera de la pantalla y llama a window.print():
// al imprimir sale solo eso.
export default function GestionMesasPage() {
  const { sesion } = useSesion()
  const [datos, setDatos] = useState<Pagina<MesaAdmin> | null>(null)
  const [resumen, setResumen] = useState<ResumenDeMesas | null>(null)
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [formulario, setFormulario] = useState<{ mesa: MesaAdmin | null } | null>(null)
  const [aInhabilitar, setAInhabilitar] = useState<MesaAdmin | null>(null)
  const [aDarDeBaja, setADarDeBaja] = useState<MesaAdmin | null>(null)
  const [enviandoId, setEnviandoId] = useState<number | null>(null)
  const [aImprimir, setAImprimir] = useState<MesaAdmin[] | null>(null)
  const [juntando, setJuntando] = useState(false) // "Imprimir todos" pidiendo todas las mesas

  const ultimoPedido = useRef(0) // vale solo la última respuesta
  const hayDatos = useRef(false)
  const pagina = useRef(0) // la página que se ve: la que se vuelve a pedir después de un cambio
  const enviandoRef = useRef(false) // el estado llega un render tarde: la ref corta el doble toque
  const vez = useRef(0)

  function avisar(texto: string, error = false) {
    setAviso({ texto, error, vez: ++vez.current })
  }

  // Sin destino, la misma página. Con `conResumen`, también la bajada: después de crear, editar, inhabilitar o dar de
  // baja. Pasar de página pide solo la página.
  function cargar(destino: Destino = { page: pagina.current }, conResumen = true) {
    const numero = ++ultimoPedido.current
    setCargando(true)
    const pedirPagina =
      'mesaId' in destino
        ? listarPaginaDeMesas(0, POR_PAGINA, destino.mesaId)
        : listarPaginaDeMesas(destino.page, POR_PAGINA)
    Promise.all([pedirPagina, conResumen ? resumenDeMesas() : Promise.resolve(null)])
      .then(([pag, res]) => {
        if (numero !== ultimoPedido.current) return
        if (res) setResumen(res)
        // La página quedó más allá de la última (se dio de baja la única mesa de la última): se pide la última.
        // Mientras llega, queda a la vista la que estaba.
        if (pag.page > 0 && pag.contenido.length === 0 && pag.totalElementos > 0) {
          cargar({ page: pag.totalPaginas - 1 }, false)
          return
        }
        hayDatos.current = true
        pagina.current = pag.page
        setDatos(pag)
        setErrorLista(null)
        setCargando(false)
      })
      .catch((err) => {
        if (numero !== ultimoPedido.current) return
        setCargando(false)
        // Con la lista en pantalla, el fallo va al aviso y la lista se queda.
        if (hayDatos.current) avisar(textoDelError(err), true)
        else setErrorLista(textoDelError(err))
      })
  }

  useEffect(() => {
    cargar()
  }, [])

  // El aviso se va solo a los 5 segundos.
  useEffect(() => {
    if (!aviso) return
    const id = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(id)
  }, [aviso])

  // Con las hojas ya montadas, se imprime. Al cerrar la vista de impresión se desmontan.
  useEffect(() => {
    if (!aImprimir) return
    const terminar = () => setAImprimir(null)
    window.addEventListener('afterprint', terminar, { once: true })
    window.print()
    return () => window.removeEventListener('afterprint', terminar)
  }, [aImprimir])

  async function accionar(mesa: MesaAdmin, llamada: () => Promise<unknown>, textoOk: string) {
    if (enviandoRef.current) return
    enviandoRef.current = true
    setEnviandoId(mesa.id)
    try {
      await llamada()
      avisar(textoOk)
      cargar()
    } catch (err) {
      avisar(textoDelError(err), true)
      const status = statusDe(err)
      if (status === 404 || status === 409) cargar() // la lista que se ve puede estar vieja
    } finally {
      enviandoRef.current = false
      setEnviandoId(null)
      setADarDeBaja(null)
    }
  }

  function alTocarInterruptor(mesa: MesaAdmin) {
    if (mesa.inhabilitada) {
      accionar(mesa, () => cambiarInhabilitada(mesa.id, false, null), `Se habilitó la Mesa ${mesa.numero}.`)
    } else {
      setAInhabilitar(mesa)
    }
  }

  // "Imprimir todos" pide todas las mesas al tocarlo: la grilla tiene solo una página.
  async function imprimirTodas() {
    if (juntando) return
    setJuntando(true)
    try {
      setAImprimir(await listarMesas())
    } catch (err) {
      avisar(textoDelError(err), true)
    } finally {
      setJuntando(false)
    }
  }

  const visibles = datos?.contenido ?? []
  const totalPaginas = Math.max(1, datos?.totalPaginas ?? 1)
  const paginaActual = datos?.page ?? 0
  const esLaUltima = paginaActual >= totalPaginas - 1

  return (
    <>
      <section className="flex min-h-full flex-col gap-[18px] bg-fondo px-8 pt-7 pb-6 font-inter text-texto print:hidden">
        <header className="flex min-h-11 items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-0.5 leading-[normal]">
            <h1 className="titulo text-[25px]">Mesas y QR</h1>
            {resumen && <p className="text-[13px] text-secundario">{bajada(resumen)}</p>}
          </div>
          <div className="flex shrink-0 gap-2.5">
            <button
              type="button"
              onClick={imprimirTodas}
              disabled={!resumen || resumen.total === 0 || juntando}
              aria-busy={juntando}
              className={botonContorno}
            >
              <img src={iconoImprimir} alt="" width={20} height={20} />
              {juntando ? 'Un momento…' : 'Imprimir todos'}
            </button>
            <button
              type="button"
              onClick={() => setFormulario({ mesa: null })}
              className="boton boton-principal flex h-11 px-[18px] text-[15px]"
            >
              <img src={iconoNueva} alt="" width={20} height={20} />
              Nueva mesa
            </button>
          </div>
        </header>

        {esLocal && (
          <div className="flex items-start gap-3 rounded-[14px] bg-linea p-[14px]">
            <img src={iconoInfo} alt="" width={20} height={20} className="shrink-0" />
            <p className="text-[13px] leading-[normal]">
              Abriste el panel por localhost, así que los QR apuntan a esta compu y el celular no llega. Para imprimir
              los de verdad, entrá por la IP de la compu o por el dominio del local.
            </p>
          </div>
        )}

        {aviso &&
          (aviso.error ? (
            <AvisoDeFallo key={aviso.vez}>{aviso.texto}</AvisoDeFallo>
          ) : (
            <p
              key={aviso.vez}
              role="status"
              className="rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-[15px] font-semibold"
            >
              {aviso.texto}
            </p>
          ))}

        {datos === null && !errorLista ? (
          <p className="py-10 text-center text-secundario">Cargando las mesas…</p>
        ) : datos === null ? (
          <div className="py-10 text-center">
            <p role="alert">{errorLista}</p>
            <button type="button" onClick={() => cargar()} className={`mx-auto mt-4 ${botonContorno}`}>
              Probá de nuevo
            </button>
          </div>
        ) : (
          <>
            {datos.totalElementos === 0 && <p className="text-secundario">Todavía no hay mesas. Creá la primera.</p>}
            <ul aria-busy={cargando} className={`flex flex-wrap items-start gap-4 ${cargando ? 'opacity-60' : ''}`}>
              {visibles.map((m) => (
                <li
                  key={m.id}
                  className="flex w-[228px] flex-col items-start gap-2.5 rounded-2xl bg-linea p-[14px] leading-[normal]"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <h2 className="min-w-0 text-base font-semibold break-words">Mesa {m.numero}</h2>
                    {m.inhabilitada && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primario py-1 pr-[9px] pl-[7px] text-xs font-medium whitespace-nowrap text-texto-boton">
                        <img src={iconoInhabilitada} alt="" width={14} height={14} />
                        Inhabilitada
                      </span>
                    )}
                  </div>

                  <div
                    className={`flex size-[84px] items-center justify-center rounded-[10px] bg-tarjeta ${
                      m.inhabilitada ? 'opacity-35' : ''
                    }`}
                  >
                    <QRCodeSVG
                      value={direccionDeLaMesa(m.tokenQr)}
                      size={64}
                      level="M"
                      marginSize={0}
                      title={`QR de la Mesa ${m.numero}`}
                    />
                  </div>

                  {m.inhabilitada && m.motivoInhabilitacion && (
                    <p className="w-full text-[13px] break-words">Motivo: {m.motivoInhabilitacion}</p>
                  )}

                  <InterruptorDeMesa
                    numero={m.numero}
                    habilitada={!m.inhabilitada}
                    deshabilitado={enviandoId !== null}
                    alTocar={() => alTocarInterruptor(m)}
                  />

                  <button
                    type="button"
                    onClick={() => setAImprimir([m])}
                    aria-label={`Imprimir el QR de la Mesa ${m.numero}`}
                    // Inhabilitada, ni principal ni secundario: `boton` solo (apretado y foco) con su borde punteado.
                    className={
                      m.inhabilitada
                        ? 'boton flex h-11 w-full border-[1.25px] border-dashed border-secundario px-[18px] text-[15px]'
                        : `${botonContorno} w-full`
                    }
                  >
                    <img src={m.inhabilitada ? iconoImprimirApagado : iconoImprimir} alt="" width={20} height={20} />
                    Imprimir QR
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormulario({ mesa: m })}
                    aria-label={`Editar la Mesa ${m.numero}`}
                    className={`flex h-11 items-center gap-2 rounded-[14px] text-[15px] font-semibold underline ${foco}`}
                  >
                    <img src={iconoEditar} alt="" width={20} height={20} />
                    Editar
                  </button>
                </li>
              ))}
              {/* Solo en la última página: en las llenas bajaría a una cuarta fila. "Nueva mesa" está siempre. */}
              {esLaUltima && (
                <li className="flex min-h-[200px] w-[228px] self-stretch">
                  <button
                    type="button"
                    onClick={() => setFormulario({ mesa: null })}
                    className={`flex w-full flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-secundario p-3 text-base font-semibold ${foco}`}
                  >
                    <img src={iconoAgregar} alt="" width={28} height={28} />
                    Agregar mesa
                  </button>
                </li>
              )}
            </ul>
            {datos.totalElementos > 0 && (
              <Paginacion
                pagina={paginaActual}
                totalPaginas={totalPaginas}
                mostrando={visibles.length}
                total={datos.totalElementos}
                alCambiar={(page) => cargar({ page }, false)}
              />
            )}
          </>
        )}

        <p className="text-[13px] text-secundario">Inhabilitar desde acá es fijo, hasta que la vuelvas a habilitar.</p>

        {formulario && (
          <FormularioDeMesa
            key={formulario.mesa?.id ?? 'nueva'}
            mesa={formulario.mesa}
            alVolver={() => setFormulario(null)}
            alGuardar={(mesa, nueva) => {
              setFormulario(null)
              avisar(nueva ? `Se creó la Mesa ${mesa.numero}.` : `Se guardó la Mesa ${mesa.numero}.`)
              cargar({ mesaId: mesa.id }) // la lista sigue a la mesa, también si al editarla cambió de número y de página
            }}
            alPedirBaja={(mesa) => {
              setFormulario(null)
              setADarDeBaja(mesa)
            }}
          />
        )}

        {aInhabilitar && (
          <InhabilitarMesa
            key={aInhabilitar.id}
            mesa={aInhabilitar}
            alVolver={() => setAInhabilitar(null)}
            alInhabilitar={(mesa) => {
              setAInhabilitar(null)
              avisar(`Se inhabilitó la Mesa ${mesa.numero}.`)
              cargar()
            }}
          />
        )}

        {aDarDeBaja && (
          <DialogoDeConfirmacion
            key={aDarDeBaja.id}
            titulo={`¿Dar de baja la Mesa ${aDarDeBaja.numero}?`}
            texto="Deja de aparecer en la lista y su QR ya no abre la mesa. Lo que ya pasó en ella queda en la auditoría."
            textoConfirmar="Sí, dar de baja"
            enviando={enviandoId !== null}
            alVolver={() => setADarDeBaja(null)}
            alConfirmar={() => {
              const mesa = aDarDeBaja
              accionar(mesa, () => darDeBajaMesa(mesa.id), `Se dio de baja la Mesa ${mesa.numero}.`)
            }}
          />
        )}
      </section>

      {/* P-38: solo existe mientras se imprime, una mesa por hoja. */}
      {aImprimir && (
        <div className="hidden print:block">
          {aImprimir.map((m) => (
            <QrImpreso key={m.id} local={sesion?.local?.nombre ?? ''} numero={m.numero} tokenQr={m.tokenQr} />
          ))}
        </div>
      )}
    </>
  )
}
