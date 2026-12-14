import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { taskPriorities, taskStatuses } from 'api/client';
import type { ProjectDetail, Task } from '../api-types';
import { priorityLabel, statusLabel } from '../labels';
import { TasksApi } from '../tasks-api';
import {
  emptyTaskValues,
  type TaskField,
  taskFields,
  toSaveFailure,
  toTaskValues,
} from '../task-values';

// タスクの作成と編集のフォーム（Signal Forms）。task があれば編集、なければ作成
@Component({
  selector: 'app-task-form',
  imports: [FormField, FormRoot, RouterLink],
  templateUrl: './task-form.html',
})
export class TaskForm {
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);

  readonly projectId = input.required<number>();
  readonly members = input.required<ProjectDetail['members']>();
  readonly task = input<Task>();

  // フォームのモデル。編集なら読み込んだタスクから作る。送信が失敗しても書き換えないので、打った値が残る
  private readonly model = linkedSignal(() => {
    const task = this.task();
    return task ? toTaskValues(task) : { ...emptyTaskValues };
  });
  // 入力欄の外に出す失敗（「入力を確かめてください」など）
  protected readonly message = signal('');

  protected readonly taskForm = form(
    this.model,
    (path) => {
      required(path.title, { message: 'タイトルを入力してください' });
    },
    {
      submission: {
        // 送っている間は submitting() が true。その間の submit は action を呼ばずに false を返す（二重送信の防止）
        action: async (field) => {
          this.message.set('');
          const values = field().value();
          const task = this.task();
          let saved: Task;
          try {
            saved = task
              ? await this.api.updateTask(task.id, values)
              : await this.api.createTask(this.projectId(), values);
          } catch (error) {
            const failure = toSaveFailure(error);
            if (failure.unauthorized) {
              await this.router.navigate(['/login'], {
                queryParams: { redirect: this.router.url },
              });
              return;
            }
            this.message.set(failure.message);
            // 返したエラーは、それぞれの入力欄の errors() に入る。その欄を打ち直すと消える
            return taskFields
              .filter((name) => failure.fieldErrors[name])
              .map((name) => ({
                kind: 'server',
                message: failure.fieldErrors[name],
                fieldTree: field[name],
              }));
          }
          // 詳細の画面は新しく作られ、そのとき API から読む（前の結果を持っているキャッシュはない）
          await this.router.navigate(['/projects', saved.projectId, 'tasks', saved.id]);
          return undefined;
        },
      },
    },
  );

  protected readonly taskStatuses = taskStatuses;
  protected readonly taskPriorities = taskPriorities;
  protected readonly statusLabel = statusLabel;
  protected readonly priorityLabel = priorityLabel;

  protected selected(name: 'status' | 'priority' | 'assigneeId', value: string): '' | null {
    return this.taskForm[name]().value() === value ? '' : null;
  }

  // 入力欄のエラー。必須のエラーは一度触ってから（送信すると全部の欄が触ったことになる）
  protected error(name: TaskField): string | undefined {
    const state = this.taskForm[name]();
    return state.touched() ? state.errors()[0]?.message : undefined;
  }
}
