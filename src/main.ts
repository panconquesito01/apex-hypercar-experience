import { mountUi } from '@/ui';
import { bindGameApi, useUi } from '@/ui/store';
import { Game } from '@/game/Game';
import { startAnalytics } from '@/analytics';
const canvas = document.getElementById('game') as HTMLCanvasElement, fail = (e: unknown): void => { console.error('[inicio]', e); useUi.setState({ screen: 'loading', loading: { progress: 0, label: 'No se pudo iniciar', error: /fetch|network|load failed/i.test(String(e)) ? 'Se cortó la conexión mientras se descargaba el juego. Revisa tu internet e inténtalo de nuevo.' : e instanceof Error ? e.message : String(e) } }); };
mountUi(document.getElementById('ui')!); startAnalytics(import.meta.env.PROD, location.protocol);
if (!document.createElement('canvas').getContext('webgl2')) fail(new Error('Este navegador no ofrece WebGL2. Activa la aceleración por hardware o usa una versión reciente de Chrome o Edge.'));
else try { const g = new Game(canvas); bindGameApi(g); if (import.meta.env.DEV || new URLSearchParams(location.search).has('apexdebug')) (window as unknown as { __apex: unknown }).__apex = g.debug(); g.init().catch(fail); if (import.meta.hot) import.meta.hot.dispose(() => location.reload()); } catch (e) { fail(e); }
