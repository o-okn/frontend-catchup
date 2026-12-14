import { Component, input, output } from '@angular/core';
import { count, type LabTask } from './lab-counts';

// 既定の変更検知は OnPush。input の値が変わった行（とイベントが起きた行）だけを確かめ直す
@Component({
  selector: 'li[app-lab-task-row]',
  template: `
    <label>
      <input type="checkbox" [checked]="checked()" (change)="toggled.emit(task().id)" />
      {{ task().title }}
    </label>
  `,
})
export class LabTaskRow {
  readonly task = input.required<LabTask>();
  readonly toggled = output<number>();

  // テンプレートの式。この行のビューを確かめ直すたびに呼ばれる
  protected checked(): boolean {
    count('rows');
    return this.task().done;
  }
}
