import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Spinner } from './spinner';

describe('Spinner', () => {
  let fixture: ComponentFixture<Spinner>;
  let component: Spinner;

  beforeEach(() => {
    fixture = TestBed.createComponent(Spinner);
    component = fixture.componentInstance;
  });

  it('renders without a label by default', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.spinner-label')).toBeNull();
    expect(component.size).toBe(20);
  });

  it('renders the label when provided', () => {
    component.label = 'Cargando...';
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('.spinner-label') as HTMLElement;
    expect(label.textContent).toContain('Cargando...');
  });
});
