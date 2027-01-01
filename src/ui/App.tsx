import { useEffect, useLayoutEffect } from 'react';
import type { Screen } from '@/shared/contracts';
import { Diagnostics } from './Diagnostics';
import { Hud } from './hud/Hud';
import { PhotoFinish } from './hud/Photo';
import { Touch, touching } from './hud/Touch';
import { focusFirst } from './nav';
import { closeSub } from './route';
import { PHONE } from '@/shared/device';
import { Btn } from './components';
import { canFullscreen, goFullscreen } from './phone';
import { Career } from './screens/Career';
import { Credits, Loading, Menu, Paused } from './screens/Front';
import { Garage } from './screens/Garage';
import { MapView } from './screens/MapView';
import { Busted, Results, Stats } from './screens/Outcome';
import { Online } from './screens/Online';
import { Party } from './screens/Party';
import { Settings } from './screens/Settings';
import { Story } from './Story';
import { Rehearsal } from './hud/Rehearsal';
import { DuelCard } from './Duel';
import { useUi } from './store';

function View({ screen }: { screen: Screen }) {
  switch (screen) {
    case 'loading': return <Loading />;
    case 'menu': return <Menu />;
    case 'garage': return <Garage />;
    case 'career': return <Career onBack={closeSub} />;
    case 'map': return <MapView />;
    case 'stats': return <Stats onBack={closeSub} />;
    case 'settings': return <Settings onBack={closeSub} />;
    case 'credits': return <Credits onBack={closeSub} />;
    case 'driving': return <Hud />;
    case 'paused': return <Paused />;
    case 'results': return <Results />;
    case 'busted': return <Busted />;
    case 'online': return <Online />;
    case 'party': return <Party onBack={closeSub} />;
  }
}

const NONE: string[] = [];
export function App({ root }: { root: HTMLElement }) {
  const screen = useUi((s) => s.screen), mapOpen = useUi((s) => s.mapOpen), diag = useUi((s) => s.diagnosticsOpen), upright = useUi((s) => s.upright);
  const scale = useUi((s) => s.settings?.gameplay.hudScale ?? 1), calm = useUi((s) => s.settings?.gameplay.reducedMotion ?? false), contrast = useUi((s) => s.settings?.gameplay.highContrast ?? false);
  const opacity = useUi((s) => s.settings?.gameplay.hudOpacity ?? 1), hide = useUi((s) => s.settings?.gameplay.hudHide ?? NONE);
  const touch = useUi(touching);
  useLayoutEffect(() => { root.classList.toggle('touching', touch); }, [root, touch]);
  useLayoutEffect(() => {
    root.style.setProperty('--hud', String(scale));
    root.classList.toggle('calm', calm);
    root.classList.toggle('contrast', contrast);
    root.style.setProperty('--hud-o', String(opacity)); root.dataset.hide = hide.join(' ');
  }, [root, scale, calm, contrast, opacity, hide]);
  useEffect(() => {
    if (screen === 'driving') { if (document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) document.activeElement.blur(); }
    else focusFirst(root);
  }, [root, screen]);
  const failed = useUi((s) => s.loading.error);
  useEffect(() => { if (failed) focusFirst(root); }, [root, failed]);
  return (
    <>
      <View key={screen} screen={screen} />
      {screen === 'driving' && touch && <Touch />}
      {screen === 'driving' && <PhotoFinish />}
      {screen === 'driving' && mapOpen && <MapView overlay />}
      <Rehearsal />
      <Story />
      {(screen === 'driving' || screen === 'paused' || screen === 'party') && <DuelCard />}
      <Toasts />
      {diag && <Diagnostics />}
      {PHONE && (screen === 'driving' || screen === 'loading' || (screen === 'paused' && upright)) && <Turn />}
    </>
  );
}

/** Solo se ve con el teléfono en vertical (lo decide la hoja de estilos). */
const Turn = () => (
  <div className="turn" role="alert">
    <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="21" y="8" width="22" height="40" rx="3" /><path d="M8 40c2 10 10 16 20 16m0 0-6-5m6 5-6 4" /></svg>
    <h2>Gira el teléfono</h2><p>APEX se juega en horizontal. Si la pantalla no gira, quita el bloqueo de rotación.</p>
    {canFullscreen() && <Btn kind="primary" snd="none" onClick={() => void goFullscreen()}>Pantalla completa</Btn>}
    <Btn snd="back" onClick={() => useUi.setState({ upright: false })}>Ver el menú de pausa</Btn>
  </div>
);

function Toasts() {
  const toasts = useUi((s) => s.toasts);
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast t-${t.tone}`}><b>{t.title}</b>{t.detail && <span>{t.detail}</span>}</div>)}</div>;
}
