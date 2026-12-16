import { describe, expect, it } from 'vitest';
import { ReconnectingSocket } from '../src/wsReconnect';
import type { SocketLike } from '../src/wsReconnect';

class FakeSocket implements SocketLike {
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;
  send(data: string): void { this.sent.push(data); }
  close(): void { this.closed = true; }
  open(): void { this.onopen?.(); }
}

describe('reconnecting socket', () => {
  it('queues offline sends and flushes on open', () => {
    let socket!: FakeSocket;
    const client = new ReconnectingSocket('wss://example.test/ws', () => {
      socket = new FakeSocket();
      return socket;
    });
    client.connect(0);
    expect(client.send('early')).toBe(true);
    expect(client.queued()).toBe(1);
    socket.open();
    expect(socket.sent).toEqual(['early']);
    expect(client.isConnected()).toBe(true);
  });

  it('backs off exponentially within jitter bounds', () => {
    const client = new ReconnectingSocket('wss://x', () => new FakeSocket(), {
      minDelayMs: 100, maxDelayMs: 1000, factor: 2, jitter: 0.2,
    });
    const first = client.backoffDelay(1);
    const later = client.backoffDelay(6);
    expect(first).toBeGreaterThanOrEqual(90);
    expect(first).toBeLessThanOrEqual(110);
    expect(later).toBeLessThanOrEqual(1000);
    expect(later).toBeGreaterThanOrEqual(900);
  });

  it('heartbeats when idle and refuses overflow queue', () => {
    let socket!: FakeSocket;
    const client = new ReconnectingSocket('wss://x', () => {
      socket = new FakeSocket();
      return socket;
    }, { heartbeatMs: 1000, maxQueue: 1 });
    client.connect(0);
    socket.open();
    expect(client.tick(500)).toBe(false);
    expect(client.tick(1500)).toBe(true);
    expect(socket.sent).toContain('ping');
    client.close();
    expect(client.send('a')).toBe(true);
    expect(client.send('b')).toBe(false);
  });
});
