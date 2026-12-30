import { ApplicationRef, provideExperimentalZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { SignalApp } from './app/apps'
import { instrument } from './app/instrument'

// Variant C: no zone.js polyfill at all (angular.json polyfills is empty). Signals notify Angular directly.
// Angular 18 exposes this as `provideExperimentalZonelessChangeDetection` (renamed `provideZonelessChangeDetection` later).
bootstrapApplication(SignalApp, { providers: [provideExperimentalZonelessChangeDetection()] })
  .then((ref) => instrument(ref.injector.get(ApplicationRef), 'C: zoneless + signals + OnPush'))
  .catch(console.error)
