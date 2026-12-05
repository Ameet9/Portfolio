import { Component, OnInit } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CardComponent } from './card.component';
import { ModalComponent } from './modal.component';
import { TabComponent } from './tab.component';
import { TabsComponent } from './tabs.component';

let probeInits = 0;
let eagerInits = 0;

@Component({ selector: 'app-eager', standalone: true, template: 'eager' })
class EagerComponent implements OnInit {
  ngOnInit(): void {
    eagerInits++;
  }
}

@Component({ selector: 'app-probe', standalone: true, template: 'probe' })
class ProbeComponent implements OnInit {
  ngOnInit(): void {
    probeInits++;
  }
}

@Component({
  standalone: true,
  imports: [CardComponent, TabsComponent, TabComponent, ModalComponent, ProbeComponent, EagerComponent],
  template: `
    <app-card><span card-header>H</span><p class="body">B</p></app-card>

    <app-tabs>
      <app-tab label="One"><p class="one">first</p></app-tab>
      <app-tab label="Two"><ng-template><app-probe /></ng-template></app-tab>
      <app-tab label="Eager"><app-eager /></app-tab>
      @if (showThree) { <app-tab label="Three"><p class="three">third</p></app-tab> }
    </app-tabs>

    <app-modal #m [data]="{ n: 7 }">
      <ng-template let-d let-close="close">
        <app-probe /><span class="modal-body">{{ d.n }}</span><button class="inner-close" (click)="close()">c</button>
      </ng-template>
    </app-modal>
    <button class="open" (click)="m.open()">open</button>
  `,
})
class HostComponent {
  showThree = false;
}

describe('ComponentForge', () => {
  let fixture: ComponentFixture<HostComponent>;
  const q = (css: string) => fixture.nativeElement.querySelector(css) as HTMLElement | null;
  const tabButtons = () => Array.from(fixture.nativeElement.querySelectorAll('[role=tab]')) as HTMLButtonElement[];

  beforeEach(() => {
    probeInits = 0;
    eagerInits = 0;
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('projects card content into default and named slots', () => {
    expect(q('.card__body .body')?.textContent).toBe('B');
    expect(q('.card__header span')?.textContent).toBe('H');
  });

  it('renders one tab label per <app-tab> and shows only the first panel', () => {
    expect(tabButtons().map((b) => b.textContent!.trim())).toEqual(['One', 'Two', 'Eager']);
    expect(q('.one')).not.toBeNull();
  });

  it('switching tabs swaps content and lazily instantiates <ng-template> tab content', () => {
    expect(probeInits).toBe(0);
    tabButtons()[1].click();
    fixture.detectChanges();
    expect(q('.one')).toBeNull();
    expect(probeInits).toBe(1);
    expect(tabButtons()[1].getAttribute('aria-selected')).toBe('true');
  });

  it('creates components in plain projected tab content eagerly (projection gotcha); templates are lazy', () => {
    expect(eagerInits).toBe(1); // tab never selected, yet its component exists
    expect(probeInits).toBe(0); // <ng-template> content is not created
  });

  it('supports arrow-key navigation with wraparound', () => {
    const list = fixture.debugElement.query(By.css('[role=tablist]'));
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
    Object.defineProperty(event, 'currentTarget', { value: list.nativeElement });
    list.triggerEventHandler('keydown', event);
    fixture.detectChanges();
    expect(tabButtons()[2].getAttribute('aria-selected')).toBe('true');
  });

  it('picks up tabs added dynamically', () => {
    fixture.componentInstance.showThree = true;
    fixture.detectChanges();
    expect(tabButtons().length).toBe(4);
  });

  it('does not render the modal template (or run its children) until opened', () => {
    expect(q('.modal-body')).toBeNull();
    expect(probeInits).toBe(0);
    q('.open')!.click();
    fixture.detectChanges();
    expect(q('.modal-body')?.textContent).toBe('7');
    expect(probeInits).toBe(1);
  });

  it('closes via the template context callback, the X button, and Escape', () => {
    const open = () => { q('.open')!.click(); fixture.detectChanges(); };
    open();
    q('.inner-close')!.click(); fixture.detectChanges();
    expect(q('[role=dialog]')).toBeNull();

    open();
    q('.x')!.click(); fixture.detectChanges();
    expect(q('[role=dialog]')).toBeNull();

    open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(q('[role=dialog]')).toBeNull();
  });
});
