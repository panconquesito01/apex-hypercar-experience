import { useEffect, useLayoutEffect } from 'react';
import type { Screen } from '@/shared/contracts';
import { Diagnostics } from './Diagnostics';
import { Hud } from './hud/Hud';
import { focusFirst } from './nav';
import { closeSub } from './route';
import { Career } from './screens/Career';
import { Credits, Loading, Menu, Paused } from './screens/Front';
import { Garage } from './screens/Garage';
import { MapView } from './screens/MapView';
import { Busted, Results, Stats } from './screens/Outcome';
import { Online } from './screens/Online';
import { Settings } from './screens/Settings';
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
  }
}

export function App({ root }: { root: HTMLElement }) {
  const screen = useUi((s) => s.screen), mapOpen = useUi((s) => s.mapOpen), diag = useUi((s) => s.diagnosticsOpen);
  const scale = useUi((s) => s.settings?.gameplay.hudScale ?? 1), calm = useUi((s) => s.settings?.gameplay.reducedMotion ?? false), contrast = useUi((s) => s.settings?.gameplay.highContrast ?? false);
  useLayoutEffect(() => {
    root.style.setProperty('--hud', String(scale));
    root.classList.toggle('calm', calm);
    root.classList.toggle('contrast', contrast);
  }, [root, scale, calm, contrast]);
  useEffect(() => {
    if (screen === 'driving') { if (document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) document.activeElement.blur(); }
    else focusFirst(root);
  }, [root, screen]);
  const failed = useUi((s) => s.loading.error);
  useEffect(() => { if (failed) focusFirst(root); }, [root, failed]);
  return (
    <>
      <View key={screen} screen={screen} />
      {screen === 'driving' && mapOpen && <MapView overlay />}
      <Toasts />
      {diag && <Diagnostics />}
    </>
  );
}

function Toasts() {
  const toasts = useUi((s) => s.toasts);
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast t-${t.tone}`}><b>{t.title}</b>{t.detail && <span>{t.detail}</span>}</div>)}</div>;
}
