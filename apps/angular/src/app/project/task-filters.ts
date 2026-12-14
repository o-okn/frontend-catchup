import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { taskSortKeys, taskStatuses } from 'api/client';
import type { ProjectDetail } from '../api-types';
import { sortLabel, statusLabel } from '../labels';
import { parseTaskQuery, toQueryParams, type TaskQuery } from '../task-query';

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300;

// 絞り込みのフォーム。<form method="get"> は JS なしでも普通の GET のフォームとして動く。
// JS が動いた後は送信を止めて、router.navigate で URL の検索パラメータだけを変える
// （withComponentInputBinding がタスクの一覧の input() に入れ直し、httpResource が取り直す）
@Component({
  selector: 'app-task-filters',
  templateUrl: './task-filters.html',
})
export class TaskFilters implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly members = input.required<ProjectDetail['members']>();
  readonly query = input.required<TaskQuery>();

  private readonly form = viewChild.required<ElementRef<HTMLFormElement>>('form');
  private timer: ReturnType<typeof setTimeout> | undefined;

  // 項目の値は最初の描画で入れるだけ（[value]="query().q" にすると、URL が変わるたびに
  // 入力中の文字まで書き換わるため）。<option> は [selected]（プロパティ）だとサーバーの HTML に出ないので、
  // 属性の selected（＝最初に選ばれている項目）にする
  protected initial: TaskQuery = {};
  protected readonly taskStatuses = taskStatuses;
  protected readonly taskSortKeys = taskSortKeys;
  protected readonly statusLabel = statusLabel;
  protected readonly sortLabel = sortLabel;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // 戻る・進むやページ送りで URL が変わったら、フォームの中身を URL に合わせる（ブラウザでだけ動く）。
    // 打っている途中の項目は上書きしない
    afterRenderEffect(() => {
      const query = this.query();
      const fields = this.form().nativeElement.elements;
      for (const [name, value] of [
        ['q', query.q ?? ''],
        ['status', query.status ?? ''],
        ['assigneeId', query.assigneeId ?? ''],
        ['sort', query.sort ?? 'createdAt'],
        ['order', query.order ?? 'desc'],
      ] as const) {
        const field = fields.namedItem(name) as HTMLInputElement | null;
        if (field && document.activeElement !== field) field.value = value;
      }
    });
  }

  ngOnInit(): void {
    this.initial = this.query();
  }

  // フォームの今の値から検索パラメータを作る。空の項目と既定値は URL に出さず、1 ページ目に戻す
  protected apply(): void {
    clearTimeout(this.timer);
    const values = Object.fromEntries(new FormData(this.form().nativeElement));
    const next = parseTaskQuery(values);
    // queryParams は今の検索パラメータを置き換える（queryParamsHandling を指定しないとき）。
    // replaceUrl: 文字を打つたびに履歴を増やさない。スクロールは withInMemoryScrolling を付けていないので動かない
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams({ ...next, page: undefined }),
      replaceUrl: true,
    });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.apply();
  }

  protected onChange(event: Event): void {
    if ((event.target as HTMLElement).getAttribute('name') !== 'q') this.apply();
  }

  protected onInput(event: Event): void {
    if ((event.target as HTMLElement).getAttribute('name') === 'q') {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.apply(), debounceMs);
    }
  }
}
