import { render, screen } from '@testing-library/angular';
import { StylingLab } from './styling-lab';

describe('StylingLab', () => {
  it('見出しとカード 3 枚を描き、押したカードが選択中になる', async () => {
    const { fixture } = await render(StylingLab);
    expect(screen.getByTestId('page-title').textContent).toBe('スタイリングの実験（Angular）');
    // ShadowDom のカードは shadow root の中にあるので、testing-library の screen では探せない
    const host = fixture.nativeElement as HTMLElement;
    const cards = () =>
      [
        host.querySelector('app-lab-card-emulated [data-testid="card"]'),
        host
          .querySelector('app-lab-card-shadow')
          ?.shadowRoot?.querySelector('[data-testid="card"]'),
        host.querySelector('app-lab-card-none [data-testid="card"]'),
      ] as HTMLElement[];
    expect(cards().map((card) => card.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
    ]);

    cards()[1].click();
    await fixture.whenStable();
    expect(cards().map((card) => card.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    expect(cards()[1].classList.contains('selected')).toBe(true);
    expect(cards()[0].classList.contains('selected')).toBe(false);
  });

  it('強調の色を切り替えると、選択中のカードの枠の色が変わる', async () => {
    const { fixture } = await render(StylingLab);
    const card = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'app-lab-card-emulated [data-testid="card"]',
    );
    expect(card?.style.borderColor).toBe('#b45309');

    screen.getByTestId('accent').click();
    await fixture.whenStable();
    expect(card?.style.borderColor).toBe('#7c3aed');
    expect(screen.getByTestId('accent').textContent).toContain('今: 紫');
  });
});
