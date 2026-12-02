import { api } from './http'
import type { Pagina } from './paginacion'

// La carta del Admin (P-14, P-14b y P-14c, HU-12). Sesión de Admin: Caja recibe 403.
// Sin DELETE de platos: sacar un plato de la carta es cambiarDisponibilidad de platos.ts (decidido el 29/10).
// Sin nombre, el back responde 400 "Poné un nombre". Un nombre más largo que el esquema da el 400 genérico
// ("Los datos enviados no son válidos."), así que los largos se controlan en el campo.

// ---------- Platos ----------

export interface PlatoAdmin {
  id: number
  nombre: string
  descripcion: string | null
  precio: number
  categoria: { id: number; nombre: string }
  imagenUrl: string | null // la ruta de la foto subida, una URL https o una ruta del front ("/img/milanesa.jpg")
  destacado: boolean // "Menú del día": sale arriba en la carta del cliente
  disponible: boolean // en false está fuera de carta
  etiquetas: { id: number; nombre: string }[] // ordenadas por nombre
}

// El cuerpo del alta y de la edición. Nombre hasta 120, descripción hasta 500 y precio con dos decimales como
// mucho. imagenUrl vacía o null se guarda como null.
// OJO: etiquetaIds vacío o sin mandar deja el plato sin etiquetas, también al editar.
export interface DatosDePlato {
  nombre: string
  descripcion: string | null
  precio: number
  categoriaId: number
  imagenUrl: string | null
  etiquetaIds: number[]
}

export interface FiltrosDePlatos {
  q?: string // busca en el nombre, sin mirar mayúsculas ni tildes
  categoriaId?: number
}

// Una página de la carta (ST-42): todos los platos del local, también los fuera de carta, en el orden de la carta y
// después por nombre. El back hace la búsqueda y el filtro. Una categoría de otro local da la página vacía.
export function listarPlatosAdmin(page: number, size: number, filtros: FiltrosDePlatos = {}) {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  if (filtros.q) query.set('q', filtros.q)
  if (filtros.categoriaId !== undefined) query.set('categoriaId', String(filtros.categoriaId))
  return api<Pagina<PlatoAdmin>>(`/admin/platos?${query.toString()}`)
}

// 201 con el plato. Nace disponible y sin destacar.
// 400 "Poné un nombre", "El precio tiene que ser mayor a cero" o "La imagen tiene que ser un link https o una
// ruta del front". 404 "La categoría no existe" o "La etiqueta no existe".
export function crearPlato(datos: DatosDePlato) {
  return api<PlatoAdmin>('/admin/platos', { method: 'POST', body: JSON.stringify(datos) })
}

// 200 con el plato. No cambia destacado ni disponible. Mismos errores que crear, y 404 "El plato no existe".
export function editarPlato(id: number, datos: DatosDePlato) {
  return api<PlatoAdmin>(`/admin/platos/${id}`, { method: 'PUT', body: JSON.stringify(datos) })
}

// 204. 404 "El plato no existe".
export function destacarPlato(id: number, destacado: boolean) {
  return api<void>(`/admin/platos/${id}/destacado`, { method: 'PATCH', body: JSON.stringify({ destacado }) })
}

// 200 con el plato y su imagenUrl nueva ("/api/v1/public/imagenes/<uuid>.jpg"). Multipart con el campo `imagen`
// (ST-29). La foto anterior, si era del back, se borra. 400 "Elegí una imagen", "La imagen pesa más de 3 MB",
// "La imagen tiene que ser JPEG o PNG", "La imagen mide más de 6000 px de ancho o de alto" o "No se pudo abrir la
// imagen". 404 "El plato no existe".
export function subirImagenDePlato(id: number, archivo: File) {
  const cuerpo = new FormData()
  cuerpo.append('imagen', archivo)
  return api<PlatoAdmin>(`/admin/platos/${id}/imagen`, { method: 'POST', body: cuerpo })
}

// ---------- Categorías ----------

export interface CategoriaAdmin {
  id: number
  nombre: string
  platos: number // todos los que tiene, también los fuera de carta
  fueraDeCarta: number
}

// En el orden de la carta: la posición en la lista es el orden.
export function listarCategorias() {
  return api<CategoriaAdmin[]>('/admin/categorias')
}

// 201 con la categoría, que va al final del orden. Nombre hasta 80.
export function crearCategoria(nombre: string) {
  return api<CategoriaAdmin>('/admin/categorias', { method: 'POST', body: JSON.stringify({ nombre }) })
}

// 200 con la categoría. 404 "La categoría no existe".
export function renombrarCategoria(id: number, nombre: string) {
  return api<CategoriaAdmin>(`/admin/categorias/${id}`, { method: 'PUT', body: JSON.stringify({ nombre }) })
}

// 204. Los ids de todas las categorías del local, una vez cada una, en el orden nuevo. Si falta o sobra una:
// 400 "El orden tiene que traer todas las categorías del local, una vez cada una".
export function ordenarCategorias(ids: number[]) {
  return api<void>('/admin/categorias/orden', { method: 'PUT', body: JSON.stringify({ ids }) })
}

// 204. Con platos, aunque estén fuera de carta: 409 "La categoría tiene 3 platos (1 fuera de carta). Movelos a
// otra antes de borrarla". 404 "La categoría no existe".
export function borrarCategoria(id: number) {
  return api<void>(`/admin/categorias/${id}`, { method: 'DELETE' })
}

// ---------- Etiquetas ----------

export interface EtiquetaAdmin {
  id: number
  nombre: string
}

// Por nombre.
export function listarEtiquetas() {
  return api<EtiquetaAdmin[]>('/admin/etiquetas')
}

// 201 con la etiqueta. Nombre hasta 60. Repetida (sin importar mayúsculas ni tildes): 409 "Esa etiqueta ya existe".
export function crearEtiqueta(nombre: string) {
  return api<EtiquetaAdmin>('/admin/etiquetas', { method: 'POST', body: JSON.stringify({ nombre }) })
}

// 200 con la etiqueta. 409 "Esa etiqueta ya existe"; 404 "La etiqueta no existe".
export function renombrarEtiqueta(id: number, nombre: string) {
  return api<EtiquetaAdmin>(`/admin/etiquetas/${id}`, { method: 'PUT', body: JSON.stringify({ nombre }) })
}

// 204. Se va también de los platos que la tenían. 404 "La etiqueta no existe".
export function borrarEtiqueta(id: number) {
  return api<void>(`/admin/etiquetas/${id}`, { method: 'DELETE' })
}
