import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Single-slot projection (default `<ng-content>`) plus two optional named slots.
 * The card owns the chrome (border, padding, spacing); the consumer owns the content.
 */
@Component({
  selector: 'app-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <header class="card__header"><ng-content select="[card-header]" /></header>
      <div class="card__body"><ng-content /></div>
      <footer class="card__footer"><ng-content select="[card-footer]" /></footer>
    </div>
  `,
  styles: [`
    .card { border: 1px solid #d0d5dd; border-radius: 8px; background: #fff; overflow: hidden; }
    .card__header, .card__footer { padding: 8px 16px; background: #f9fafb; }
    .card__header:empty, .card__footer:empty { display: none; }
    .card__body { padding: 16px; }
  `],
})
export class CardComponent {}
