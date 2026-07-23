import { Component, Input } from '@angular/core';

export type AlertKind = 'error' | 'success' | 'info' | 'warning';

/** Contextual feedback banner for error/success/info states. */
@Component({
  selector: 'app-alert',
  standalone: true,
  template: `
    @if (message) {
      <div class="alert" [class]="'alert--' + kind" role="alert">
        <span class="alert__icon">{{ icon }}</span>
        <span class="alert__text">{{ message }}</span>
      </div>
    }
  `,
  styles: [
    `
      .alert {
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
        padding: 0.7rem 0.9rem;
        border-radius: 8px;
        font-size: 0.92rem;
        border: 1px solid transparent;
        margin: 0.5rem 0;
      }
      .alert__icon {
        font-weight: 700;
      }
      .alert--error {
        background: #fdecec;
        color: #a01919;
        border-color: #f5c2c2;
      }
      .alert--success {
        background: #e8f7ee;
        color: #1c7a3f;
        border-color: #b7e4c7;
      }
      .alert--info {
        background: #e9f0fd;
        color: #1c4b9c;
        border-color: #c2d6f5;
      }
      .alert--warning {
        background: #fff6e6;
        color: #8a5a00;
        border-color: #ffe0a3;
      }
    `,
  ],
})
export class Alert {
  @Input() kind: AlertKind = 'info';
  @Input() message: string | null = '';

  get icon(): string {
    switch (this.kind) {
      case 'error':
        return '!';
      case 'success':
        return '✓';
      case 'warning':
        return '△';
      default:
        return 'i';
    }
  }
}
