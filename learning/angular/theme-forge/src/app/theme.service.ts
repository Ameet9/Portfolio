import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, OnDestroy, Renderer2, RendererFactory2, inject } from '@angular/core'
import { BehaviorSubject, Observable, distinctUntilChanged, map } from 'rxjs'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'
export const STORAGE_KEY = 'theme-mode'
export const MODES: readonly ThemeMode[] = ['light', 'dark', 'system']

export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const THEME_STORAGE = new InjectionToken<KeyValueStore | null>('THEME_STORAGE', {
  providedIn: 'root',
  factory: () => { try { return window.localStorage } catch { return null } },   // access itself can throw (blocked cookies)
})
export const MATCH_MEDIA = new InjectionToken<(q: string) => MediaQueryList>('MATCH_MEDIA', {
  providedIn: 'root',
  factory: () => (q: string) => window.matchMedia(q),
})

export const isMode = (v: unknown): v is ThemeMode => typeof v === 'string' && (MODES as readonly string[]).includes(v)
/** Pure rule shared with the inline pre-bootstrap script in index.html. */
export const resolveTheme = (mode: ThemeMode, prefersDark: boolean): ResolvedTheme =>
  mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode
export const nextMode = (m: ThemeMode): ThemeMode => MODES[(MODES.indexOf(m) + 1) % MODES.length]

@Injectable({ providedIn: 'root' })
export class ThemeService implements OnDestroy {
  private readonly doc = inject(DOCUMENT)
  private readonly store = inject(THEME_STORAGE)
  private readonly renderer: Renderer2 = inject(RendererFactory2).createRenderer(null, null)
  private readonly mql: MediaQueryList
  private readonly onSystemChange = () => this.apply()
  private readonly modeSubject: BehaviorSubject<ThemeMode>

  /** Current user choice (replays the latest value to new subscribers). */
  readonly mode$: Observable<ThemeMode>
  /** What is actually shown: 'system' resolved through prefers-color-scheme. */
  readonly resolved$: Observable<ResolvedTheme>
  private readonly resolvedSubject: BehaviorSubject<ResolvedTheme>

  constructor() {
    this.mql = inject(MATCH_MEDIA)('(prefers-color-scheme: dark)')
    this.modeSubject = new BehaviorSubject<ThemeMode>(this.read())
    this.resolvedSubject = new BehaviorSubject<ResolvedTheme>(this.resolveNow())
    this.mode$ = this.modeSubject.asObservable()
    this.resolved$ = this.resolvedSubject.pipe(distinctUntilChanged())
    this.mql.addEventListener('change', this.onSystemChange)
    this.apply()
  }

  get mode(): ThemeMode { return this.modeSubject.value }
  get resolved(): ResolvedTheme { return this.resolvedSubject.value }

  set(mode: ThemeMode): void {
    if (!isMode(mode)) return                           // ignore garbage from untyped callers
    this.modeSubject.next(mode)
    try { this.store?.setItem(STORAGE_KEY, mode) } catch { /* quota / private mode: keep working, just not persisted */ }
    this.apply()
  }

  cycle(): void { this.set(nextMode(this.mode)) }

  ngOnDestroy(): void { this.mql.removeEventListener('change', this.onSystemChange) }

  private read(): ThemeMode {
    try {
      const v = this.store?.getItem(STORAGE_KEY)
      return isMode(v) ? v : 'system'                   // missing or tampered value -> follow the OS
    } catch { return 'system' }
  }

  private resolveNow(): ResolvedTheme { return resolveTheme(this.mode, this.mql.matches) }

  private apply(): void {
    const theme = this.resolveNow()
    const root = this.doc.documentElement
    this.renderer.setAttribute(root, 'data-theme', theme)
    this.renderer.setStyle(root, 'color-scheme', theme)   // native form controls and scrollbars follow too
    this.resolvedSubject.next(theme)
  }
}
