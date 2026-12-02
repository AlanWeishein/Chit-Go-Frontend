import { api } from './http'
import type { Pagina } from './paginacion'
import type { MesaAdmin } from '../tipos/mesas'

// Las mesas del Admin (MesasAdminController, HU-13). Todo es del local de la sesión: el back no recibe localId.

const TODAS_POR_PAGINA = 100 // el máximo que acepta el back

// Una página de las mesas activas del local (ST-42). El back ordena los números como números ("1", "3", "21", y "A2"
// antes que "A10"). Con `mesaId` se ignora `page` y el back devuelve la página donde cae esa mesa, con su número en
// `page`. Una mesa de otro local o dada de baja da 404 "La mesa no existe".
export function listarPaginaDeMesas(page: number, size: number, mesaId?: number): Promise<Pagina<MesaAdmin>> {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  if (mesaId !== undefined) query.set('mesaId', String(mesaId))
  return api<Pagina<MesaAdmin>>(`/admin/mesas?${query.toString()}`)
}

// Cuántas mesas activas tiene el local y cuántas de ellas están inhabilitadas (ST-42).
export interface ResumenDeMesas {
  total: number
  inhabilitadas: number
}

export function resumenDeMesas(): Promise<ResumenDeMesas> {
  return api<ResumenDeMesas>('/admin/mesas/resumen')
}

// Todas las mesas del local, de a 100 hasta la última página, en el orden del back. La usan las mesas del mozo en
// P-23 y "Imprimir todos" de P-15. Si una página falla, falla todo, para no mostrar una lista a medias.
export async function listarMesas(): Promise<MesaAdmin[]> {
  const todas: MesaAdmin[] = []
  for (let page = 0; ; page++) {
    const pagina = await listarPaginaDeMesas(page, TODAS_POR_PAGINA)
    todas.push(...pagina.contenido)
    if (page + 1 >= pagina.totalPaginas) break
  }
  return todas
}

// El número va de 1 a 20 caracteres. Repetido en el local, 409 "Ya existe la mesa N".
export function crearMesa(numero: string): Promise<MesaAdmin> {
  return api<MesaAdmin>('/admin/mesas', { method: 'POST', body: JSON.stringify({ numero }) })
}

export function editarMesa(id: number, numero: string): Promise<MesaAdmin> {
  return api<MesaAdmin>(`/admin/mesas/${id}`, { method: 'PUT', body: JSON.stringify({ numero }) })
}

// Inhabilitar con la cuenta abierta da 409 "Cerrá la cuenta antes de inhabilitar o dar de baja la mesa". El motivo
// va hasta 255 caracteres; al habilitar no se manda.
export function cambiarInhabilitada(id: number, inhabilitada: boolean, motivo: string | null): Promise<MesaAdmin> {
  return api<MesaAdmin>(`/admin/mesas/${id}/inhabilitada`, {
    method: 'PATCH',
    body: JSON.stringify({ inhabilitada, motivo }),
  })
}

// Baja lógica (204). Con la cuenta abierta, el mismo 409 que al inhabilitar.
export function darDeBajaMesa(id: number): Promise<void> {
  return api<void>(`/admin/mesas/${id}`, { method: 'DELETE' })
}
