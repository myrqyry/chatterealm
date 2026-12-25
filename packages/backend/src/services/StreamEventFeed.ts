import { isStreamEvent, STREAM_EVENT_BATCH_LIMIT, streamEventLabel,
  type StreamEvent, type StreamEventFields } from '@chatterealm/shared';

export class StreamEventFeed {
  private sequence = 0;
  private pending: StreamEvent[] = [];

  public record(event: StreamEventFields): void {
    const clean = (value: string, fallback: string) => streamEventLabel(value) || fallback;
    const next = { ...event, sequence: this.sequence + 1 };
    if ('actor' in next) next.actor = clean(next.actor, 'Player');
    if ('target' in next) next.target = clean(next.target, 'Opponent');
    if ('item' in next) next.item = clean(next.item, 'Rare supply');
    if ('landmark' in next) next.landmark = clean(next.landmark, 'Landmark');
    if ('summary' in next) next.summary = clean(next.summary, 'inspired the realm');
    if (!isStreamEvent(next)) return;
    this.sequence = next.sequence;
    this.pending.push(next);
    if (this.pending.length > STREAM_EVENT_BATCH_LIMIT) this.pending.shift();
  }

  public drain(): StreamEvent[] {
    const events = this.pending;
    this.pending = [];
    return events;
  }
}
