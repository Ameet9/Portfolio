import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ContentChild, HostListener, TemplateRef, input, signal } from '@angular/core';

export interface ModalContext<T> {
  $implicit: T;
  close: () => void;
}

/**
 * The consumer passes an <ng-template>. Unlike <ng-content> (instantiated immediately and always),
 * a template is inert until we instantiate it, so closed modals cost nothing and run no child logic.
 * The template receives `data` and a `close` callback through its context (render-prop style).
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isOpen()) {
      <div class="backdrop" (click)="close()">
        <div class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="label()" (click)="$event.stopPropagation()">
          <button type="button" class="x" aria-label="Close" (click)="close()">×</button>
          <ng-container *ngTemplateOutlet="body; context: context()" />
        </div>
      </div>
    }
  `,
  styles: [`
    .backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, .45); display: grid; place-items: center; }
    .dialog { position: relative; background: #fff; border-radius: 8px; padding: 24px; min-width: 280px; max-width: 90vw; }
    .x { position: absolute; top: 6px; right: 10px; border: 0; background: none; font-size: 22px; cursor: pointer; }
  `],
})
export class ModalComponent<T = unknown> {
  readonly label = input('Dialog');
  readonly data = input<T | undefined>(undefined);
  @ContentChild(TemplateRef) body!: TemplateRef<ModalContext<T | undefined>>;

  readonly isOpen = signal(false);

  readonly context = () => ({ $implicit: this.data(), close: () => this.close() });

  open(): void {
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }
}
