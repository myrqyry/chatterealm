import type { CompactPlayer, GameStateDelta } from '@chatterealm/shared';

const MINIMUM_COMPACT_AVATAR_CHARS = 1024;

/** Tracks only the last authoritative roster, with no endpoint or accumulated asset cache. */
export class PlayerAvatarDeltas {
  private avatars = new Map<string, string>();

  compact(deltas: GameStateDelta[]): GameStateDelta[] {
    let result = deltas;
    deltas.forEach((delta, index) => {
      if (delta.type !== 'players' || delta.compact) return;
      const previous = this.avatars;
      this.avatars = new Map(delta.data.map(({id, avatar}) => [id, avatar]));
      let omitted = false;
      const players: CompactPlayer[] = delta.data.map(player => {
        if (typeof player.avatar !== 'string' || player.avatar.length < MINIMUM_COMPACT_AVATAR_CHARS || previous.get(player.id) !== player.avatar) {
          return player;
        }
        omitted = true;
        const {avatar: _avatar, ...rest} = player;
        return rest;
      });
      if (omitted) {
        if (result === deltas) result = deltas.slice();
        result[index] = {type: 'players', compact: true, data: players};
      }
    });
    return result;
  }
}
