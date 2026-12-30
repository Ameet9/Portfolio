import { inject } from '@angular/core'
import { CanActivateFn, Router, Routes } from '@angular/router'
import { StepNo } from './wizard.model'
import { WizardStateService } from './wizard-state.service'

/** Route guard factory: you may enter `step` only if every step before it is valid; otherwise you are sent to the first incomplete one. */
export const stepGuard = (step: StepNo): CanActivateFn => () => {
  const wiz = inject(WizardStateService)
  const router = inject(Router)
  const allowed = wiz.firstIncompleteStep()
  return step <= allowed ? true : router.createUrlTree(['/step', allowed])
}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'step/1' },
  { path: 'step/1', canActivate: [stepGuard(1)], loadComponent: () => import('./personal.component').then((m) => m.PersonalComponent) },
  { path: 'step/2', canActivate: [stepGuard(2)], loadComponent: () => import('./experience.component').then((m) => m.ExperienceComponent) },
  { path: 'step/3', canActivate: [stepGuard(3)], loadComponent: () => import('./review.component').then((m) => m.ReviewComponent) },
  { path: '**', redirectTo: 'step/1' },
]
