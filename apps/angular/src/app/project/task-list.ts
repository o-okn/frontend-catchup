import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage, isNotFound } from '../api-error';
import type { TaskPage } from '../api-types';
import { API_URL } from '../api-url';
import { statusLabel } from '../labels';
import { NotFoundMessage } from '../not-found/not-found-message';

@Component({
  selector: 'app-task-list',
  imports: [NotFoundMessage, RouterLink],
  templateUrl: './task-list.html',
})
export class TaskList {
  private readonly apiUrl = inject(API_URL);

  // 親のルートの :projectId（paramsInheritanceStrategy: 'always' で子にも入る）
  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });

  protected readonly tasks = httpResource<TaskPage>(
    () => `${this.apiUrl}/api/projects/${this.projectId()}/tasks`,
  );
  protected readonly notFound = computed(() => isNotFound(this.tasks.error()));
  protected readonly statusLabel = statusLabel;
  protected readonly errorMessage = errorMessage;
}
