import { Alert } from '@mui/material';

/** Estas pantallas se parecen a las propias, pero escriben en el portal EBF. */
export function AvisoEscribeEnEbf() {
  return (
    <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
      Lo que crees, edites o elimines aquí se escribe en el portal EBF, no en las coordinaciones de Experts.
    </Alert>
  );
}
