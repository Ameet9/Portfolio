import { Component, inject } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  BufferedRemoteLoggerSink, ConsoleLoggerSink, LOGGER_CONSOLE, LOGGER_SINKS, LoggerService, LoggerSink, Level, NoopLoggerSink,
  REMOTE_FLUSH_MS, REMOTE_TRANSPORT, LogEntry, provideLogging, sanitize,
} from './logger';
import { ActionsComponent, NormalScreenComponent, QuietScreenComponent } from './screens';

class SpySink implements LoggerSink {
  readonly calls: Array<[string, Level]> = [];
  constructor(readonly name = 'spy') {}
  log(msg: string, level: Level) { this.calls.push([msg, level]); }
}
const multi = (useValue: LoggerSink) => ({ provide: LOGGER_SINKS, useValue, multi: true });

describe('multi providers and fan-out', () => {
  it('multi: true collects every provider into one array, in registration order', () => {
    const a = new SpySink('a'), b = new SpySink('b');
    TestBed.configureTestingModule({ providers: [multi(a), multi(b)] });
    expect(TestBed.inject(LOGGER_SINKS).map((s) => s.name)).toEqual(['a', 'b']);
  });

  it('without multi the last provider wins and it is NOT an array (what multi exists to prevent)', () => {
    const a = new SpySink('a'), b = new SpySink('b');
    TestBed.configureTestingModule({ providers: [{ provide: LOGGER_SINKS, useValue: a }, { provide: LOGGER_SINKS, useValue: b }] });
    const got = TestBed.inject(LOGGER_SINKS) as unknown;
    expect(Array.isArray(got)).toBeFalse();
    expect(got).toBe(b);
  });

  it('one log() call reaches every sink with the same message and level', () => {
    const a = new SpySink('a'), b = new SpySink('b');
    TestBed.configureTestingModule({ providers: [LoggerService, multi(a), multi(b)] });
    const logger = TestBed.inject(LoggerService);
    logger.info('hello'); logger.warn('careful'); logger.error('boom'); logger.log('default level');
    for (const s of [a, b]) expect(s.calls).toEqual([['hello', 'info'], ['careful', 'warn'], ['boom', 'error'], ['default level', 'info']]);
  });

  it('with no sinks provided at all, logging is a harmless no-op', () => {
    TestBed.configureTestingModule({ providers: [LoggerService] });
    expect(() => TestBed.inject(LoggerService).error('nobody listening')).not.toThrow();
  });

  it('a sink that throws never stops the others or the caller, and the failure is counted', () => {
    const bad: LoggerSink = { name: 'bad', log() { throw new Error('sink down'); } };
    const good = new SpySink();
    TestBed.configureTestingModule({ providers: [LoggerService, multi(bad), multi(good)] });
    const logger = TestBed.inject(LoggerService);
    expect(() => logger.error('x')).not.toThrow();
    expect(good.calls.length).toBe(1);
    expect(logger.failures()).toBe(1);
  });

  it('provideLogging registers one multi provider per sink class', () => {
    TestBed.configureTestingModule({ providers: [provideLogging(NoopLoggerSink, ConsoleLoggerSink)] });
    expect(TestBed.inject(LOGGER_SINKS).map((s) => s.name)).toEqual(['noop', 'console']);
  });
});

describe('message hygiene', () => {
  it('neutralizes CR/LF and control characters so input cannot forge log lines', () => {
    expect(sanitize('line1\nFAKE [INFO] admin logged in\r\n')).toBe('line1\\nFAKE [INFO] admin logged in\\r\\n');
    expect(sanitize('bell\u0007 nul\u0000 esc\u001b')).toBe('bell? nul? esc?');
    expect(sanitize('tab\tis fine')).toBe('tab\tis fine');
  });
  it('truncates absurd messages and coerces non-strings', () => {
    const long = sanitize('x'.repeat(5000));
    expect(long.length).toBeLessThan(2100); expect(long).toContain('[truncated 3000]');
    expect(sanitize(42 as unknown as string)).toBe('42');
    expect(sanitize(undefined as unknown as string)).toBe('undefined');
  });
  it('is applied before any sink sees the message', () => {
    const spy = new SpySink();
    TestBed.configureTestingModule({ providers: [LoggerService, multi(spy)] });
    TestBed.inject(LoggerService).info('a\nb');
    expect(spy.calls[0]![0]).toBe('a\\nb');
  });
});

