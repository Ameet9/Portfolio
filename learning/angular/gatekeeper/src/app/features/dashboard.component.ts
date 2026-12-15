import { Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Stats } from '../stats.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe],
  template: `<h2>Dashboard</h2><p>Active users: {{ stats().activeUsers }}</p><p>Revenue: {{ stats().revenueCents / 100 | currency }}</p>`,
})
export class DashboardComponent {
  readonly stats = input.required<Stats>(); // resolved data bound as an input
}
