import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CardComponent } from './card.component';
import { ModalComponent } from './modal.component';
import { TabComponent } from './tab.component';
import { TabsComponent } from './tabs.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CardComponent, TabsComponent, TabComponent, ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main style="max-width: 640px; margin: 32px auto; font-family: system-ui, sans-serif">
      <h1>ComponentForge</h1>

      <app-card>
        <strong card-header>Card</strong>
        <p>Single-slot projection: the card supplies the chrome, I supply this markup.</p>
        <button card-footer type="button" (click)="confirm.open()">Open modal</button>
      </app-card>

      <h2>Tabs</h2>
      <app-tabs>
        <app-tab label="Overview"><p>Only the active tab's content is instantiated.</p></app-tab>
        <app-tab label="Details"><p>Switch with click or arrow keys / Home / End.</p></app-tab>
        <app-tab label="Settings"><p>Tabs hold no state; the parent does.</p></app-tab>
      </app-tabs>

      <app-modal #confirm label="Confirm action" [data]="{ name: 'ComponentForge' }">
        <ng-template let-item let-close="close">
          <h3>Delete {{ item.name }}?</h3>
          <p>This template was not rendered until the modal opened.</p>
          <button type="button" (click)="close()">Cancel</button>
        </ng-template>
      </app-modal>
    </main>
  `,
})
export class AppComponent {}
