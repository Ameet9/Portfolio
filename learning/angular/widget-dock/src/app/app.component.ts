import { ChangeDetectionStrategy, Component, ViewChild } from '@angular/core'
import { DockComponent } from './dock.component'
import { REGISTRY } from './registry'

@Component({
  selector: 'app-root', standalone: true, imports: [DockComponent], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>WidgetDock</h1>
    @for (t of types; track t) { <button (click)="add(t)">+ {{ REGISTRY[t].title }}</button> }
    <wd-dock />`,
})
export class AppComponent {
  readonly REGISTRY = REGISTRY
  readonly types = Object.keys(REGISTRY)
  @ViewChild(DockComponent, { static: true }) dock!: DockComponent
  ngOnInit() { this.dock.restore() }
  add(t: string) { this.dock.add(t) }
}
