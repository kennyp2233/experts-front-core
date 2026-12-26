'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** Pantallas viejas de datos maestros: llevan a la entidad equivalente de /maestros. */
const ENTIDADES: Record<string, string> = {
  aerolineas: 'aerolineas',
  'agencia-iata': 'agencias',
  'sub-agencia': 'subagencias',
  choferes: 'choferes',
  clientes: 'clientes',
  consignatarios: 'consignatarios',
  destino: 'destinos',
  embarcadores: 'embarcadores',
  fincas: 'fincas',
  paises: 'paises',
  productos: 'productos',
  'tipo-embarque': 'tipos-embarque',
};

export default function MasterDataLayout() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const entidad = ENTIDADES[pathname.split('/')[3] ?? ''];
    router.replace(entidad ? `/maestros/${entidad}` : '/maestros');
  }, [pathname, router]);

  return null;
}
