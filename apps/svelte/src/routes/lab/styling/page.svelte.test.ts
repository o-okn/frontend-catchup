import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

describe('/lab/styling', () => {
	it('見出しとカード 3 枚を描き、押したカードが選択中になる', async () => {
		render(Page);
		expect(screen.getByTestId('page-title').textContent).toBe('スタイリングの実験（SvelteKit）');
		const cards = screen.getAllByTestId('card');
		expect(cards).toHaveLength(3);
		expect(cards.map((card) => card.getAttribute('aria-pressed'))).toEqual([
			'true',
			'false',
			'false'
		]);

		await fireEvent.click(cards[1]);
		expect(cards.map((card) => card.getAttribute('aria-pressed'))).toEqual([
			'false',
			'true',
			'false'
		]);
		expect(cards[1].classList.contains('selected')).toBe(true);
		expect(cards[0].classList.contains('selected')).toBe(false);
	});

	it('強調の色を切り替えると、選択中のカードの枠の色が変わる', async () => {
		render(Page);
		const card = screen.getAllByTestId('card')[0];
		expect(card.style.borderColor).toBe('rgb(180, 83, 9)');
		expect(screen.getAllByTestId('card')[1].style.borderColor).toBe('');

		await fireEvent.click(screen.getByTestId('accent'));
		expect(card.style.borderColor).toBe('rgb(124, 58, 237)');
		expect(screen.getByTestId('accent').textContent).toContain('今: 紫');
	});
});
