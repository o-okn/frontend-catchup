import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { errorMessage, isNotFound } from '../api-error';
import type { ProjectDetail } from '../api-types';
import { API_URL } from '../api-url';
import { NotFoundMessage } from '../not-found/not-found-message';

// プロジェクトの画面の共通部分（ヘッダー）。子のルート（タスクの一覧・詳細）は <router-outlet /> に入る。
// 子の間を行き来しても、このコンポーネントは作り直されず、projectId が変わらないので API も呼び直さない
@Component({
  selector: 'app-project-layout',
  imports: [NotFoundMessage, RouterLink, RouterOutlet],
  templateUrl: './project-layout.html',
})
export class ProjectLayout {
  private readonly apiUrl = inject(API_URL);

  // withComponentInputBinding が URL の :projectId を入れる。文字列なので numberAttribute で数に
  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });

  // 子のルート（タスクの一覧）も担当者の選択肢に使うので公開する（inject(ProjectLayout) で読む）
  readonly project = httpResource<ProjectDetail>(
    () => `${this.apiUrl}/api/projects/${this.projectId()}`,
  );
  protected readonly notFound = computed(() => isNotFound(this.project.error()));
  protected readonly memberNames = computed(() =>
    this.project.hasValue()
      ? this.project
          .value()
          .members.map((m) => m.name)
          .join('、')
      : '',
  );
  protected readonly errorMessage = errorMessage;
}
