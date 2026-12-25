import type { GameRoom } from '../models/GameRoom';
import { executeViewerAction } from './actionRegistry';
export { ROOM_ACTIONS } from './actionRegistry';

// Shared gameplay operations; only trusted server-side adapters supply identities.
export function roomParticipant(room: GameRoom, id: string, displayName: string) {
  const getPlayer = () => room.getPlayers().find(p => p.id === id);
  function state(message = '') {
    const p = getPlayer();
    const world = room.getGameState();
    return {
      accepting: true,
      phase: world.phase,
      viewers: world.players.length,
      round: world.round,
      canAct: Boolean(p?.isAlive && world.phase !== 'rebirth' && world.round?.status !== 'resolved'),
      player: p ? {
        level: p.level, health: p.stats.hp, maxHealth: p.stats.maxHp,
        class: p.class, abilityCooldowns: p.abilityCooldowns ?? [],
        position: { ...p.position }, isAlive: p.isAlive,
        wandering: room.isWandering(id),
        buildingSearch:p.buildingSearch,
        equipment: Object.values(p.equipment).filter(Boolean).map(item => ({name:item!.name})),
        inventory: p.inventory.map(item => ({ name: item.name }))
      } : null,
      message
    };
  }

  function action(command: string, avatar?: string, data?: Record<string, unknown>) {
    return state(executeViewerAction(room,id,displayName,command,avatar,data).message);
  }
  return { state, action };
}
