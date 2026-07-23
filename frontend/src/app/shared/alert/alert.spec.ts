import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Alert, AlertKind } from './alert';

describe('Alert', () => {
  let fixture: ComponentFixture<Alert>;
  let component: Alert;

  beforeEach(() => {
    fixture = TestBed.createComponent(Alert);
    component = fixture.componentInstance;
  });

  it('maps each kind to its icon', () => {
    const cases: Array<[AlertKind, string]> = [
      ['error', '!'],
      ['success', '✓'],
      ['warning', '△'],
      ['info', 'i'],
    ];
    for (const [kind, icon] of cases) {
      component.kind = kind;
      expect(component.icon).toBe(icon);
    }
  });

  it('renders nothing when there is no message', () => {
    component.message = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.alert')).toBeNull();
  });

  it('renders the message when present', () => {
    component.kind = 'error';
    component.message = 'Falló la operación';
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.alert--error')).not.toBeNull();
    expect(el.textContent).toContain('Falló la operación');
  });
});
