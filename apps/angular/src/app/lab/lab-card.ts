import { Component, Directive, input, output, ViewEncapsulation } from '@angular/core';

// 3 つのカードは、テンプレートと CSS（lab-card.html・lab-card.css）を共有し、encapsulation だけが違う
@Directive()
abstract class LabCardBase {
  readonly id = input.required<number>();
  readonly label = input.required<string>();
  readonly selected = input.required<boolean>();
  readonly accent = input.required<string>();
  readonly picked = output<number>();
  abstract readonly mode: string;
}

// 既定（Emulated）: 要素と CSS のセレクタに _ngcontent-… / _nghost-… の属性を足して、このコンポーネントの中だけに効かせる
@Component({
  selector: 'app-lab-card-emulated',
  templateUrl: './lab-card.html',
  styleUrl: './lab-card.css',
})
export class LabCardEmulated extends LabCardBase {
  readonly mode = 'Emulated';
}

// ShadowDom: ブラウザの Shadow DOM。ホストの要素に shadow root を付け、その中に <style> を置く
@Component({
  selector: 'app-lab-card-shadow',
  templateUrl: './lab-card.html',
  styleUrl: './lab-card.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class LabCardShadow extends LabCardBase {
  readonly mode = 'ShadowDom';
}

// None: 書き換えない。この CSS はページ全体に効く（親の .meta にも漏れる）
@Component({
  selector: 'app-lab-card-none',
  templateUrl: './lab-card.html',
  styleUrl: './lab-card.css',
  encapsulation: ViewEncapsulation.None,
})
export class LabCardNone extends LabCardBase {
  readonly mode = 'None';
}
