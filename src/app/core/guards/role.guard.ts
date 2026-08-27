// ============================================================
// TPMS — Role Guard (admin-only routes)
// ============================================================
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = (_route, _state) => {
  const auth   = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  if (auth.hasRole('Admin')) {
    return true;
  }

  // Non-admin user → redirect to dashboard
  return router.createUrlTree(['/dashboard']);
};
