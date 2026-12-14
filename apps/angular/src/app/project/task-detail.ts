import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage, isNotFound } from '../api-error';
import type { Task } from '../api-types';
import { API_URL } from '../api-url';
import { priorityLabel, statusLabel } from '../labels';
import { NotFoundMessage } from '../not-found/not-found-message';
import { Comments } from './comments';
import { TaskStatusControl } from './task-status';

@Component({
  selector: 'app-task-detail',
  imports: [Comments, NotFoundMessage, RouterLink, TaskStatusControl],
  templateUrl: './task-detail.html',
})
export class TaskDetail {
  private readonly apiUrl = inject(API_URL);

  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });
  readonly taskId = input.required<number, unknown>({ transform: numberAttribute });

  protected readonly task = httpResource<Task>(() => `${this.apiUrl}/api/tasks/${this.taskId()}`);
  // 別のプロジェクトのタスク（/projects/2/tasks/1 など）も 404。API のタスクの詳細はプロジェクトを見ない
  protected readonly visibleTask = computed(() =>
    this.task.hasValue() && this.task.value().projectId === this.projectId()
      ? this.task.value()
      : undefined,
  );
  protected readonly notFound = computed(
    () => isNotFound(this.task.error()) || (this.task.hasValue() && !this.visibleTask()),
  );
  protected readonly tagNames = computed(
    () =>
      this.visibleTask()
        ?.tags.map((tag) => tag.name)
        .join('、') || 'なし',
  );
  protected readonly statusLabel = statusLabel;
  protected readonly priorityLabel = priorityLabel;
  protected readonly errorMessage = errorMessage;

  // ステータスを変えたら、API が返したタスクで手元の値を置き換える（読み直さない）
  protected saved(task: Task): void {
    this.task.set(task);
  }
}
