import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Alert } from '../../shared/alert/alert';
import { RolesActions } from '../../store/roles/roles.actions';
import {
  selectAllRoles,
  selectRolesError,
  selectRolesLoading,
} from '../../store/roles/roles.selectors';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [AsyncPipe, Alert],
  templateUrl: './role-list.html',
})
export class RoleList implements OnInit {
  private readonly store = inject(Store);

  readonly roles$ = this.store.select(selectAllRoles);
  readonly loading$ = this.store.select(selectRolesLoading);
  readonly error$ = this.store.select(selectRolesError);

  ngOnInit(): void {
    this.store.dispatch(RolesActions.loadRoles());
  }
}
