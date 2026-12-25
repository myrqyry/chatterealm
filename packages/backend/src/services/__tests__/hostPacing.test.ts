import { GAME_CONFIG } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

test('host early start only advances the requested active exploration round once', async () => {
  const room = await GameRoom.create('host-pacing');
  const world = room.getGameState();
  const currentRound = world.round?.number ?? 1;
  expect(room.startCataclysmEarly(currentRound).success).toBe(false);
  const scout = createMockPlayer('host-scout', 'Scout', { x: 5, y: 5 });
  room.addPlayer(scout);
  const grid = world.grid;
  const lastReset = world.lastResetTime;
  expect(room.startCataclysmEarly(currentRound + 1).success).toBe(false);
  expect(world.phase).toBe('exploration');

  expect(room.startCataclysmEarly(currentRound).success).toBe(true);
  expect(world.phase).toBe('cataclysm');
  expect(world.round).toMatchObject({ number: currentRound, status: 'active', entrantCount: 1 });
  expect(world.grid).toBe(grid);
  expect(world.players[0]).toBe(scout);
  expect(world.lastResetTime).toBe(lastReset);
  const deadline = world.cataclysmCircle.nextShrinkTime;
  expect(deadline).toBeGreaterThanOrEqual(lastReset + GAME_CONFIG.cataclysmDuration);
  expect(room.startCataclysmEarly(currentRound).success).toBe(false);
  expect(world.cataclysmCircle.nextShrinkTime).toBe(deadline);
});
