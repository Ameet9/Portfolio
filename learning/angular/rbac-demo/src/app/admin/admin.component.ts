import { Component } from '@angular/core';

/** Loaded lazily: ends up in its own JS chunk, fetched only on first /admin visit. */
@Component({
  selector: 'app-admin',
  standalone: true,
  template: `
    <h2>Admin panel</h2>
    <p>Only admins ever download this code.</p>
    <ul>
      <li>Manage users</li>
      <li>View audit log</li>
    </ul>
  `,
})
export class AdminComponent {}
