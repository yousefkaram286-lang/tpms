import { Routes } from '@angular/router';
import { LoginComponent } from './features/auth/login.component';
import { ForgotPasswordComponent } from './features/auth/forgot-password.component';
import { ShellComponent } from './layout/shell/shell.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { ProductionComponent } from './features/production/production.component';
import { MaterialsComponent } from './features/materials/materials.component';
import { QualityComponent } from './features/quality/quality.component';
import { OutputReleaseComponent } from './features/output-release/output-release.component';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/role.guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'forgot-password', component: ForgotPasswordComponent },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent },
      { path: 'production', component: ProductionComponent },
      { path: 'output-release', component: OutputReleaseComponent },
      { path: 'materials', component: MaterialsComponent },
      { path: 'quality', component: QualityComponent },
      { path: 'profile', loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent) },
      { 
        path: 'settings', 
        loadChildren: () => import('./features/settings/settings.routes').then(m => m.SETTINGS_ROUTES),
        canActivate: [adminGuard] 
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
