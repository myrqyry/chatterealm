import { startChatbusLocal } from '../chatbusLocal';

test('local Chatbus only connects explicitly configured channels and owns their shutdown', async () => {
  const closes = jest.fn();
  const connect = jest.fn(() => ({close: closes}));
  const load = jest.fn(() => ({createBrowserChatSource: () => ({connect})}));
  expect(await startChatbusLocal({}, load)).toBeUndefined();
  expect(load).not.toHaveBeenCalled();
  await expect(startChatbusLocal({CHATBUS_MODULE:'/tmp/chatbus.mjs', CHATBUS_CHANNELS:'twitch:room,unknown:room'}, load)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
  const local = await startChatbusLocal({CHATBUS_MODULE:'/tmp/chatbus.mjs', CHATBUS_CHANNELS:'twitch:room,kick:room'}, load);
  expect(connect).toHaveBeenCalledTimes(2);
  expect(connect).toHaveBeenCalledWith(expect.objectContaining({platform:'twitch',channel:'room'}));
  local?.close();
  local?.close();
  expect(closes).toHaveBeenCalledTimes(2);
});
