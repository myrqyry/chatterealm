import { useEffect, useState } from 'react';
import type { StreamEvent } from '@chatterealm/shared';
import type { ObservedStreamEvent } from '../../services/spectatorState';

const HOLD_MS = 12_000;

function description(event: StreamEvent): string {
  switch (event.kind) {
    case 'hit': return `${event.actor} hit ${event.target} · ${event.damage} damage`;
    case 'eliminated': return `${event.actor} defeated ${event.target}`;
    case 'storm': return `${event.target} was lost to the ink`;
    case 'loot': return `${event.actor} picked up ${event.item}`;
    case 'search': return `${event.actor} finished searching ${event.landmark}`;
    case 'community': return `${event.actor} ${event.summary}`;
  }
}

export default function StreamEventTicker({ events }: { events: ObservedStreamEvent[] }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timeouts = events.map(({ receivedAt }) =>
      window.setTimeout(() => setNow(current => Math.max(current, Date.now())),
        Math.max(0, receivedAt + HOLD_MS - Date.now())));
    return () => timeouts.forEach(id => window.clearTimeout(id));
  }, [events]);

  const visible = events.filter(record => record.receivedAt + HOLD_MS > now);
  return <ol data-testid="stream-event-feed" aria-live="polite" aria-label="Live realm events"
    className="m-0 list-none p-0" style={visible.length ? {
      background: '#f5e9ce', color: '#27231f', border: '1px solid #b5a17e',
      borderRadius: '8px', boxShadow: '0 2px 6px #0003', padding: '0.4em 0.75em',
      fontSize: '0.9167em', lineHeight: 1.35, overflowWrap: 'anywhere'
    } : undefined}>
    {visible.map(({ event }) => <li key={event.sequence} style={{ paddingBlock: '0.15em' }}>
      {description(event)}
    </li>)}
  </ol>;
}
