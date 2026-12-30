import { ApplicationRef } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { SignalApp } from './app/apps'
import { instrument } from './app/instrument'

// Variant B: Zone.js still loaded, but state is signals and components are OnPush.
bootstrapApplication(SignalApp)
  .then((ref) => instrument(ref.injector.get(ApplicationRef), 'B: zone.js + signals + OnPush'))
  .catch(console.error)
