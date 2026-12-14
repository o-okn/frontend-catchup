import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { type TaskStatus, taskStatuses } from 'api/client';
import type { Task } from '../api-types';
import { statusLabel } from '../labels';
import { TasksApi } from '../tasks-api';
import { toSaveFailure } from '../task-values';

// ステータスを押したらすぐに変わって見える（楽観的更新）。
// 送っている間は sending に送った値を持ち、それを出す。成功したら API が返したタスクを親に渡し、
// 親は httpResource の値をそれで置き換える。失敗したら sending を消すだけで、元の値（status）に戻る
@Component({
  selector: 'app-task-status',
  templateUrl: './task-status.html',
})
export class TaskStatusControl {
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);

  readonly taskId = input.required<number>();
  readonly status = input.required<TaskStatus>();
  readonly saved = output<Task>();

  protected readonly sending = signal<TaskStatus | null>(null);
  protected readonly shown = computed(() => this.sending() ?? this.status());
  protected readonly error = signal('');
  protected readonly taskStatuses = taskStatuses;
  protected readonly statusLabel = statusLabel;

  protected async change(next: TaskStatus): Promise<void> {
    // 送っている間は押せない（ボタンも disabled）。続けて送ると、2 つの PATCH の着く順で結果が変わりうる
    if (this.sending() !== null) return;
    this.error.set('');
    this.sending.set(next);
    try {
      this.saved.emit(await this.api.changeStatus(this.taskId(), next));
    } catch (error) {
      const failure = toSaveFailure(error);
      if (failure.unauthorized) {
        await this.router.navigate(['/login'], { queryParams: { redirect: this.router.url } });
        return;
      }
      this.error.set(failure.message);
    } finally {
      this.sending.set(null);
    }
  }
}
