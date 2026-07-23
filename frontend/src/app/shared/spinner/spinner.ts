import { Component, Input } from '@angular/core';

/** Inline loading indicator used across async operations. */
@Component({
  selector: 'app-spinner',
  standalone: true,
  template: `
    <span class="spinner" role="status" [style.width.px]="size" [style.height.px]="size">
    </span>
    @if (label) {
      <span class="spinner-label">{{ label }}</span>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
      }
      .spinner {
        display: inline-block;
        border: 3px solid rgba(0, 0, 0, 0.12);
        border-top-color: var(--brand, #3b5bdb);
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }
      .spinner-label {
        color: #666;
        font-size: 0.9rem;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class Spinner {
  @Input() size = 20;
  @Input() label = '';
}
