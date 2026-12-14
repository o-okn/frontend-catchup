import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute } from '@angular/core';
import { errorMessage, isNotFound } from '../api-error';
import type { Task } from '../api-types';
import { API_URL } from '../api-url';
import { NotFoundMessage } from '../not-found/not-found-message';
import { ProjectLayout } from './project-layout';
import { TaskForm } from './task-form';

@Component({
  selector: 'app-task-edit',
  imports: [NotFoundMessage, TaskForm],
  templateUrl: './task-edit.html',
})
export class TaskEdit {
  private readonly apiUrl = inject(API_URL);
  private readonly layout = inject(ProjectLayout);

  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });
  readonly taskId = input.required<number, unknown>({ transform: numberAttribute });

  protected readonly task = httpResource<Task>(() => `${this.apiUrl}/api/tasks/${this.taskId()}`);
  // 別のプロジェクトのタスクは、このプロジェクトの URL では出さない（詳細と同じ）
  protected readonly visibleTask = computed(() =>
    this.task.hasValue() && this.task.value().projectId === this.projectId()
      ? this.task.value()
      : undefined,
  );
  protected readonly notFound = computed(
    () => isNotFound(this.task.error()) || (this.task.hasValue() && !this.visibleTask()),
  );
  protected readonly members = computed(() =>
    this.layout.project.hasValue() ? this.layout.project.value().members : [],
  );
  protected readonly errorMessage = errorMessage;
}
