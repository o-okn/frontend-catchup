import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, numberAttribute } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage, isNotFound } from '../api-error';
import type { TaskPage } from '../api-types';
import { API_URL } from '../api-url';
import { priorityLabel, statusLabel } from '../labels';
import { NotFoundMessage } from '../not-found/not-found-message';
import { parseTaskQuery, toApiParams, toQueryParams } from '../task-query';
import { ProjectLayout } from './project-layout';
import { TaskFilters } from './task-filters';

@Component({
  selector: 'app-task-list',
  imports: [NotFoundMessage, RouterLink, TaskFilters],
  templateUrl: './task-list.html',
})
export class TaskList {
  private readonly apiUrl = inject(API_URL);
  // 親のルートのコンポーネント（<router-outlet /> の外側）。担当者の選択肢にそのプロジェクトのメンバーを使う
  private readonly layout = inject(ProjectLayout);

  // 親のルートの :projectId（paramsInheritanceStrategy: 'always' で子にも入る）
  readonly projectId = input.required<number, unknown>({ transform: numberAttribute });
  // withComponentInputBinding は検索パラメータ（?status=doing）も同じ名前の input() に入れる。
  // URL になければ undefined。文字列のまま受け取り、parseTaskQuery でまとめて確かめる
  readonly status = input<string>();
  readonly assigneeId = input<string>();
  readonly q = input<string>();
  readonly sort = input<string>();
  readonly order = input<string>();
  readonly page = input<string>();

  // 知らない値は捨てて既定に戻す
  protected readonly query = computed(
    () =>
      parseTaskQuery({
        status: this.status(),
        assigneeId: this.assigneeId(),
        q: this.q(),
        sort: this.sort(),
        order: this.order(),
        page: this.page(),
      }),
    // 中身が同じなら同じ値にして、httpResource を無駄に取り直させない
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  // query が変わると取り直す。取り直している間に次の条件になったら、前のリクエストは取り消す
  protected readonly tasks = httpResource<TaskPage>(() => ({
    url: `${this.apiUrl}/api/projects/${this.projectId()}/tasks`,
    params: toApiParams(this.query()),
  }));
  // 条件が変わって取り直している間（status が 'loading'）は value() が undefined になる。
  // 前の一覧を出したまま薄くするため、最後に取れた一覧を覚えておく（エラーになったら捨てる）
  protected readonly shown = linkedSignal<TaskPage | undefined, TaskPage | undefined>({
    source: () => (this.tasks.hasValue() ? this.tasks.value() : undefined),
    computation: (page, previous) => page ?? (this.tasks.isLoading() ? previous?.value : undefined),
  });
  protected readonly members = computed(() =>
    this.layout.project.hasValue() ? this.layout.project.value().members : [],
  );
  protected readonly filtered = computed(() => {
    const query = this.query();
    return query.status !== undefined || query.assigneeId !== undefined || query.q !== undefined;
  });
  protected readonly notFound = computed(() => isNotFound(this.tasks.error()));
  protected readonly statusLabel = statusLabel;
  protected readonly priorityLabel = priorityLabel;
  protected readonly errorMessage = errorMessage;

  // ページ送りのリンクの queryParams。絞り込みと並べ替えはそのままにページだけを変える
  protected pageParams(n: number): Record<string, string> {
    return toQueryParams({ ...this.query(), page: n > 1 ? n : undefined });
  }
}
