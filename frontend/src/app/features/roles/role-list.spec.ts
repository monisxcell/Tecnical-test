import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Role } from '../../core/models/role.model';
import { RolesActions } from '../../store/roles/roles.actions';
import {
  selectAllRoles,
  selectRolesError,
  selectRolesLoading,
} from '../../store/roles/roles.selectors';
import { RoleList } from './role-list';

const role: Role = {
  id: 'r1',
  name: 'admin',
  description: 'Administrators',
  permissions: ['user:read', 'user:write'],
  createdAt: '',
  updatedAt: '',
};

describe('RoleList', () => {
  let fixture: ComponentFixture<RoleList>;
  let store: MockStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoleList],
      providers: [provideMockStore()],
    }).compileComponents();

    store = TestBed.inject(MockStore);
    store.overrideSelector(selectAllRoles, []);
    store.overrideSelector(selectRolesLoading, false);
    store.overrideSelector(selectRolesError, null);

    fixture = TestBed.createComponent(RoleList);
  });

  it('dispatches loadRoles on init', () => {
    const dispatch = jest.spyOn(store, 'dispatch');
    fixture.detectChanges();
    expect(dispatch).toHaveBeenCalledWith(RolesActions.loadRoles());
  });

  it('shows the empty state when there are no roles', () => {
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No hay roles definidos',
    );
  });

  it('renders roles with their permissions', () => {
    store.overrideSelector(selectAllRoles, [role]);
    store.refreshState();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('admin');
    expect(text).toContain('user:read');
  });
});
