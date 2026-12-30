import { ApplicationRef } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { PlainApp } from './app/apps'
import { instrument } from './app/instrument'

// Variant A: Zone.js loaded (angular.json polyfills), plain fields, default change detection.
bootstrapApplication(PlainApp)
  .then((ref) => instrument(ref.injector.get(ApplicationRef), 'A: zone.js + plain fields + default CD'))
  .catch(console.error)
