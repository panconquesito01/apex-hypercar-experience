/** Rendimiento: trece piezas, cinco escalones. Se elige una, se ve qué cambia y se confirma. */
import { useState } from 'react';
import type { EffectiveVehicleStats, UpgradeId, VehicleBuild } from '@/shared/contracts';
import { effective, preview } from '@/gameplay/progression/economy';
import { fitOf, upgradeNeeds } from '@/gameplay/progression/profile';
import { incompatible } from '@/vehicles/config/upgrades';
import { Btn, cx } from '../components';
import { fmtCredits } from '../format';
import { STAGE, UPGRADE, UPGRADE_IDS } from '../labels';
import { snd } from '../nav';
import { game } from '../store';

export function Workshop({ id, build, credits, sel, onSel }: { id: string; build: VehicleBuild; credits: number; sel: UpgradeId | null; onSel: (u: UpgradeId | null) => void }) {
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null), fit = fitOf(id), now = effective(id, build), fits = UPGRADE_IDS.filter((u) => !incompatible(fit, u)), done = fits.reduce((a, u) => a + build.upgrades[u], 0);
  const buy = (u: UpgradeId): void => { const ok = game().buyUpgrade(id, u); snd(ok ? 'purchase' : 'error'); setMsg(ok ? { t: `${UPGRADE[u].name} ${STAGE[(build.upgrades[u] + 1) as 1]} instalado.`, bad: false } : { t: 'No se pudo completar la compra.', bad: true }); };
  return (
    <>
      <div className="shop-head"><span>Índice de desempeño</span><b>{now.performanceIndex}</b><small>Clase {now.cls}</small><em>{done} de {fits.length * 4} escalones</em></div>
      <p className={cx('inline-msg', msg?.bad && 'bad')} role="status">{msg?.t ?? 'Elige una pieza para ver qué cambia antes de pagar.'}</p>
      <ul className="shop">
        {UPGRADE_IDS.map((u) => {
          const no = incompatible(fit, u), lv = build.upgrades[u], cost = no ? null : game().upgradeCost(id, u), on = sel === u;
          return (
            <li key={u} className={cx(on && 'is-open')}>
              <button type="button" aria-expanded={on} data-part={u} aria-disabled={no ? true : undefined} onClick={() => { if (!no) onSel(on ? null : u); }}>
                <b>{UPGRADE[u].name}</b><small>{no ?? STAGE[lv]}</small>
                <span className="stages" role="img" aria-label={no ? 'No aplica' : `Escalón ${lv} de 4`}>{!no && [1, 2, 3, 4].map((n) => <i key={n} className={n <= lv ? 'on' : ''} />)}</span>
                <span className="cost">{no ? 'No aplica' : cost === null ? 'Completo' : fmtCredits(cost)}</span>
              </button>
              {on && <Part id={id} u={u} build={build} now={now} cost={cost} credits={credits} onBuy={() => buy(u)} onGo={onSel} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Part({ id, u, build, now, cost, credits, onBuy, onGo }: { id: string; u: UpgradeId; build: VehicleBuild; now: EffectiveVehicleStats; cost: number | null; credits: number; onBuy: () => void; onGo: (u: UpgradeId) => void }) {
  const need = upgradeNeeds(id, build, u), next = cost === null ? null : preview(id, build, u), d = next ? next.performanceIndex - now.performanceIndex : 0;
  return (
    <div className="part">
      <p>{UPGRADE[u].effect}.</p><p className="fine">{UPGRADE[u].cost}.</p>
      {next && <dl className="pi-jump"><div><dt>Ahora</dt><dd>{now.cls} {now.performanceIndex}</dd></div><div><dt>Con {STAGE[(build.upgrades[u] + 1) as 1]}</dt><dd>{next.cls} {next.performanceIndex}</dd></div><div><dt>Diferencia</dt><dd className={d > 0 ? 'up' : undefined}>{d > 0 ? `+${d}` : d === 0 ? 'Sin cambio' : d}</dd></div></dl>}
      {next && next.cls !== now.cls && <p className="warn-line">Este auto pasa a clase {next.cls}: no podrá entrar a pruebas limitadas a clase {now.cls}.</p>}
      {cost === null ? <p>Ya tiene el escalón más alto.</p> : need ? <><p className="bad">Primero instala {UPGRADE[need.id].name} {STAGE[need.level]}.</p><Btn onClick={() => onGo(need.id)}>Ver {UPGRADE[need.id].name}</Btn></>
        : <><p role="status" className={credits < cost ? 'bad' : undefined}>{credits < cost ? `Te faltan ${fmtCredits(cost - credits)}.` : `Te quedarán ${fmtCredits(credits - cost)}.`}</p><Btn kind="primary" snd="none" locked={credits < cost} onClick={onBuy}>Instalar {STAGE[(build.upgrades[u] + 1) as 1]} por {fmtCredits(cost)}</Btn></>}
    </div>
  );
}
