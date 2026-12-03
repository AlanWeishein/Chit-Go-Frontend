// Copia una dirección que está a la vista en un campo de solo lectura (la pantalla del salón en P-34, los accesos).
// navigator.clipboard solo existe en un contexto seguro (HTTPS o localhost), y aun ahí el navegador puede negar el
// permiso. Entrando por la IP de la compu, que es como se abre en la demo, no está: en los dos casos se selecciona el
// campo y se copia con execCommand. Devuelve si se copió; el aviso lo da cada pantalla.
export async function copiarDireccion(direccion: string, campo: HTMLInputElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(direccion)
      return true
    }
  } catch {
    // sigue con el respaldo
  }
  if (!campo) return false
  campo.select()
  return document.execCommand('copy')
}
