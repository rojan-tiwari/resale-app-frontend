import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Logo } from '../../shared/components/logo';

@Component({
  selector: 'app-footer',
  imports: [Logo, RouterLink],
  host: { role: 'contentinfo', class: 'block border-t border-slate-200 bg-white' },
  template: `
    <div
      class="container-page flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between"
    >
      <app-logo [name]="appName" />
      <div class="flex flex-col gap-2 text-sm text-slate-600 sm:items-end">
        <p>Buy and sell second-hand across Nepal. Prices in NPR.</p>
        <nav aria-label="Legal" class="flex flex-wrap gap-x-4 gap-y-1">
          <a
            routerLink="/terms"
            class="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900"
            >Terms of use</a
          >
          <a
            routerLink="/privacy"
            class="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900"
            >Privacy notice</a
          >
        </nav>
      </div>
    </div>
  `,
})
export class Footer {
  protected readonly appName = environment.appName;
}
