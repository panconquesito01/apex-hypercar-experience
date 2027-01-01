/** Modelo de un auto propio: el segundo ejemplar se guarda como `modelo#2`. */
export const modelOf = (key: string): string => { const i = key.indexOf('#'); return i < 0 ? key : key.slice(0, i); };
