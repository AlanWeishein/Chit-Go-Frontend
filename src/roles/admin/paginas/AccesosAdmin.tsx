import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { textoDelError } from '../../../compartido/api/errores'
import { accesosDelLocal, type AccesosDelLocal } from '../../../compartido/api/local'
import type { Ambito } from '../../../compartido/api/reportes'
import { useSesion } from '../../../compartido/sesion/SesionContext'
import { copiarDireccion } from '../../../compartido/ui/copiar'
import iconoInfo from '../../../compartido/ui/iconos/info.svg'
import iconoImprimir from '../../../compartido/ui/iconos/printer-primario.svg'
import AvisoDeFallo from '../../acceso/componentes/AvisoDeFallo'
import QrDeStaffImpreso, { direccionDeCaja, direccionDeStaff } from '../componentes/QrDeStaffImpreso'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'
const botonContorno = 'boton boton-secundario flex h-12 shrink-0 px-[18px] text-[15px]'
const campoDeSoloLectura = `h-12 min-w-[280px] flex-1 rounded-xl border-[1.25px] border-secundario bg-tarjeta px-[14px] text-[15px] text-texto ${foco}`

// Con localhost las direcciones apuntan a la compu de quien abrió el panel y el celular no llega (ver la ST-31).
const esLocal = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

// `vez` cambia siempre: dos avisos iguales seguidos vuelven a contar los 5 segundos.
interface Aviso {
  texto: string
  error: boolean
  vez: number
}

