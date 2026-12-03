import { useEffect, useRef, useState, type FormEvent } from 'react'
import { statusDe, textoDelError } from '../../../compartido/api/errores'
import {
  cambiarConfiguracionDelLocal,
  configuracionDelLocal,
  MINUTOS_MAXIMOS,
  MINUTOS_MINIMOS,
} from '../../../compartido/api/local'
import { accesoDePantalla } from '../../../compartido/api/pantallaPublica'
import { useSesion } from '../../../compartido/sesion/SesionContext'
import { copiarDireccion } from '../../../compartido/ui/copiar'
import iconoGuardar from '../../../compartido/ui/iconos/check-blanco.svg'
import iconoReloj from '../../../compartido/ui/iconos/clock-20.svg'
import iconoInfo from '../../../compartido/ui/iconos/info.svg'
import iconoCancelar from '../../../compartido/ui/iconos/x.svg'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'
import ErrorDeCampo from '../componentes/ErrorDeCampo'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'
const botonContorno = 'boton boton-secundario flex h-12 shrink-0 px-[18px] text-[15px]'

// El mismo texto que el 400 del back, así se lee igual lo frene el front o el back.
const FUERA_DE_RANGO = `El tiempo de inactividad tiene que ser un número entero de ${MINUTOS_MINIMOS} a ${MINUTOS_MAXIMOS} minutos.`

// Con localhost la dirección apunta a la compu de quien abrió el panel y el televisor no llega (ver la ST-31).
const esLocal = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

// El origen es la dirección con la que se abrió el Admin: igual que el QR de la mesa (P-15).
function direccionDeLaPantalla(token: string): string {
  return `${window.location.origin}/pantalla/${token}`
}

// Los minutos escritos, si son un entero del rango; si no, null. Solo dígitos: ni signo, ni decimales, ni "1e1".
function minutosValidos(texto: string): number | null {
  if (!/^\d{1,3}$/.test(texto.trim())) return null
  const minutos = Number(texto.trim())
  return minutos >= MINUTOS_MINIMOS && minutos <= MINUTOS_MAXIMOS ? minutos : null
}

// `vez` cambia siempre: dos avisos iguales seguidos vuelven a contar los 5 segundos.
interface Aviso {
  texto: string
  error: boolean
  vez: number
}

