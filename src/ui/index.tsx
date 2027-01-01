import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui.css';
import './career.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installBoot } from './boot/boot';
import { installNav } from './nav';
import { installPhone } from './phone';

/** Monta la interfaz sobre el lienzo WebGL. Devuelve la función que la desmonta. */
export function mountUi(root: HTMLElement): () => void {
  root.classList.add('apex');
  root.lang = 'es-419';
  const app = createRoot(root), offNav = installNav(root), offPhone = installPhone(root), offBoot = installBoot();
  app.render(<App root={root} />);
  return () => { offNav(); offPhone(); offBoot(); app.unmount(); root.classList.remove('apex', 'calm', 'contrast'); };
}
