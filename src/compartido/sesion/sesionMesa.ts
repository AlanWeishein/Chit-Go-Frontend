// El tokenSesion de cada mesa, para que el back reconozca al celular cuando recarga o vuelve a escanear el QR.
// Va en localStorage y no en sessionStorage porque escanear otra vez abre otra pestaña. Una clave por mesa.
// Solo da acceso a la cuenta de esa mesa, y cuando Caja la cierra ya no sirve para pedir (409). Viaja en el header
// X-Session-Token y no en una cookie: el navegador no lo suma solo a un pedido armado desde otro sitio (CSRF).
// A diferencia de la cookie HttpOnly del personal, un script en la página sí podría leerlo: por eso el front no
// inserta HTML sin escapar (ni dangerouslySetInnerHTML ni innerHTML). Anexo técnico, sección 3.5.
const PREFIJO = 'chitgo-mesa:'

export function leerTokenSesion(tokenQR: string): string | null {
  try {
    return localStorage.getItem(PREFIJO + tokenQR)
  } catch {
    return null
  }
}

export function guardarTokenSesion(tokenQR: string, tokenSesion: string) {
  try {
    localStorage.setItem(PREFIJO + tokenQR, tokenSesion)
  } catch {
    /* sin storage: al recargar, el back lo trata como un celular nuevo */
  }
}
