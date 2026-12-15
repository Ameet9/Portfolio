import { Component } from '@angular/core';
import { NormalScreenComponent, QuietScreenComponent } from './screens';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NormalScreenComponent, QuietScreenComponent],
  template: `
    <h1>PluggableLogger</h1>
    <p>Components call <code>LoggerService</code>. Which sinks run is DI configuration. Same buttons, different wiring:</p>
    <div class="cols"><app-normal-screen /><app-quiet-screen /></div>
  `,
  styles: [`:host { display: block; max-width: 900px; margin: 1rem auto; font-family: system-ui, sans-serif; }
            .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; } button { margin: 0 .3rem .3rem 0; }`],
})
export class AppComponent {}
