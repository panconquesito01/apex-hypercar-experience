import { inject } from '@vercel/analytics';

/** Quita parámetros y ancla: los enlaces de invitación llevan el código de la sala y no debe salir de aquí. */
export const cleanUrl = (url: string): string => url.replace(/[?#].*$/, '');
/** Visitas anónimas de Vercel, solo en la web publicada: en local el script no existe y ensuciaría la cuenta. */
export function startAnalytics(prod: boolean, protocol: string): boolean {
  if (!prod || protocol !== 'https:') return false;
  inject({ mode: 'production', beforeSend: (e) => ({ ...e, url: cleanUrl(e.url) }) }); return true;
}