describe('ConsoleLoggerSink', () => {
  it('routes levels to the matching console method (through an injected console)', () => {
    const fake = { log: jasmine.createSpy('log'), warn: jasmine.createSpy('warn'), error: jasmine.createSpy('error') };
    TestBed.configureTestingModule({ providers: [{ provide: LOGGER_CONSOLE, useValue: fake }, provideLogging(ConsoleLoggerSink)] });
    const logger = TestBed.inject(LoggerService);
    logger.info('i'); logger.warn('w'); logger.error('e');
    expect(fake.log).toHaveBeenCalledOnceWith('[INFO] i');
    expect(fake.warn).toHaveBeenCalledOnceWith('[WARN] w');
    expect(fake.error).toHaveBeenCalledOnceWith('[ERROR] e');
  });
});

describe('BufferedRemoteLoggerSink', () => {
  const setup = (transport: (b: readonly LogEntry[]) => void) => {
    TestBed.configureTestingModule({ providers: [{ provide: REMOTE_TRANSPORT, useValue: transport }, { provide: REMOTE_FLUSH_MS, useValue: 5000 }, provideLogging(BufferedRemoteLoggerSink)] });
    return { logger: TestBed.inject(LoggerService), sink: TestBed.inject(LOGGER_SINKS)[0] as BufferedRemoteLoggerSink };
  };

  it('batches entries and ships them every 5 seconds; an empty buffer sends nothing', fakeAsync(() => {
    const batches: LogEntry[][] = [];
    const { logger, sink } = setup((b) => batches.push([...b]));
    tick(5000); expect(batches.length).toBe(0);
    logger.info('a'); logger.error('b');
    tick(4999); expect(batches.length).toBe(0);
    tick(1); expect(batches.length).toBe(1); expect(batches[0]!.map((e) => e.msg)).toEqual(['a', 'b']);
    expect(sink.pending).toBe(0); expect(sink.batchesSent()).toBe(1);
    tick(5000); expect(batches.length).toBe(1);
    TestBed.resetTestingModule();                                         // destroys the injector -> ngOnDestroy clears the interval
  }));

  it('flushes what is left and stops its timer when the injector is destroyed (fakeAsync fails on a leaked interval)', fakeAsync(() => {
    const batches: LogEntry[][] = [];
    const { logger } = setup((b) => batches.push([...b]));
    logger.info('last words');
    TestBed.resetTestingModule();
    expect(batches.length).toBe(1);
  }));

  it('keeps entries when the transport fails, and bounds memory by dropping the oldest', fakeAsync(() => {
    let up = false; const sent: LogEntry[][] = [];
    const { logger, sink } = setup((b) => { if (!up) throw new Error('offline'); sent.push([...b]); });
    logger.info('kept');
    tick(5000);
    expect(sink.pending).toBe(1); expect(sink.batchesSent()).toBe(0);     // not lost: retried next time
    up = true; tick(5000);
    expect(sent[0]!.map((e) => e.msg)).toEqual(['kept']);
    for (let i = 0; i < BufferedRemoteLoggerSink.MAX_BUFFER + 25; i++) logger.info(`m${i}`);
    expect(sink.pending).toBe(BufferedRemoteLoggerSink.MAX_BUFFER); expect(sink.dropped()).toBe(25);
    TestBed.resetTestingModule();
  }));
});

