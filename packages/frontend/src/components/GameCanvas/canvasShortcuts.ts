import type { PlayerCommand } from '../../services/webSocketClient';

type Direction = 'up' | 'down' | 'left' | 'right';
type Shortcut = { direction: Direction } | { command: PlayerCommand['type'] };
type MapKey = Pick<KeyboardEvent,'key'|'altKey'|'ctrlKey'|'metaKey'|'isComposing'>;

export function getCanvasShortcut(event: MapKey, searching: boolean): Shortcut | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  switch (event.key.toLowerCase()) {
    case 'arrowup': case 'w': return { direction: 'up' };
    case 'arrowdown': case 's': return { direction: 'down' };
    case 'arrowleft': case 'a': return { direction: 'left' };
    case 'arrowright': case 'd': return { direction: 'right' };
    case 'e': return { command: 'loot_nearby' };
    case 'f': return { command: 'attack' };
    case 'r': return { command: searching ? 'stop_search' : 'search_nearby' };
    case 'h': return { command: 'heal' };
    case ' ': return { command: 'toggle_wander' };
  }
}
