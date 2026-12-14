import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { TaskStatus } from 'api/client';
import { firstValueFrom } from 'rxjs';
import type { CommentList, Task } from './api-types';
import { API_URL } from './api-url';
import { toTaskJson, type TaskValues } from './task-values';

export type Comment = CommentList['items'][number];

// 書き込みは HttpClient で呼ぶ（読むほうは各コンポーネントの httpResource）。
// ブラウザから API を直接呼ぶので、Cookie と Origin はブラウザが付ける（credentialsInterceptor が withCredentials にする）
@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  createTask(projectId: number, values: TaskValues): Promise<Task> {
    return firstValueFrom(
      this.http.post<Task>(`${this.apiUrl}/api/projects/${projectId}/tasks`, toTaskJson(values)),
    );
  }

  // PATCH は更新した後のタスクを返す
  updateTask(taskId: number, values: TaskValues): Promise<Task> {
    return firstValueFrom(
      this.http.patch<Task>(`${this.apiUrl}/api/tasks/${taskId}`, toTaskJson(values)),
    );
  }

  changeStatus(taskId: number, status: TaskStatus): Promise<Task> {
    return firstValueFrom(this.http.patch<Task>(`${this.apiUrl}/api/tasks/${taskId}`, { status }));
  }

  // 作ったコメント（投稿者の名前付き）を返す
  postComment(taskId: number, body: string): Promise<Comment> {
    return firstValueFrom(
      this.http.post<Comment>(`${this.apiUrl}/api/tasks/${taskId}/comments`, { body }),
    );
  }
}
