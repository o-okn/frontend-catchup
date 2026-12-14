import { Component, signal } from '@angular/core';
import { LabCardEmulated, LabCardNone, LabCardShadow } from './lab-card';

const ORANGE = '#b45309';
const PURPLE = '#7c3aed';

// API を呼ばない実験のページ。authGuard の外のルートなので、ログインは要らない。
// このページ自身は既定の Emulated
@Component({
  selector: 'app-styling-lab',
  imports: [LabCardEmulated, LabCardShadow, LabCardNone],
  templateUrl: './styling-lab.html',
  styleUrl: './styling-lab.css',
})
export class StylingLab {
  protected readonly selected = signal(1);
  protected readonly accent = signal(ORANGE);
  protected readonly accentName = () => (this.accent() === ORANGE ? '橙' : '紫');

  protected toggleAccent(): void {
    this.accent.update((accent) => (accent === ORANGE ? PURPLE : ORANGE));
  }
}
