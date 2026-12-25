import React from 'react';
import { useGameStore } from '../../stores/gameStore';
import { useClientStateStore } from '../../stores/clientStateStore';
import MaterialButton from '../ui/MaterialButton';
import MaterialCard from '../ui/MaterialCard';
import { webSocketClient } from '../../services/webSocketClient';
import { CLASS_ABILITIES } from '@chatterealm/shared';
import { getAbilityCooldown } from '../../utils/player/AbilityUtils';

interface PlayerSidebarProps {
  className?: string;
}

const PlayerSidebar: React.FC<PlayerSidebarProps> = ({ className }) => {
  const { currentPlayer, movePlayer } = useGameStore();
  const gameMessage = useClientStateStore(state => state.gameMessage);
  const ability = currentPlayer ? CLASS_ABILITIES[currentPlayer.class] : undefined;
  const abilityCooldown = ability && currentPlayer ? getAbilityCooldown(currentPlayer, ability.id) : 0;

  return (
    <aside className={className ?? 'w-full border-l border-border p-3 space-y-3 bg-card'}>
      <MaterialCard title="Player">
        <div className="space-y-2 text-sm">
          <p><strong>Name:</strong> {currentPlayer?.displayName ?? 'Not connected'}</p>
          <p><strong>HP:</strong> {currentPlayer?.stats?.hp ?? 0}</p>
          {gameMessage ? <p role="status" className="rounded-md border border-primary/40 bg-primary/10 p-2 text-text-primary">{gameMessage}</p> : null}
        </div>
      </MaterialCard>

      <MaterialCard title="Movement">
        <div className="grid grid-cols-3 gap-2">
          <div />
          <MaterialButton disabled={!currentPlayer?.isAlive} aria-label="Move up" onClick={() => movePlayer('up')}>↑</MaterialButton>
          <div />
          <MaterialButton disabled={!currentPlayer?.isAlive} aria-label="Move left" onClick={() => movePlayer('left')}>←</MaterialButton>
          <MaterialButton disabled={!currentPlayer?.isAlive} aria-label="Move down" onClick={() => movePlayer('down')}>↓</MaterialButton>
          <MaterialButton disabled={!currentPlayer?.isAlive} aria-label="Move right" onClick={() => movePlayer('right')}>→</MaterialButton>
        </div>
      </MaterialCard>
      {currentPlayer&&<>
        <MaterialCard title="Actions">
          <p className="mb-2 text-xs text-text-secondary">
            With the map focused: <kbd>E</kbd> loot · <kbd>F</kbd> attack · <kbd>R</kbd> search/stop · <kbd>H</kbd> heal · <kbd>Space</kbd> wander
          </p>
          <div className="grid grid-cols-2 gap-2">
            {([['attack','Attack'],['loot_nearby','Loot nearby'],['search_nearby','Search landmark'],['stop_search','Stop search'],['equip_best','Equip best'],['heal','Heal'],['toggle_wander','Toggle wander'],['stop_wander','Stop wandering']] as const).map(([type,label])=><MaterialButton key={type} onClick={()=>webSocketClient.sendPlayerCommand({type})}>{label}</MaterialButton>)}
            {ability&&<MaterialButton
              disabled={!currentPlayer.isAlive || abilityCooldown > 0}
              aria-label={ability.name}
              onClick={()=>webSocketClient.sendPlayerCommand({type:'ability',data:{abilityId:ability.id}})}
            >
              {ability.name}{abilityCooldown > 0 ? ' (' + Math.ceil(abilityCooldown / 1000) + 's)' : ''}
            </MaterialButton>}
          </div>
        </MaterialCard>
        {currentPlayer.buildingSearch&&<MaterialCard title={currentPlayer.buildingSearch.buildingName}>
          <progress className="w-full" aria-label="Landmark search" value={currentPlayer.buildingSearch.found} max={currentPlayer.buildingSearch.total}/>
          <p className="text-sm">{currentPlayer.buildingSearch.found}/{currentPlayer.buildingSearch.total} supplies · {currentPlayer.buildingSearch.message}</p>
        </MaterialCard>}
        <MaterialCard title="Inventory & equipment">
          <p className="text-sm">Equipped: {Object.values(currentPlayer.equipment??{}).filter(Boolean).map(i=>i!.name).join(', ')||'None'}</p>
          <p className="text-sm mt-2">Inventory: {(currentPlayer.inventory??[]).map(i=>i.name).join(', ')||'Empty'}</p>
        </MaterialCard>
        <MaterialButton variant="outline" onClick={()=>webSocketClient.leaveGame(currentPlayer.id)}>Leave realm</MaterialButton>
      </>}
    </aside>
  );
};

export default PlayerSidebar;