// Accesos del local (RF-13, ST-43): el QR y el link de ingreso del personal y el link de caja. No está en el Mockup:
// copia las tarjetas de P-34 y el QR de P-15. La ven el Admin y el Gerente/Dueño, cada uno pidiendo a su ruta. Solo se
// ven: regenerar el token queda para el MVP 2. Imprimir monta la hoja (QrDeStaffImpreso) fuera de la pantalla y llama
// a window.print(), como GestionMesasPage.
export default function AccesosAdmin() {
  const { sesion } = useSesion()
  const ambito: Ambito = sesion?.rol === 'GERENTE_DUENO' ? 'gerente' : 'admin'
  const [accesos, setAccesos] = useState<AccesosDelLocal | null>(null)
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [imprimiendo, setImprimiendo] = useState(false)
  const campoStaff = useRef<HTMLInputElement>(null)
  const campoCaja = useRef<HTMLInputElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const vez = useRef(0)

  function cargar() {
    setErrorDeCarga(null)
    accesosDelLocal(ambito)
      .then(setAccesos)
      .catch((err) => setErrorDeCarga(textoDelError(err)))
  }

  useEffect(() => {
    cargar()
  }, [ambito])

  // El aviso se va solo a los 5 segundos.
  useEffect(() => {
    if (!aviso) return
    const id = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(id)
  }, [aviso])

  // Con la hoja ya montada, se imprime. Al cerrar la vista de impresión se desmonta.
  useEffect(() => {
    if (!imprimiendo) return
    const terminar = () => setImprimiendo(false)
    window.addEventListener('afterprint', terminar, { once: true })
    window.print()
    return () => window.removeEventListener('afterprint', terminar)
  }, [imprimiendo])

  function avisar(texto: string, error = false) {
    setAviso({ texto, error, vez: ++vez.current })
  }

  async function copiar(direccion: string, campo: HTMLInputElement | null) {
    if (await copiarDireccion(direccion, campo)) avisar('Se copió la dirección.')
    else avisar('No se pudo copiar. Copiá la dirección del campo.', true)
  }

  // El PNG sale del canvas escondido, más grande que el de la pantalla y con el margen blanco que necesita para
  // escanearse suelto.
  function descargar() {
    const canvas = lienzo.current
    if (!canvas) return
    const enlace = document.createElement('a')
    enlace.href = canvas.toDataURL('image/png')
    enlace.download = 'qr-personal.png'
    enlace.click()
  }

  const nombreDelLocal = sesion?.local?.nombre ?? ''
  const staff = accesos ? direccionDeStaff(accesos.tokenStaff) : ''
  const caja = accesos ? direccionDeCaja(accesos.tokenStaff) : ''

  return (
    <>
      <section className="flex min-h-full flex-col gap-[18px] bg-fondo px-8 pt-7 pb-6 font-inter text-texto print:hidden">
        <header className="flex flex-col gap-0.5 leading-[normal]">
          <h1 className="titulo text-[25px]">Accesos del local</h1>
          {nombreDelLocal && <p className="text-[13px] text-secundario">{nombreDelLocal}</p>}
        </header>

        <div className="flex items-start gap-3 rounded-[14px] bg-linea p-[14px]">
          <img src={iconoInfo} alt="" width={20} height={20} className="shrink-0" />
          <p className="text-[13px] leading-[1.4]">
            Estos links solo llevan a la lista de nombres del local: para entrar, cada uno necesita su PIN o su
            contraseña. Todavía no se pueden cambiar desde la app, así que compartilos solo con el personal.
          </p>
        </div>

        {esLocal && (
          <div className="flex items-start gap-3 rounded-[14px] bg-linea p-[14px]">
            <img src={iconoInfo} alt="" width={20} height={20} className="shrink-0" />
            <p className="text-[13px] leading-[1.4]">
              Abriste el panel por localhost, así que el QR y estas direcciones apuntan a esta compu y el celular no
              llega. Para usarlos en el local, entrá al panel por la IP de la compu o por el dominio del local.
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

        {errorDeCarga ? (
          <div className="flex flex-col items-start gap-3">
            <AvisoDeFallo>{errorDeCarga}</AvisoDeFallo>
            <button type="button" onClick={cargar} className={botonContorno}>
              Probá de nuevo
            </button>
          </div>
        ) : accesos === null ? (
          <p className="text-sm text-secundario">Cargando los accesos…</p>
        ) : (
          <>
            <div className="flex flex-col gap-3.5 rounded-2xl bg-linea p-6">
              <h2 className="text-[18px] leading-[normal] font-semibold">Ingreso del personal (Mozo y Cocina)</h2>
              <p className="text-sm leading-[1.4]">
                Es el QR que escanean los mozos en su celular y cocina en su tablet para entrar a Chit&amp;Go. Lleva a
                la lista de nombres del local: cada uno toca el suyo y pone su PIN.
              </p>

              <div className="flex flex-wrap items-start gap-5">
                <div className="flex size-[148px] shrink-0 items-center justify-center rounded-[10px] bg-tarjeta">
                  <QRCodeSVG value={staff} size={120} level="M" marginSize={0} title="QR de ingreso del personal" />
                </div>
                {/* Solo para el PNG: no se ve. */}
                <QRCodeCanvas ref={lienzo} value={staff} size={512} level="M" marginSize={4} className="hidden" />

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <label htmlFor="direccion-de-staff" className="text-[13px] leading-[normal] font-medium">
                    Dirección para el personal
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={campoStaff}
                      id="direccion-de-staff"
                      type="text"
                      readOnly
                      value={staff}
                      onFocus={(e) => e.currentTarget.select()}
                      className={campoDeSoloLectura}
                    />
                    <button type="button" onClick={() => void copiar(staff, campoStaff.current)} className={botonContorno}>
                      Copiar
                    </button>
                    <a href={staff} target="_blank" rel="noopener noreferrer" className={botonContorno}>
                      Abrir en otra pestaña
                    </a>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3">
                    <button type="button" onClick={descargar} className={botonContorno}>
                      Descargar QR
                    </button>
                    <button type="button" onClick={() => setImprimiendo(true)} className={botonContorno}>
                      <img src={iconoImprimir} alt="" width={20} height={20} />
                      Imprimir QR
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3.5 rounded-2xl bg-linea p-6">
              <h2 className="text-[18px] leading-[normal] font-semibold">Ingreso de Caja</h2>
              <p className="text-sm leading-[1.4]">
                Se abre en la compu o la tablet de caja y se deja guardada en el navegador, en favoritos o como página
                de inicio. Lleva a la lista de nombres del local para abrir la caja con el PIN.
              </p>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="direccion-de-caja" className="text-[13px] leading-[normal] font-medium">
                  Dirección de caja
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={campoCaja}
                    id="direccion-de-caja"
                    type="text"
                    readOnly
                    value={caja}
                    onFocus={(e) => e.currentTarget.select()}
                    className={campoDeSoloLectura}
                  />
                  <button type="button" onClick={() => void copiar(caja, campoCaja.current)} className={botonContorno}>
                    Copiar
                  </button>
                  <a href={caja} target="_blank" rel="noopener noreferrer" className={botonContorno}>
                    Abrir en otra pestaña
                  </a>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Solo existe mientras se imprime: una hoja. */}
      {imprimiendo && accesos && (
        <div className="hidden print:block">
          <QrDeStaffImpreso local={nombreDelLocal} tokenStaff={accesos.tokenStaff} />
        </div>
      )}
    </>
  )
}
