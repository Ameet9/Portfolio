import { InjectionToken, Injectable, OnDestroy, Provider, Type, inject, signal } from '@angular/core';

export type Level = 'info' | 'warn' | 'error';
export interface LogEntry { readonly msg: string; readonly level: Level; readonly at: number }

/** The contract components depend on. An interface has no runtime existence, which is why we need a token below. */
export interface LoggerSink {
  readonly name: string;
  log(msg: string, level: Level): void;
}

/**
 * The runtime handle Angular's injector looks providers up by. `multi: true` providers for this token are collected
 * into ONE array (the same mechanism behind HTTP_INTERCEPTORS and NG_VALIDATORS); without it the last provider wins.
 */
export const LOGGER_SINKS = new InjectionToken<LoggerSink[]>('LOGGER_SINKS');

/** Where the console sink writes. A token (not the global) so tests can inject a fake. */
export const LOGGER_CONSOLE = new InjectionToken<Pick<Console, 'log' | 'warn' | 'error'>>('LOGGER_CONSOLE', {
  providedIn: 'root', factory: () => console,
});
/** How the remote sink "sends" a batch. Default is a stand-in; swap it for an HttpClient call in a real app. */
export type RemoteTransport = (batch: readonly LogEntry[]) => void;
export const REMOTE_TRANSPORT = new InjectionToken<RemoteTransport>('REMOTE_TRANSPORT', { providedIn: 'root', factory: () => () => {} });
export const REMOTE_FLUSH_MS = new InjectionToken<number>('REMOTE_FLUSH_MS', { providedIn: 'root', factory: () => 5000 });

const KEEP = 100;                       // entries each sink remembers for the live panel

/** Common behaviour: remembers what it received (as a signal, for the UI). */
abstract class RecordingSink implements LoggerSink {
  abstract readonly name: string;
  readonly entries = signal<readonly LogEntry[]>([]);
  protected record(msg: string, level: Level): LogEntry {
    const entry = { msg, level, at: Date.now() };
    this.entries.update((e) => [...e.slice(-(KEEP - 1)), entry]);
    return entry;
  }
  abstract log(msg: string, level: Level): void;
}

@Injectable()
export class ConsoleLoggerSink extends RecordingSink {
  readonly name = 'console';
  private readonly out = inject(LOGGER_CONSOLE);
  log(msg: string, level: Level): void {
    this.record(msg, level);
    const line = `[${level.toUpperCase()}] ${msg}`;
    (level === 'error' ? this.out.error : level === 'warn' ? this.out.warn : this.out.log).call(this.out, line);
  }
}

/** Buffers entries and ships them in batches on a timer, like a real analytics/log client. */
@Injectable()
export class BufferedRemoteLoggerSink extends RecordingSink implements OnDestroy {
  readonly name = 'remote (batched)';
  static readonly MAX_BUFFER = 1000;
  readonly batchesSent = signal(0);
  readonly dropped = signal(0);
  private buffer: LogEntry[] = [];
  private readonly send = inject(REMOTE_TRANSPORT);
  private readonly timer = setInterval(() => this.flush(), inject(REMOTE_FLUSH_MS));

  get pending(): number { return this.buffer.length; }

  log(msg: string, level: Level): void {
    const entry = this.record(msg, level);
    if (this.buffer.length >= BufferedRemoteLoggerSink.MAX_BUFFER) {   // bounded memory: if the backend is down, drop the oldest
      this.buffer.shift();
      this.dropped.update((n) => n + 1);
    }
    this.buffer.push(entry);
  }

  flush(): void {
    if (this.buffer.length === 0) return;
    const batch = this.buffer;
    this.buffer = [];
    try { this.send(batch); this.batchesSent.update((n) => n + 1); }
    catch { this.buffer = [...batch, ...this.buffer].slice(-BufferedRemoteLoggerSink.MAX_BUFFER); }   // keep them for the next attempt
  }

  ngOnDestroy(): void {             // without this the interval keeps running (and holding the sink) after the injector is destroyed
    clearInterval(this.timer);
    this.flush();
  }
}

@Injectable()
export class NoopLoggerSink implements LoggerSink {
  readonly name = 'noop';
  readonly entries = signal<readonly LogEntry[]>([]);
  log(): void { /* intentionally nothing */ }
}

const MAX_MESSAGE = 2000;

@Injectable()
export class LoggerService {
  private readonly sinks = inject(LOGGER_SINKS, { optional: true }) ?? [];
  readonly failures = signal(0);

  info(msg: string): void { this.log(msg, 'info'); }
  warn(msg: string): void { this.log(msg, 'warn'); }
  error(msg: string): void { this.log(msg, 'error'); }

  /** One call, many destinations. Which destinations is configuration, not code. */
  log(msg: string, level: Level = 'info'): void {
    const clean = sanitize(msg);
    for (const sink of this.sinks) {
      try { sink.log(clean, level); }
      catch { this.failures.update((n) => n + 1); }      // a broken sink must never break the others or the caller
    }
  }
}

/** Neutralize CR/LF and other control characters (so user input can't forge extra log lines) and bound the length. */
export function sanitize(msg: unknown): string {
  const s = typeof msg === 'string' ? msg : String(msg);
  const clean = s.replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '?');
  return clean.length > MAX_MESSAGE ? `${clean.slice(0, MAX_MESSAGE)}...[truncated ${clean.length - MAX_MESSAGE}]` : clean;
}

/** Register sinks: provideLogging(ConsoleLoggerSink, BufferedRemoteLoggerSink). Each becomes one `multi` provider. */
export function provideLogging(...sinks: Type<LoggerSink>[]): Provider[] {
  return [LoggerService, ...sinks.map((useClass) => ({ provide: LOGGER_SINKS, useClass, multi: true }))];
}
