import { QRCodeSVG } from 'qrcode.react'

// Las direcciones de ingreso del personal (RF-13): las arma el front con el origen con el que se abrió el panel, como
// el QR de la mesa. Si es localhost, el celular no llega (ver el aviso de Accesos). Staff y caja usan el mismo token.
export function direccionDeStaff(tokenStaff: string): string {
  return `${window.location.origin}/staff/${tokenStaff}`
}

export function direccionDeCaja(tokenStaff: string): string {
  return `${direccionDeStaff(tokenStaff)}/caja`
}

// El QR de ingreso del personal en una hoja A4, con el estilo de P-38 (QrImpreso). No está en el Mockup (ST-43). En
// pantalla no se ve: AccesosAdmin lo monta solo para imprimir. El Gerente/Dueño no tiene el nombre del local en la
// sesión, y entonces la hoja va sin él.
export default function QrDeStaffImpreso({ local, tokenStaff }: { local: string; tokenStaff: string }) {
  return (
    <div className="flex h-[297mm] w-[210mm] flex-col items-center justify-center gap-[14px] px-8 pt-9 pb-7 leading-[normal] text-texto">
      {local && <p className="titulo text-[22px] text-secundario">{local}</p>}
      <p className="titulo text-[44px]">Personal</p>
      <div className="flex size-[220px] items-center justify-center overflow-hidden rounded-2xl border-2 border-primario bg-tarjeta">
        <QRCodeSVG value={direccionDeStaff(tokenStaff)} size={176} level="M" marginSize={0} />
      </div>
      <p className="w-[356px] text-center text-base leading-[1.4]">
        Escaneá con la cámara del celular para entrar a Chit&amp;Go. Elegí tu nombre y poné tu PIN.
      </p>
      <p className="text-center text-sm text-secundario">Solo para el personal del local.</p>
      <p className="titulo text-sm text-secundario">Chit&amp;Go</p>
    </div>
  )
}
