'use client';

import Link from 'next/link';
import useSWR from 'swr';
import { formatDate } from '@/shared/utils';
import { operacionService } from '../../services/operacion.service';
import { formatoAwb, nombreCorto } from '../../utils/formato';

interface Props {
  /** Lo escrito en el buscador de guías. */
  buscado: string;
  idAerolinea: number | null;
  /** La coordinación en pantalla (al modificar). */
  idActual?: number;
}

/** La búsqueda de guías libres no trajo nada: si la guía existe, dice por qué no se puede usar. */
export function GuiaNoLibre({ buscado, idAerolinea, idActual }: Props) {
  const digitos = buscado.replace(/\D/g, '');
  const { data, isLoading } = useSWR(
    digitos.length >= 4 ? ['operacion/guias-madre/no-libre', digitos] : null,
    async () => (await operacionService.listarGuiasMadre({ q: digitos, pageSize: 3 })).items,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  if (isLoading) return <span>Buscando…</span>;
  if (!data?.length) {
    return (
      <span>
        No hay guías libres. Se ingresan en <Link href="/operacion/guias/ingresos">Ingreso de guías</Link>.
      </span>
    );
  }
  return (
    <>
      {data.map((g) => {
        const c = g.coordinacion;
        return (
          <div key={g.id}>
            {formatoAwb(g.numero)}{' '}
            {c && c.id === idActual ? (
              'es la guía grabada en esta coordinación.'
            ) : c ? (
              <>
                ya está en la{' '}
                {/* En otra pestaña: aquí puede haber cosas sin grabar. */}
                <Link href={`/operacion/coordinaciones/${c.id}`} target="_blank">
                  coordinación N° {c.numero}
                </Link>{' '}
                (vuelo {formatDate(c.fechaVuelo)}).
              </>
            ) : g.estado === 'PRESTADA' ? (
              'está prestada a otra agencia.'
            ) : g.estado === 'COORDINADA' ? (
              'ya está coordinada.'
            ) : idAerolinea && g.aerolinea && g.aerolinea.id !== idAerolinea ? (
              `es de ${nombreCorto(g.aerolinea)}: cambia la aerolínea para usarla.`
            ) : g.lote?.codigoAccess ? (
              'se ingresó en el sistema viejo: se coordina allá.'
            ) : (
              'no está disponible.'
            )}
          </div>
        );
      })}
    </>
  );
}
