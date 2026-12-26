import { isAxiosError } from 'axios';
import { getErrorMessage } from '@/shared/utils';

/**
 * Mensaje de una falla en las pantallas que hablan con el portal EBF: si el
 * servidor respondió con un 5xx es que no pudo conectarse con EBF, no un
 * problema nuestro. `escritura`: el envío pudo haber llegado antes de cortarse.
 */
export function mensajeEbf(error: unknown, { escritura = false }: { escritura?: boolean } = {}): string {
  if (!isAxiosError(error)) return getErrorMessage(error);
  const status = error.response?.status;
  // 501: el portal está fuera de su horario de coordinación (no se envió nada)
  if (status === 501) return 'EBF está cerrado a esta hora: no acepta cambios.';
  const revisar = escritura ? ' No se sabe si el cambio llegó: revísalo en EBF antes de repetirlo.' : '';
  if (status !== undefined && status >= 500) {
    return `No hay conexión con EBF.${revisar || ' Intenta de nuevo en unos minutos.'}`;
  }
  if (error.code === 'ECONNABORTED') return `EBF tardó demasiado en responder.${revisar || ' Intenta de nuevo.'}`;
  return status === undefined ? `${getErrorMessage(error)}${revisar}` : getErrorMessage(error);
}
