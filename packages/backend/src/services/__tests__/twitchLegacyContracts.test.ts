import { Server } from 'socket.io';
import { GameStateManager } from '../gameStateManager';
import ContentModerationService from '../contentModerationService';
import { TwitchService } from '../twitchService';

const message = {
  username: 'fixture', displayName: 'Fixture', timestamp: 0,
  isSubscriber: false, isModerator: false, isBroadcaster: false,
  history: [],
};

describe('legacy Twitch adapter without external connections', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not charge or require a fictitious channel-points balance', async () => {
    const game = await GameStateManager.create({ options: { generateNPCs: false, worldType: 'test' } });
    const io = new Server();
    const emit = jest.spyOn(io, 'emit');
    const service = new TwitchService(io, 'unused', 'unused', 'unused', game);
    await service.processChatMessage({ ...message, message: '!spawn knight', channelPoints: 0 });
    expect(game.getGameWorld().players.some(player => player.id === 'fixture')).toBe(true);
    expect(emit).toHaveBeenCalledWith('chat_message', expect.objectContaining({
      message: expect.stringContaining('spawned as a knight'),
    }));
  });

  it('keeps a ban recommendation out of the feed without claiming to ban on Twitch', async () => {
    const game = await GameStateManager.create({ options: { generateNPCs: false, worldType: 'test' } });
    const io = new Server();
    const emit = jest.spyOn(io, 'emit');
    jest.spyOn(ContentModerationService, 'moderateMessage').mockResolvedValue({
      isViolation: true, severity: 'high', categories: ['none'],
      explanation: 'Unit test recommendation', suggestedAction: 'ban',
    });
    const service = new TwitchService(io, 'unused', 'unused', 'unused', game);
    await service.processChatMessage({ ...message, message: 'Unit test only' });
    expect(emit).not.toHaveBeenCalled();
  });
});
