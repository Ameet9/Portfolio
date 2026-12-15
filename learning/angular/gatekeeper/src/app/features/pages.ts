import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ standalone: true, imports: [RouterLink], template: `<h2>Access denied</h2><p>Your role cannot open this page.</p><a routerLink="/dashboard">Back</a>` })
export class DeniedComponent {}

@Component({ standalone: true, imports: [RouterLink], template: `<h2>Something went wrong</h2><p>Data could not be loaded.</p><a routerLink="/dashboard">Retry</a>` })
export class ErrorComponent {}

@Component({ standalone: true, imports: [RouterLink], template: `<h2>404</h2><p>Nothing here.</p><a routerLink="/dashboard">Home</a>` })
export class NotFoundComponent {}
