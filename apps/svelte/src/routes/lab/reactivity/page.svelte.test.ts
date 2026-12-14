import { fireEvent, render, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

describe('/lab/reactivity', () => {
	it('100 件を描き、切り替えると完了数とタイトルが変わる', async () => {
		render(Page);
		flushSync();
		expect(screen.getAllByRole('listitem')).toHaveLength(100);
		expect(screen.getByTestId('completed').textContent).toBe('完了 33 / 100');
		expect(document.title).toBe('完了 33 件 | リアクティビティ');

		await fireEvent.click(screen.getByText('タスク 1 を切り替える'));
		expect(screen.getByTestId('completed').textContent).toBe('完了 34 / 100');
		expect(document.title).toBe('完了 34 件 | リアクティビティ');
		expect(screen.getByRole('checkbox', { name: 'タスク 1' })).toHaveProperty('checked', true);

		await fireEvent.click(screen.getByText('関係ないカウンター: 0'));
		expect(screen.getByText('関係ないカウンター: 1')).toBeTruthy();
	});
});
