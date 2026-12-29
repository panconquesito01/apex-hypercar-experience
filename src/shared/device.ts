/** Teléfono o tableta: el dedo es el puntero principal. Un portátil con pantalla táctil sigue siendo un equipo con ratón. */
export const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
