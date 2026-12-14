import { afterNextRender, Component, computed, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { count, initialTasks, report, run } from './lab-counts';
import { LabTaskRow } from './lab-task-row';

// API を呼ばない実験のページ。authGuard の外のルートなので、ログインは要らない
@Component({
  selector: 'app-reactivity-lab',
  imports: [LabTaskRow],
  templateUrl: './reactivity-lab.html',
})
export class ReactivityLab {
  // 配列ごと置き換える（signal は値が変わったかを === で見る）
  protected readonly tasks = signal(initialTasks());
  protected readonly counter = signal(0);

  // 読んだ signal（tasks）が変わったときだけ計算し直す
  protected readonly completed = computed(() => {
    count('derived');
    return this.tasks().filter((task) => task.done).length;
  });

  protected readonly run = run;
  protected readonly count = count;

  constructor() {
    const title = inject(Title);
    // completed が変わったときだけもう一度動く。Title はサーバーでも使える
    effect(() => {
      count('effect');
      title.setTitle(`完了 ${this.completed()} 件 | リアクティビティ`);
    });
    afterNextRender(() => report('最初の描画'));
  }

  protected toggle(id: number): void {
    this.tasks.update((tasks) =>
      tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    );
  }

  protected increment(): void {
    this.counter.update((c) => c + 1);
  }
}
