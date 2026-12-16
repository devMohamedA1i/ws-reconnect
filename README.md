# rt-ws-reconnect

Resilient WebSocket client wrapper with exponential backoff and jitter, heartbeat pings, and offline send queueing. Built with TypeScript for realtime sync, state machines, and presence, it runs locally in the browser and its test suite is fully testable offline.

## Problem

WebSockets drop. Production clients reconnect with backoff, queue messages while down, and heartbeat to detect half-open sockets — deterministically testable here via a fake socket factory.

## Quickstart

1. Install:

```bash
npm install
```

2. Use it:

```ts
import { ReconnectingSocket } from 'rt-ws-reconnect';

const client = new ReconnectingSocket('wss://example.test/ws', (url) => new WebSocket(url));
client.connect();
client.send('hello');
```

3. Run checks:

```bash
npm run lint && npm test && npm run build
```

## Architecture

The wrapper is transport-agnostic: any SocketLike factory works. Delays grow `min*factor^(n-1)` capped at max with ±jitter from a seeded RNG. Sends queue (bounded) while disconnected and flush in order on open; `tick(now)` emits heartbeat pings when idle past the interval.

## Usage

```ts
import { ReconnectingSocket } from 'rt-ws-reconnect';

client.send('queued while offline');
```

## License

Apache-2.0. See [LICENSE](LICENSE).
