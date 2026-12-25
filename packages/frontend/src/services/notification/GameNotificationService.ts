import { notificationQueue } from './NotificationQueue';
import { GameWorld, Player, Item, ItemRarity } from '@chatterealm/shared';

export class GameNotificationService {
  private lastKnownState: Map<string, any> = new Map();

  constructor(private readonly onHeal?: (playerId: string) => void) {}

  processGameStateUpdate(gameWorld: GameWorld, localPlayer: Player | null): void {
    if (!gameWorld || !localPlayer) return;
    const activeKeys = new Set<string>();

    // Check for player deaths
    gameWorld.players.forEach(player => {
      const aliveKey = `player-${player.id}-alive`;
      activeKeys.add(aliveKey);
      const wasAlive = this.lastKnownState.get(aliveKey) ?? true;
      if (wasAlive && !player.isAlive) {
        this.notifyPlayerDeath(player);
      }
      this.lastKnownState.set(aliveKey, player.isAlive);

      // Check for level ups for the local player
      if (player.id === localPlayer.id) {
        const levelKey = `player-${player.id}-level`;
        activeKeys.add(levelKey);
        const lastLevel = this.lastKnownState.get(levelKey) ?? player.level;
        if (player.level > lastLevel) {
          this.notifyLevelUp(player, lastLevel, player.level);
        }
        this.lastKnownState.set(levelKey, player.level);

        const healthKey = `player-${player.id}-low-health`;
        activeKeys.add(healthKey);
        const low = player.isAlive && player.stats?.maxHp > 0 &&
          player.stats.hp > 0 && player.stats.hp / player.stats.maxHp <= 0.3;
        const heal = this.onHeal;
        if (low && heal && !this.lastKnownState.get(healthKey)) {
          notificationQueue.addNotification({
            title: 'Low Health',
            message: 'Use a healing item if you have one.',
            type: 'warning',
            duration: 4000,
            actions: [{ label: 'Heal', action: () => heal(player.id), style: 'primary' }],
          });
        }
        this.lastKnownState.set(healthKey, low);

      }
    });

    // Check for rare item spawns
    gameWorld.items.forEach(item => {
      const itemKey = `item-${item.id}`;
      activeKeys.add(itemKey);
      const wasKnown = this.lastKnownState.get(itemKey);
      if (!wasKnown && !item.isHidden && item.canBeLooted && (item.rarity === ItemRarity.LEGENDARY || item.rarity === ItemRarity.EPIC)) {
        this.notifyRareItem(item, item.rarity);
      }
      this.lastKnownState.set(itemKey, true);
    });

    // Do not retain tracking entries for entities that left the world.
    for (const key of this.lastKnownState.keys()) {
      if (!activeKeys.has(key)) this.lastKnownState.delete(key);
    }
  }

  private notifyPlayerDeath(player: Player): void {
    notificationQueue.addNotification({
      title: 'Player Fallen',
      message: `${player.displayName} has been defeated!`,
      type: 'warning',
      icon: '💀',
      duration: 4000
    });
  }

  private notifyLevelUp(player: Player, oldLevel: number, newLevel: number): void {
    notificationQueue.addNotification({
      title: 'Level Up!',
      message: `You reached level ${newLevel}!`,
      type: 'success',
      icon: '⬆️',
      duration: 5000,
      actions: [
        {
          label: 'View Stats',
          action: () => {
            window.dispatchEvent(new CustomEvent('show-player-stats', { detail: player }));
          },
          style: 'primary'
        }
      ]
    });
  }

  private notifyRareItem(item: Item, rarity: string): void {
    notificationQueue.addNotification({
      title: 'Rare Item Appeared!',
      message: `A ${rarity} ${item.name} has spawned!`,
      type: 'info',
      icon: '✨',
      duration: 6000
    });
  }
}
