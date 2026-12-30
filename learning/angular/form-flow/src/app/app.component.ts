import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core'
import { RouterOutlet } from '@angular/router'
import { WizardStateService } from './wizard-state.service'

@Component({
  selector: 'app-root', standalone: true, imports: [RouterOutlet], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host{display:block;max-width:34rem;margin:2rem auto;font-family:system-ui,sans-serif} label{display:block;margin:.6rem 0} input,textarea{display:block;width:100%;padding:.4rem;box-sizing:border-box} button{margin:.5rem .5rem 0 0;padding:.4rem .9rem} [role=alert]{color:#b00020}`],
  template: `<h1>FormFlow</h1><router-outlet />`,
})
export class AppComponent {
  private readonly wiz = inject(WizardStateService)
  /** Fires only in OTHER tabs when localStorage changes: keeps two open tabs on the same draft (last write wins). */
  @HostListener('window:storage', ['$event']) onStorage(e: StorageEvent): void { this.wiz.adoptFromStorageEvent(e) }
}
