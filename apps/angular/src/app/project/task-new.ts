import { Component, computed, inject, input, numberAttribute } from '@angular/core';
import { ProjectLayout } from './project-layout';
import { TaskForm } from './task-form';

@Component({
  selector: 'app-task-new',
  imports: [TaskForm],
  templateUrl: './task-new.html',
})
export class TaskNew {
  // 担当者の選択肢は、親のルート（プロジェクトのヘッダー）が読んだメンバー
  private readonly layout = inject(ProjectLayout);

  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });

  protected readonly members = computed(() =>
    this.layout.project.hasValue() ? this.layout.project.value().members : [],
  );
}
