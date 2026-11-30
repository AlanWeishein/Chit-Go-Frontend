import { api } from './http'

// Las alertas del local (AlertasController, HU-14). Las piden Caja y el Admin; el Gerente/Dueño no tiene local y
// recibe 403.

// MesaSinMozoDto: una mesa habilitada que ahora no tiene mozo de turno. El número es texto, como en las mesas.
export interface MesaSinMozo {
  id: number
  numero: string
}

// Las del local de la sesión, ordenadas por número. El back las recalcula en cada pedido, así que es también lo que
// se pide al reconectar o al llegar un MESA_SIN_MOZO por el topic `alertas` (RNF-08).
export function listarMesasSinMozo() {
  return api<MesaSinMozo[]>('/alertas/mesas-sin-mozo')
}
