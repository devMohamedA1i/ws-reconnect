export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;

export interface ReconnectOptions {
  minDelayMs?: number;
  maxDelayMs?: number;
  factor?: number;
  jitter?: number;
  heartbeatMs?: number;
  maxQueue?: number;
  random?: () => number;
}

function mulberry(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ReconnectingSocket {
  private socket: SocketLike | null = null;
  private queue: string[] = [];
  private attempt = 0;
  private intentionalClose = false;
  private connected = false;
  private lastActivity = 0;
  private rng: () => number;

  constructor(
    private url: string,
    private factory: SocketFactory,
    private options: ReconnectOptions = {},
  ) {
    this.rng = options.random ?? mulberry(42);
  }

  backoffDelay(attempt: number): number {
    const min = this.options.minDelayMs ?? 250;
    const max = this.options.maxDelayMs ?? 10000;
    const factor = this.options.factor ?? 2;
    const jitter = this.options.jitter ?? 0.2;
    const base = Math.min(max, min * factor ** Math.max(0, attempt - 1));
    const spread = base * jitter;
    return Math.round(base - spread / 2 + this.rng() * spread);
  }

  connect(now = Date.now()): void {
    this.intentionalClose = false;
    const socket = this.factory(this.url);
    this.socket = socket;
    socket.onopen = () => {
      this.connected = true;
      this.attempt = 0;
      this.lastActivity = now;
      const pending = this.queue.splice(0);
      for (const message of pending) socket.send(message);
    };
    socket.onmessage = () => {
      this.lastActivity = Date.now();
    };
    socket.onclose = () => {
      this.connected = false;
    };
    socket.onerror = () => {
      this.connected = false;
    };
  }

  send(data: string): boolean {
    if (this.connected && this.socket) {
      this.socket.send(data);
      this.lastActivity = Date.now();
      return true;
    }
    const maxQueue = this.options.maxQueue ?? 100;
    if (this.queue.length >= maxQueue) return false;
    this.queue.push(data);
    return true;
  }

  tick(now: number): boolean {
    const heartbeat = this.options.heartbeatMs ?? 15000;
    if (this.connected && this.socket && now - this.lastActivity >= heartbeat) {
      this.socket.send('ping');
      this.lastActivity = now;
      return true;
    }
    return false;
  }

  nextReconnectDelay(): number {
    this.attempt += 1;
    return this.backoffDelay(this.attempt);
  }

  close(): void {
    this.intentionalClose = true;
    this.connected = false;
    this.socket?.close();
    this.socket = null;
  }

  isConnected(): boolean {
    return this.connected;
  }

  queued(): number {
    return this.queue.length;
  }
}

export function seededRandom(seed: number): () => number {
  return mulberry(seed);
}
