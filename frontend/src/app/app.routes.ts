import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'users',
    canActivate: [authGuard],
    children: [
      {
        path: '',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/user-list').then((m) => m.UserList),
      },
      {
        path: 'new',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/user-form').then((m) => m.UserForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/users/user-detail').then((m) => m.UserDetail),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/users/user-form').then((m) => m.UserForm),
      },
    ],
  },
  {
    path: 'roles',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./features/roles/role-list').then((m) => m.RoleList),
  },
  { path: '', pathMatch: 'full', redirectTo: 'users' },
  { path: '**', redirectTo: 'users' },
];