// P-34, la configuración del local (nodo 2009:8559): el cierre de sesión por inactividad (RNF-14, CU-30, ST-43) y la
// dirección de la pantalla del salón (HU-17). Del Mockup va un solo campo de minutos: Cocina sigue la regla del resto
// desde el 10/10 y Caja está fija en una hora, así que sus dos "A definir" se cambian por el recuadro de Caja.
export default function ConfiguracionAdmin() {
  const { sesion } = useSesion()
  const [token, setToken] = useState<string | null>(null)
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null)
  const [guardados, setGuardados] = useState<number | null>(null) // los minutos que tiene el back
  const [minutos, setMinutos] = useState('') // lo que está escrito en el campo
  const [errorDelT, setErrorDelT] = useState<string | null>(null)
  const [errorDelBack, setErrorDelBack] = useState<string | null>(null) // el 400 del PUT, debajo del campo
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const vez = useRef(0)

  function cargarPantalla() {
    setErrorDeCarga(null)
    accesoDePantalla()
      .then((acceso) => setToken(acceso.tokenPantalla))
      .catch((err) => setErrorDeCarga(textoDelError(err)))
  }

  function cargarT() {
    setErrorDelT(null)
    configuracionDelLocal()
      .then((config) => {
        setGuardados(config.minutosInactividadSesion)
        setMinutos(String(config.minutosInactividadSesion))
      })
      .catch((err) => setErrorDelT(textoDelError(err)))
  }

  useEffect(() => {
    cargarT()
    cargarPantalla()
  }, [])

  // El aviso se va solo a los 5 segundos.
  useEffect(() => {
    if (!aviso) return
    const id = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(id)
  }, [aviso])

  function avisar(texto: string, error = false) {
    setAviso({ texto, error, vez: ++vez.current })
  }

  async function copiar(direccion: string) {
    if (await copiarDireccion(direccion, campo.current)) avisar('Se copió la dirección.')
    else avisar('No se pudo copiar. Copiá la dirección del campo.', true)
  }

  const validos = minutosValidos(minutos)
  const sinCambios = guardados !== null && minutos.trim() === String(guardados)
  const errorDeMinutos = validos === null ? FUERA_DE_RANGO : errorDelBack

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (guardando || validos === null || validos === guardados) return
    setGuardando(true)
    try {
      const config = await cambiarConfiguracionDelLocal(validos)
      setGuardados(config.minutosInactividadSesion)
      setMinutos(String(config.minutosInactividadSesion))
      avisar('Se guardó el tiempo de inactividad.')
    } catch (err) {
      // El 400 es del valor y va debajo del campo; lo demás (sesión, permiso, conexión), arriba.
      if (statusDe(err) === 400) setErrorDelBack(textoDelError(err))
      else avisar(textoDelError(err), true)
    } finally {
      setGuardando(false)
    }
  }

  function cancelar() {
    if (guardados === null) return
    setMinutos(String(guardados))
    setErrorDelBack(null)
  }

  const direccion = token ? direccionDeLaPantalla(token) : ''

  return (
    <section className="flex min-h-full flex-col gap-[18px] bg-fondo px-8 pt-7 pb-6 font-inter text-texto">
      <header className="flex flex-col gap-0.5 leading-[normal]">
        <h1 className="titulo text-[25px]">Configuración del local</h1>
        <p className="text-[13px] text-secundario">
          {sesion?.local ? `${sesion.local.nombre} · ` : ''}cada cambio queda registrado en la auditoría
        </p>
      </header>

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

      <form onSubmit={guardar} noValidate className="flex flex-col gap-3.5 rounded-2xl bg-linea p-6">
        <h2 className="text-[18px] leading-[normal] font-semibold">Cierre de sesión por inactividad</h2>
        <p className="text-sm leading-[1.4]">
          Si el personal deja de usar la app, la sesión se cierra sola y la próxima acción pide volver a entrar. No se
          cierra por el horario del turno: eso lo hace cada uno.
        </p>

        {errorDelT ? (
          <div className="flex flex-col items-start gap-3">
            <AvisoDeFallo>{errorDelT}</AvisoDeFallo>
            <button type="button" onClick={cargarT} className={botonContorno}>
              Probá de nuevo
            </button>
          </div>
        ) : guardados === null ? (
          <p className="text-sm text-secundario">Cargando el tiempo de inactividad…</p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="minutos-sin-actividad" className="text-[13px] leading-[normal] font-medium">
                Minutos sin actividad
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-[180px]">
                  <input
                    id="minutos-sin-actividad"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={minutos}
                    onChange={(e) => {
                      setMinutos(e.target.value)
                      setErrorDelBack(null)
                    }}
                    disabled={guardando}
                    aria-invalid={errorDeMinutos ? true : undefined}
                    aria-describedby={`minutos-ayuda${errorDeMinutos ? ' minutos-error' : ''}`}
                    className={`h-12 w-full rounded-xl bg-tarjeta pr-[84px] pl-[14px] text-[15px] text-texto disabled:opacity-[.6] ${
                      errorDeMinutos ? 'border-2 border-primario' : 'border-[1.25px] border-secundario'
                    } ${foco}`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2 text-[15px] text-secundario"
                  >
                    minutos
                  </span>
                </div>
                <p className="text-[13px] text-secundario">
                  De {MINUTOS_MINIMOS} a {MINUTOS_MAXIMOS}. 10 por defecto.
                </p>
              </div>
              <p id="minutos-ayuda" className="text-[13px] leading-[1.4]">
                Vale para Mozo, Cocina y Admin, desde la próxima acción de cada uno.
              </p>
              {errorDeMinutos && <ErrorDeCampo id="minutos-error">{errorDeMinutos}</ErrorDeCampo>}
            </div>

            <div className="flex items-start gap-3 rounded-[14px] bg-fondo p-[14px]">
              <img src={iconoReloj} alt="" width={20} height={20} className="shrink-0" />
              <div className="flex flex-col gap-1 leading-[normal]">
                <p className="text-[15px] font-semibold">Caja: 1 hora</p>
                <p className="text-[13px] leading-[1.4]">Se corta siempre a la hora sin actividad. Este campo no la cambia.</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={cancelar} disabled={sinCambios || guardando} className={botonContorno}>
                <img src={iconoCancelar} alt="" width={20} height={20} />
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sinCambios || validos === null || guardando}
                aria-busy={guardando}
                className="boton boton-principal flex h-12 shrink-0 px-[18px] text-[15px]"
              >
                <img src={iconoGuardar} alt="" width={20} height={20} />
                {guardando ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </>
        )}
      </form>

      <div className="flex flex-col gap-3.5 rounded-2xl bg-linea p-6">
        <h2 className="text-[18px] leading-[normal] font-semibold">Pantalla del salón</h2>
        <p className="text-sm leading-[1.4]">
          Es la dirección que se abre en el televisor del salón: muestra qué pedidos están en preparación y cuáles
          están listos, y se actualiza sola. No pide ingresar, así que cualquiera que tenga la dirección la ve. Solo
          muestra la mesa y el estado de cada pedido.
        </p>

        {errorDeCarga ? (
          <div className="flex flex-col items-start gap-3">
            <AvisoDeFallo>{errorDeCarga}</AvisoDeFallo>
            <button type="button" onClick={cargarPantalla} className={botonContorno}>
              Probá de nuevo
            </button>
          </div>
        ) : token === null ? (
          <p className="text-sm text-secundario">Cargando la dirección…</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="direccion-de-la-pantalla" className="text-[13px] leading-[normal] font-medium">
              Dirección de la pantalla
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={campo}
                id="direccion-de-la-pantalla"
                type="text"
                readOnly
                value={direccion}
                onFocus={(e) => e.currentTarget.select()}
                className={`h-12 min-w-[280px] flex-1 rounded-xl border-[1.25px] border-secundario bg-tarjeta px-[14px] text-[15px] text-texto ${foco}`}
              />
              <button type="button" onClick={() => void copiar(direccion)} className={botonContorno}>
                Copiar
              </button>
              <a href={direccion} target="_blank" rel="noopener noreferrer" className={botonContorno}>
                Abrir en otra pestaña
              </a>
            </div>
          </div>
        )}

        {esLocal && (
          <div className="flex items-start gap-3 rounded-[14px] bg-fondo p-[14px]">
            <img src={iconoInfo} alt="" width={20} height={20} className="shrink-0" />
            <p className="text-[13px] leading-[1.4]">
              Abriste el panel por localhost, así que esta dirección apunta a esta compu y el televisor no llega. Para
              usarla en el salón, entrá al panel por la IP de la compu o por el dominio del local.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
