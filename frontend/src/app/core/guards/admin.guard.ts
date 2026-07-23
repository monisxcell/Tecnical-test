import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Store } from '@ngrx/store';
import { map, take } from 'rxjs';
import { selectAuthUser } from '../../store/auth/auth.selectors';

/** Restricts a route to administrators. A non-admin is redirected to their own
 *  profile (the only user resource they are authorized to see). */
export const adminGuard: CanActivateFn = (): ReturnType<CanActivateFn> => {
  const store = inject(Store);
  const router = inject(Router);

  return store.select(selectAuthUser).pipe(
    take(1),
    map((user): boolean | UrlTree => {
      if (user?.isAdmin) {
        return true;
      }
      if (user) {
        return router.createUrlTree(['/users', user.id]);
      }
      return router.createUrlTree(['/login']);
    }),
  );
};
