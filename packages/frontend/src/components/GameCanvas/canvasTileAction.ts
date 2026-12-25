import { GAME_CONFIG, type GameWorld, type Item, type Player, type Position } from '@chatterealm/shared';

type CanvasTileAction = { type: 'attack' | 'search'; id: string } |
  { type: 'item'; item: Item } | { type: 'move' };

type ClickWorld = Pick<GameWorld,'players'|'npcs'|'items'|'buildings'>;
type ClickPlayer = Pick<Player,'id'|'position'>;

function distanceToFootprint(position: Position, origin: Position, width: number, height: number) {
  return Math.max(0, origin.x - position.x, position.x - (origin.x + width - 1),
    origin.y - position.y, position.y - (origin.y + height - 1));
}

export function getCanvasTileAction(world: ClickWorld, player: ClickPlayer, tile: Position): CanvasTileAction {
  const atTile = (pos: Position) => pos.x === tile.x && pos.y === tile.y;
  const enemy = [...world.players, ...world.npcs].find(p => p.id !== player.id && p.isAlive && atTile(p.position));
  if (enemy) return { type: 'attack', id: enemy.id };

  const items = world.items.filter(item => item.position && atTile(item.position));
  const reachable = distanceToFootprint(player.position, tile, 1, 1) <= GAME_CONFIG.lootInteractionRadius;
  const loot = reachable && items.find(item => !item.isHidden && item.canBeLooted && item.revealProgress >= 1);
  if (loot) return { type: 'item', item: loot };

  const landmark = world.buildings.find(building => {
    const {position, size} = building;
    return distanceToFootprint(tile, position, size.width, size.height) === 0 &&
      distanceToFootprint(player.position, position, size.width, size.height) <= GAME_CONFIG.lootInteractionRadius;
  });
  if (landmark) return { type: 'search', id: landmark.id };
  if (items[0]) return { type: 'item', item: items[0] };
  return { type: 'move' };
}