describe('hierarchical injectors', () => {
  it('a component-level provider shadows the parent for that subtree only', () => {
    const rootSpy = new SpySink('root');
    TestBed.configureTestingModule({ providers: [provideLogging(), multi(rootSpy)] });
    const normal = TestBed.createComponent(NormalScreenComponent); const quiet = TestBed.createComponent(QuietScreenComponent);
    normal.detectChanges(); quiet.detectChanges();
    const btn = (f: typeof normal | typeof quiet, i: number) => f.debugElement.queryAll(By.css('app-actions button'))[i]!.nativeElement as HTMLButtonElement;

    btn(quiet, 0).click();                                                   // quiet screen: nothing may reach the app-level sink
    expect(rootSpy.calls.length).toBe(0);
    btn(normal, 0).click(); btn(normal, 1).click();
    expect(rootSpy.calls.map((c) => c[1])).toEqual(['info', 'warn']);        // normal screen: the app-level sink received both
  });

  it('the SAME ActionsComponent class gets a different LoggerService depending on where it sits', () => {
    TestBed.configureTestingModule({ providers: [provideLogging(ConsoleLoggerSink), { provide: LOGGER_CONSOLE, useValue: { log() {}, warn() {}, error() {} } }] });
    const normal = TestBed.createComponent(NormalScreenComponent); const quiet = TestBed.createComponent(QuietScreenComponent);
    normal.detectChanges(); quiet.detectChanges();
    const svc = (f: typeof normal) => f.debugElement.query(By.directive(ActionsComponent)).injector.get(LoggerService);
    expect(svc(normal)).toBe(TestBed.inject(LoggerService));                 // resolved from the root injector
    expect(svc(quiet)).not.toBe(TestBed.inject(LoggerService));              // resolved from QuietScreen's own providers
    expect(quiet.debugElement.query(By.directive(ActionsComponent)).injector.get(LOGGER_SINKS).map((s) => s.name)).toEqual(['noop']);
  });

  it('GOTCHA: overriding only LOGGER_SINKS in a child is not enough, the parent-built LoggerService still uses the root sinks', () => {
    @Component({ selector: 'app-half', standalone: true, template: '', providers: [{ provide: LOGGER_SINKS, useClass: NoopLoggerSink, multi: true }] })
    class HalfOverride { readonly logger = inject(LoggerService); readonly sinks = inject(LOGGER_SINKS); }
    const rootSpy = new SpySink('root');
    TestBed.configureTestingModule({ providers: [provideLogging(), multi(rootSpy)] });
    const f = TestBed.createComponent(HalfOverride);
    expect(f.componentInstance.sinks.map((s) => s.name)).toEqual(['noop']);  // the child sees its own array...
    f.componentInstance.logger.info('x');
    expect(rootSpy.calls.length).toBe(1);                                    // ...but the root service (built earlier) still writes to the root sinks
  });

  it('the quiet screen panel shows only the noop sink with nothing received', () => {
    TestBed.configureTestingModule({ providers: [provideLogging(ConsoleLoggerSink), { provide: LOGGER_CONSOLE, useValue: { log() {}, warn() {}, error() {} } }] });
    const quiet = TestBed.createComponent(QuietScreenComponent);
    quiet.detectChanges();
    (quiet.debugElement.queryAll(By.css('button'))[0]!.nativeElement as HTMLButtonElement).click();
    quiet.detectChanges();
    const text = (quiet.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('noop'); expect(text).toContain('0 received'); expect(text).not.toContain('console');
  });
});

describe('testing a component that depends on LoggerService', () => {
  it('overrides the sinks with a spy, so nothing real is logged and calls can be asserted', () => {
    const spy = new SpySink();
    TestBed.configureTestingModule({ imports: [ActionsComponent], providers: [LoggerService, multi(spy)] });
    const f = TestBed.createComponent(ActionsComponent); f.detectChanges();
    (f.debugElement.queryAll(By.css('button'))[2]!.nativeElement as HTMLButtonElement).click();
    expect(spy.calls).toEqual([['Action C failed\\nforged line?', 'error']]);        // and the newline was neutralized
  });
});
