import { ChangeDetectionStrategy, Component, ContentChild, TemplateRef, ViewChild, input } from '@angular/core';

/**
 * A tab holds NO active state; the parent <app-tabs> decides which tab to render.
 *
 * Two ways to supply content:
 * - Plain projected markup: only DOM *attachment* is deferred. Components declared in it are still
 *   CREATED up front, because projected nodes belong to the consumer's view, which instantiates them
 *   whether or not <ng-content> is rendered.
 * - An `<ng-template>` child: truly lazy. Nothing inside it exists until the tab is selected.
 */
@Component({
  selector: 'app-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-template><ng-content /></ng-template>`,
})
export class TabComponent {
  readonly label = input.required<string>();
  /** Optional consumer-supplied template for lazy content. */
  @ContentChild(TemplateRef) lazyContent?: TemplateRef<unknown>;
  /** static: true so the parent can read it during its own content init. */
  @ViewChild(TemplateRef, { static: true }) private readonly projected!: TemplateRef<unknown>;

  /** What the parent should render for this tab. */
  get content(): TemplateRef<unknown> {
    return this.lazyContent ?? this.projected;
  }
}
