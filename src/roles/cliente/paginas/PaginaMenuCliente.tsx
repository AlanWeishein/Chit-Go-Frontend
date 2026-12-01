import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Carta } from '../../../compartido/tipos/menu';
import { obtenerCarta, obtenerEstadoDeSesion, traducirError } from '../../../compartido/api/cliente';
import iconoAviso from '../../../compartido/ui/iconos/alert.svg';
import iconoBolsa from '../../../compartido/ui/iconos/bag.svg';
import iconoInfo from '../../../compartido/ui/iconos/info.svg';
import iconoCuenta from '../../../compartido/ui/iconos/receipt-blanco.svg';
import BarraDeAbajo, { DURACION_AVISO_MS } from '../componentes/BarraDeAbajo';
import EncabezadoMesa from '../componentes/EncabezadoMesa';
import FiltrosEtiquetas from '../componentes/FiltrosEtiquetas';
import PantallaDeEntrada, { botonPrincipal, PROBA_DE_NUEVO } from '../componentes/PantallaDeEntrada';
import PestanasCategorias, { ID_PANEL_CATEGORIA } from '../componentes/PestanasCategorias';
import { FilaPlato, PlatoDestacado } from '../componentes/Platos';
import SinPlatos from '../componentes/SinPlatos';
import { cantidadDePlatos, precio } from '../formato';
import { useCarrito } from '../useCarrito';
import { useCartaEnVivo } from '../useCartaEnVivo';
import { useEntradaMesa } from '../useEntradaMesa';

// La carta no trae la lista de etiquetas: los chips salen de las que tienen los platos de la carta sin filtrar.
function etiquetasDe(carta: Carta): string[] {
  const todas = new Set(carta.categorias.flatMap((c) => c.platos.flatMap((p) => p.etiquetas)));
  return [...todas].sort((a, b) => a.localeCompare(b, 'es'));
}

