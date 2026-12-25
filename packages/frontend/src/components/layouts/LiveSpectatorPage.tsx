import { useLiveSpectator } from '../../hooks/useLiveSpectator';
import BaseLayout from '../layout/BaseLayout';
import ModeNavigation from '../layout/ModeNavigation';
import SpectatorSidebar from '../sidebar/SpectatorSidebar';
import SpectateLayout from './SpectateLayout';
import { parseOverlayHud } from './overlayHud';

export default function LiveSpectatorPage({overlay = false}: {overlay?: boolean}) {
  const state = useLiveSpectator();
  const map = <SpectateLayout state={state} overlay={overlay}
    overlayHud={overlay ? parseOverlayHud(window.location.search) : undefined} />;
  if (overlay) {
    return <div data-testid="obs-realm-overlay" style={{position:'fixed',inset:0,display:'flex',overflow:'hidden',background:'#f4eddb'}}>{map}</div>;
  }
  return <BaseLayout mode="spectate" world={state.world} showLegend={false} headerContent={<ModeNavigation compact />}
    sidebar={<SpectatorSidebar world={state.world} />}>{map}</BaseLayout>;
}
