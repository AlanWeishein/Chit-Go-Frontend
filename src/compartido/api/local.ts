import { api } from './http'
import type { Ambito } from './reportes'

// El T de inactividad del local (RNF-14, CU-30), contra LocalAdminController. Solo el Admin (local.configurar).
// Vale para Mozo, Cocina y Admin desde el próximo request de cada uno; Caja sigue fija en una hora.
export interface ConfiguracionDelLocal {
  minutosInactividadSesion: number
}

export const MINUTOS_MINIMOS = 5
export const MINUTOS_MAXIMOS = 60

export function configuracionDelLocal(): Promise<ConfiguracionDelLocal> {
  return api<ConfiguracionDelLocal>('/admin/local/config')
}

// Devuelve lo guardado. Fuera de 5 a 60, o un decimal, da 400 "El tiempo de inactividad tiene que ser un número
// entero de 5 a 60 minutos". Con el mismo valor responde 200 y no queda en la auditoría.
export function cambiarConfiguracionDelLocal(minutosInactividadSesion: number): Promise<ConfiguracionDelLocal> {
  return api<ConfiguracionDelLocal>('/admin/local/config', {
    method: 'PUT',
    body: JSON.stringify({ minutosInactividadSesion }),
  })
}

// AccesosDelLocalService.AccesosDelLocal: solo esos dos campos. Las direcciones de staff y de caja las arma el front
// con su origen, como el QR de la mesa.
export interface AccesosDelLocal {
  localId: number
  tokenStaff: string
}

// RF-13 (local.ver_accesos). El Admin pide a /admin/local/accesos (el local de su sesión) y el Gerente/Dueño a
// /gerente/local/accesos (el de su propietario). Cada uno en la del otro recibe 403.
export function accesosDelLocal(ambito: Ambito): Promise<AccesosDelLocal> {
  return api<AccesosDelLocal>(`/${ambito}/local/accesos`)
}
