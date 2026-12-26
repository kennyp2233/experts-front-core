import { useEffect, useRef } from 'react';
import { soloPrefijoDae } from './formulario';

/**
 * Teclado de la pantalla de coordinar, como el sistema viejo: Enter pasa al
 * campo siguiente (SAC2inv.Proc_64FB10 mandaba un Tab), Ctrl+S y Alt+G graban y
 * F3 recalcula. Las ventanas y menús que se abren encima usan sus propias teclas.
 */
const CAMPOS = 'input, textarea, [role="combobox"]';

const esCasilla = (el: Element) => el instanceof HTMLInputElement && ['checkbox', 'radio', 'hidden', 'button'].includes(el.type);

/** Los campos por los que pasa el Enter: visibles, habilitados y en el orden de la pantalla. */
function camposDe(contenedor: HTMLElement): HTMLElement[] {
  return [...contenedor.querySelectorAll<HTMLElement>(CAMPOS)].filter(
    (el) =>
      !esCasilla(el) &&
      el.tabIndex >= 0 &&
      !(el as HTMLInputElement).disabled &&
      el.getAttribute('aria-disabled') !== 'true' &&
      el.getClientRects().length > 0 &&
      // Lo que está dentro de un panel plegado sigue en la página, pero oculto.
      getComputedStyle(el).visibility !== 'hidden',
  );
}

function enfocar(el: HTMLElement) {
  el.focus();
  if (!(el instanceof HTMLInputElement)) return;
  // Como al llegar con Tab: lo que tenía queda seleccionado y se escribe encima.
  if (!alFinalDelPrefijo(el)) el.select();
}

/** DAE con solo el comienzo: el cursor va al final para escribir el número sin borrarlo. */
export function alFinalDelPrefijo(el: HTMLInputElement): boolean {
  if (!soloPrefijoDae(el.value)) return false;
  el.setSelectionRange(el.value.length, el.value.length);
  return true;
}

const esEnterSolo = (e: React.KeyboardEvent) =>
  e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.nativeEvent.isComposing;

/** El campo donde se pulsó, si es de este contenedor (los diálogos y menús se dibujan fuera de él). */
function campoDe(e: React.KeyboardEvent<HTMLElement>): HTMLElement | null {
  const el = e.target as HTMLElement;
  return e.currentTarget.contains(el) && el.matches(CAMPOS) && !esCasilla(el) ? el : null;
}

function avanzar(contenedor: HTMLElement, desde: HTMLElement, alFinalDeFila?: (fila: string) => boolean) {
  // Después de que la pantalla aplique lo que se acaba de elegir.
  setTimeout(() => {
    const campos = camposDe(contenedor);
    const siguiente = campos[campos.indexOf(desde) + 1];
    const fila = desde.closest<HTMLElement>('[data-linea]');
    if (fila && !fila.contains(siguiente ?? null) && alFinalDeFila?.(fila.dataset.linea!)) return;
    if (siguiente) enfocar(siguiente);
  }, 0);
}

/**
 * Enter = campo siguiente. Se ponen los dos en el contenedor de los campos:
 * `onKeyDownCapture` atiende las listas (que con Enter se abrirían; se abren con
 * espacio o flecha) y `onKeyDown` el resto, después de que el buscador elija su
 * opción. `alFinalDeFila` se llama al salir del último campo de una fila
 * (`data-linea`); si devuelve true, ya se encargó de dónde sigue.
 */
export const enterAvanza = (alFinalDeFila?: (fila: string) => boolean) => ({
  onKeyDownCapture: (e: React.KeyboardEvent<HTMLElement>) => {
    const el = esEnterSolo(e) ? campoDe(e) : null;
    if (!el || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    e.stopPropagation();
    avanzar(e.currentTarget, el, alFinalDeFila);
  },
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
    const el = esEnterSolo(e) ? campoDe(e) : null;
    if (!(el instanceof HTMLInputElement)) return;
    e.preventDefault();
    avanzar(e.currentTarget, el, alFinalDeFila);
  },
});

/** Buscador con algo escrito y ninguna opción marcada: grabar ahora perdería lo escrito. */
const busquedaSinElegir = (el: Element | null) =>
  el instanceof HTMLInputElement &&
  'buscando' in el.dataset &&
  !el.getAttribute('aria-activedescendant');

const hayDialogo = () => document.querySelector('.MuiDialog-root:not(.MuiModal-hidden)') !== null;

interface Atajos {
  /** Ctrl+S o Alt+G. */
  grabar: () => void;
  /** F3; sin él, la tecla queda para el navegador. */
  recalcular?: () => void;
  /** Se pidió grabar con una búsqueda a medias. */
  alFaltarElegir: () => void;
}

/** Atajos de toda la pantalla. No hacen nada mientras haya un diálogo abierto. */
export function useAtajos(atajos: Atajos) {
  const actual = useRef(atajos);
  useEffect(() => {
    actual.current = atajos;
  });
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const tecla = e.key.toLowerCase();
      const graba =
        ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && tecla === 's') ||
        (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && tecla === 'g');
      const recalcula = e.key === 'F3' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
      if ((!graba && !recalcula) || hayDialogo()) return;
      if (recalcula) {
        if (!actual.current.recalcular) return;
        e.preventDefault();
        if (!e.repeat) actual.current.recalcular();
        return;
      }
      e.preventDefault();
      if (e.repeat) return;
      const activo = document.activeElement;
      if (busquedaSinElegir(activo)) {
        actual.current.alFaltarElegir();
        return;
      }
      // Al salir del buscador se elige la opción marcada, igual que con Tab.
      if (activo instanceof HTMLInputElement && activo.getAttribute('role') === 'combobox') activo.blur();
      setTimeout(() => actual.current.grabar(), 0);
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, []);
}
