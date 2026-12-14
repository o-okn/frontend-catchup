import { Component } from '@angular/core';
import { NotFoundMessage } from './not-found-message';

// どのルートにも合わない URL（'**'。canMatch で弾いた /projects/abc も含む）
@Component({
  selector: 'app-not-found',
  imports: [NotFoundMessage],
  template: `<main class="mx-auto max-w-2xl p-6"><app-not-found-message /></main>`,
})
export class NotFound {}
