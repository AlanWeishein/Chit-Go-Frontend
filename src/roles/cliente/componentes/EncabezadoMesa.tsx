import { Link } from 'react-router-dom'

// El encabezado de P-01 (iniciador) y P-01b (modo lectura). La marca va en Fraunces, como en los logins.
// Con rutaCuenta (el iniciador ya mandó pedidos), debajo de la marca va "Mi cuenta", que lleva a P-03
// también cuando el carrito tiene platos y la barra muestra "Ver mi pedido". Con cerrada (Caja cerró la cuenta,
// ST-41) va en modo lectura, y el subtítulo no dice que la cuenta está abierta.
// Con recibioLaMesa (ST-36: le pasaron la mesa mientras miraba la carta) la bajada lo dice, porque "la abriste vos"
// ya no es cierto.
export default function EncabezadoMesa({
  numero,
  esIniciador,
  cerrada = false,
  rutaCuenta,
  recibioLaMesa = false,
}: {
  numero: string
  esIniciador: boolean
  cerrada?: boolean
  rutaCuenta?: string
  recibioLaMesa?: boolean
}) {
  return (
    <header className="flex flex-col gap-1 px-6 pt-4 pb-3.5">
      <p className="text-[13px] font-medium text-secundario">Mesa {numero}</p>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h1 className="titulo text-[30px] text-texto">
            {esIniciador ? '¿Con qué arrancamos?' : 'Mirá el menú con calma'}
          </h1>
          <p className="text-[13px] text-secundario">
            {esIniciador
              ? recibioLaMesa
                ? 'Te pasaron la mesa: ahora pedís vos'
                : 'La cuenta la abriste vos: podés pedir'
              : cerrada
                ? 'Solo lectura · la cuenta se cerró'
                : 'Solo lectura · esta mesa ya tiene una cuenta abierta'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <p className="titulo pt-1.5 text-base text-texto">Chit&Go</p>
          {rutaCuenta !== undefined && (
            <Link to={rutaCuenta} className="flex h-11 items-center text-[13px] font-semibold text-primario underline">
              Mi cuenta
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
