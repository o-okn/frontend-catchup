import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { render, screen } from '@testing-library/angular';
import { ReactivityLab } from './reactivity-lab';

describe('ReactivityLab', () => {
  it('100 件を描き、切り替えると完了数とタイトルが変わる', async () => {
    const { fixture } = await render(ReactivityLab);
    const title = TestBed.inject(Title);
    expect(screen.getAllByRole('listitem')).toHaveLength(100);
    expect(screen.getByTestId('completed').textContent).toBe('完了 33 / 100');
    expect(title.getTitle()).toBe('完了 33 件 | リアクティビティ');

    screen.getByText('タスク 1 を切り替える').click();
    await fixture.whenStable();
    expect(screen.getByTestId('completed').textContent).toBe('完了 34 / 100');
    expect(title.getTitle()).toBe('完了 34 件 | リアクティビティ');
    expect(screen.getByRole('checkbox', { name: 'タスク 1' })).toHaveProperty('checked', true);

    screen.getByText(/関係ないカウンター: 0/).click();
    await fixture.whenStable();
    expect(screen.getByText(/関係ないカウンター: 1/)).toBeTruthy();
  });
});