// P-01 (iniciador), P-01b (modo lectura), P-01c (sin platos con esas etiquetas) y P-01e (mozo avisado).
// En vivo (ST-41): un plato que se apaga o se prende cambia la carta sin recargar, y si Caja cierra la cuenta pasa a
// modo lectura con el aviso, también para el iniciador.
// "Me voy" (ST-36): el anfitrión se va desde P-03 y la mesa pasa a otra sesión. Cada celular se entera por
// CAMBIO_DE_ANFITRION, vuelve a pedir su estado y cambia de rol sin recargar.
export const PaginaMenuCliente: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const { entrada, reintentar, mesaInexistente, cuentaCerrada, marcarCuentaCerrada, cambiarRol } = useEntradaMesa(token);
  const [carta, setCarta] = useState<Carta | null>(null);
  const [errorCarta, setErrorCarta] = useState(false);
  const [intentoCarta, setIntentoCarta] = useState(0);
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [categoriaElegida, setCategoriaElegida] = useState<number | null>(null);

  // El carrito vive en el celular (localStorage) y lo comparte con P-02: aguanta ir y venir y recargar.
  const carrito = useCarrito(token, entrada.estado === 'lista' ? entrada.sesion.tokenSesion : null);

  const mesaLista = entrada.estado === 'lista';
  const tokenSesion = entrada.estado === 'lista' ? entrada.sesion.tokenSesion : null;
  // Con la cuenta cerrada no queda nada que escuchar ni que preguntar: la carta se queda como está.
  const tokenEnVivo = cuentaCerrada ? null : tokenSesion;

  // Si el iniciador ya mandó pedidos, la carta lleva a "Mi cuenta" (P-03). Si no se puede saber, no se muestra.
  // El mismo estado dice si la cuenta se cerró: se mira al entrar y en cada reconexión, por si el aviso se perdió
  // durante un corte. Lo puede pedir también el lector.
  // El mismo estado dice también quién tiene la mesa (ST-36): si cambió, la pantalla cambia de rol. Es el único camino
  // para enterarse, por el aviso o al reconectar, así que un aviso perdido durante un corte no deja el rol viejo.
  const [cuenta, setCuenta] = useState<{ pedidos: number; total: number } | null>(null);
  const [recibioLaMesa, setRecibioLaMesa] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const eraIniciador = useRef<boolean | null>(null);
  useEffect(() => {
    if (entrada.estado === 'lista') eraIniciador.current = entrada.sesion.esIniciador;
  }, [entrada]);

  const revisarCuenta = useCallback(async () => {
    if (tokenSesion === null) return;
    try {
      const e = await obtenerEstadoDeSesion(tokenSesion);
      if (e.cuentaEstado === 'CERRADA') {
        marcarCuentaCerrada();
        return;
      }
      if (e.esIniciador && eraIniciador.current === false) {
        setRecibioLaMesa(true);
        setAviso('Ahora la mesa es tuya: podés pedir.');
      }
      if (!e.esIniciador) setRecibioLaMesa(false);
      eraIniciador.current = e.esIniciador;
      cambiarRol(e.esIniciador);
      setCuenta(e.esIniciador && e.pedidos.length > 0 ? { pedidos: e.pedidos.length, total: e.total } : null);
    } catch {
      /* sin "Mi cuenta": se vuelve a mirar en la próxima conexión */
    }
  }, [tokenSesion, marcarCuentaCerrada, cambiarRol]);

  // P-01e: el mensaje se va solo, como "Ya avisamos al mozo.".
  useEffect(() => {
    if (aviso === null) return;
    const t = setTimeout(() => setAviso(null), DURACION_AVISO_MS);
    return () => clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    if (tokenEnVivo !== null) void revisarCuenta();
  }, [tokenEnVivo, revisarCuenta]);

  // Cada aviso de un plato vuelve a pedir la carta entera con los filtros puestos: no se arma sumando eventos.
  const recargarCarta = () => setIntentoCarta((n) => n + 1);
  const conexion = useCartaEnVivo(tokenEnVivo, {
    alConectar: () => {
      recargarCarta();
      void revisarCuenta();
    },
    alCambiarUnPlato: recargarCarta,
    alCerrarseLaCuenta: marcarCuentaCerrada,
    alCambiarElAnfitrion: () => void revisarCuenta(),
  });

  // La carta va aparte de la entrada: si falla, "Reintentar" la vuelve a pedir sin abrir otra sesión. Los avisos
  // del WebSocket la vuelven a pedir por el mismo camino.
  // Mientras llega la carta filtrada se sigue viendo la anterior, así la pantalla no salta.
  useEffect(() => {
    if (!mesaLista) return;
    let activo = true;
    setErrorCarta(false);
    obtenerCarta(token, elegidas)
      .then((nueva) => {
        if (!activo) return;
        setCarta(nueva);
        if (elegidas.length === 0) setEtiquetas(etiquetasDe(nueva));
      })
      .catch((err) => {
        if (!activo) return;
        if (traducirError(err).motivo === 'mesa-inexistente') mesaInexistente();
        else setErrorCarta(true);
      });
    return () => {
      activo = false;
    };
  }, [token, mesaLista, elegidas, intentoCarta]);

  if (entrada.estado !== 'lista') {
    return <PantallaDeEntrada entrada={entrada} onReintentar={reintentar} />;
  }

  const { numero, sesion } = entrada;
  const rutaCuenta = `/mesa/${encodeURIComponent(token)}/cuenta`;
  const puedePedir = sesion.esIniciador && !cuentaCerrada;
  const onAgregar = puedePedir ? carrito.agregar : undefined;
  const { platos: platosEnCarrito, total } = carrito;

  // Si el filtro deja sin platos a la categoría elegida, el back no la manda: se pasa a la primera.
  const categorias = carta?.categorias ?? [];
  const categoria = categorias.find((c) => c.id === categoriaElegida) ?? categorias[0];

  let contenido: React.ReactNode;
  if (errorCarta) {
    contenido = (
      <div role="alert" className="rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3 text-texto">
        <p className="text-[15px] font-semibold">No pudimos cargar la carta. {PROBA_DE_NUEVO}</p>
        <button type="button" onClick={() => setIntentoCarta((n) => n + 1)} className={`mt-3 ${botonPrincipal}`}>
          Reintentar
        </button>
      </div>
    );
  } else if (carta === null) {
    contenido = <p className="text-[13px] text-secundario">Cargando la carta…</p>;
  } else if (categoria === undefined) {
    contenido =
      elegidas.length > 0 ? (
        <SinPlatos onQuitarFiltro={() => setElegidas([])} />
      ) : (
        <p className="text-[15px] text-secundario">Todavía no hay platos en la carta. Pedile ayuda al mozo.</p>
      );
  } else {
    contenido = (
      <>
        <PestanasCategorias categorias={categorias} elegida={categoria.id} onElegir={setCategoriaElegida} />
        {carta.destacados.length > 0 && (
          <section aria-label="Menú del día" className="flex flex-col gap-5">
            {carta.destacados.map((plato) => (
              <PlatoDestacado key={plato.id} plato={plato} onAgregar={onAgregar} />
            ))}
          </section>
        )}
        <section id={ID_PANEL_CATEGORIA} role="tabpanel" aria-labelledby={`pestana-${categoria.id}`}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="titulo text-xl text-texto">{categoria.nombre}</h2>
            <p className="text-[13px] text-secundario">{cantidadDePlatos(categoria.platos.length)}</p>
          </div>
          <ul className="divide-y divide-linea">
            {categoria.platos.map((plato) => (
              <FilaPlato key={plato.id} plato={plato} onAgregar={onAgregar} />
            ))}
          </ul>
        </section>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-fondo font-inter leading-[normal] text-texto">
      <div className="mx-auto max-w-lg pb-36">
        <EncabezadoMesa
          numero={numero}
          esIniciador={puedePedir}
          cerrada={cuentaCerrada}
          rutaCuenta={puedePedir && cuenta !== null ? rutaCuenta : undefined}
          recibioLaMesa={recibioLaMesa}
        />
        <main className="flex flex-col gap-5 px-6 pt-2">
          <div aria-live="polite" className="contents">
            {!cuentaCerrada && conexion === 'reconectando' && (
              <p className="text-[13px] text-secundario">Reconectando… la carta puede no estar al día.</p>
            )}
          </div>
          {cuentaCerrada && (
            <p
              role="status"
              className="flex items-start gap-3 rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3.5 text-[13px] leading-[1.4] text-texto"
            >
              <img src={iconoAviso} alt="" width={20} height={20} className="shrink-0" />
              La cuenta se cerró. Para volver a pedir, escaneá el QR de nuevo.
            </p>
          )}
          {!sesion.esIniciador && !cuentaCerrada && (
            <p className="flex items-start gap-3 rounded-[14px] bg-linea p-3.5 text-[13px] text-texto">
              <img src={iconoInfo} alt="" width={20} height={20} className="shrink-0" />
              Esta mesa ya tiene una cuenta abierta: el pedido lo hace quien tiene la mesa. Podés mirar el menú y
              llamar al mozo cuando quieras.
            </p>
          )}
          {etiquetas.length > 0 && <FiltrosEtiquetas etiquetas={etiquetas} elegidas={elegidas} onCambiar={setElegidas} />}
          {contenido}
        </main>
      </div>

      {/* Con la cuenta cerrada no hay barra: el back rechaza pedir y llamar al mozo con un 409. */}
      {!cuentaCerrada && (
        <BarraDeAbajo tokenSesion={sesion.tokenSesion} onCuentaCerrada={marcarCuentaCerrada} aviso={aviso}>
          {/* Con algo en el carrito va "Ver mi pedido"; con el carrito vacío y pedidos mandados, "Mi cuenta". */}
          {sesion.esIniciador && platosEnCarrito === 0 && cuenta !== null && (
            <Link
              to={rutaCuenta}
              className="flex h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[14px] bg-primario px-[18px]"
            >
              <img src={iconoCuenta} alt="" width={20} height={20} />
              <span className="flex flex-col whitespace-nowrap">
                <span className="text-[15px] font-semibold text-texto-boton">Mi cuenta</span>
                <span className="text-[13px] text-linea">Total {precio(cuenta.total)}</span>
              </span>
            </Link>
          )}
          {sesion.esIniciador && platosEnCarrito > 0 && (
            <Link
              to={`/mesa/${encodeURIComponent(token)}/pedido`}
              className="flex h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[14px] bg-primario px-[18px]"
            >
              <img src={iconoBolsa} alt="" width={20} height={20} />
              <span className="flex flex-col whitespace-nowrap">
                <span className="text-[15px] font-semibold text-texto-boton">Ver mi pedido ({platosEnCarrito})</span>
                <span className="text-[13px] text-linea">{precio(total)}</span>
              </span>
            </Link>
          )}
        </BarraDeAbajo>
      )}
    </div>
  );
};
