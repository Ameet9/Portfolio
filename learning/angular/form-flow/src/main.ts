import { bootstrapApplication } from '@angular/platform-browser'
import { provideRouter, withHashLocation } from '@angular/router'
import { AppComponent } from './app/app.component'
import { routes } from './app/routes'

// Hash routing keeps the demo working on any static host without server-side rewrite rules.
bootstrapApplication(AppComponent, { providers: [provideRouter(routes, withHashLocation())] }).catch((e) => console.error(e))
