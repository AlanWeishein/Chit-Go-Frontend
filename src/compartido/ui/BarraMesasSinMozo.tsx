import type { MesaSinMozo } from '../api/alertas'
import iconoAlerta from './iconos/alert.svg'
import { textoDeMesasSinMozo } from './mesasSinMozo'

// La barra de mesas sin mozo de turno (HU-14), arriba de la pantalla en Caja y en el Admin. Sin mesas no se dibuja.
// Va con el estilo del aviso de error de DESIGN.md (borde `primario`, ícono de alerta y texto): no hay rojo, y el
// estado se dice con texto e ícono. role="status" para que el lector de pantalla la anuncie cuando cambia, sin
// cortar lo que está leyendo. Al imprimir (el ticket, los QR) no sale.
export default function BarraMesasSinMozo({ mesas }: { mesas: MesaSinMozo[] }) {
  return (
    <div role="status" className="shrink-0 print:hidden">
      {mesas.length > 0 && (
        <p className="mx-6 mt-4 flex items-center gap-2.5 rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-[15px] leading-[normal] font-semibold">
          <img src={iconoAlerta} alt="" width={20} height={20} className="shrink-0" />
          {textoDeMesasSinMozo(mesas)}
        </p>
      )}
    </div>
  )
}
