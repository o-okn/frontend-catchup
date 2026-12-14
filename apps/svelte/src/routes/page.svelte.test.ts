import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

describe('/+page.svelte', () => {
	it('load の返したプロジェクトを並べる', () => {
		render(Page, {
			data: {
				user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' },
				projects: [
					{
						id: 1,
						name: 'Web サイトのリニューアル',
						description: '説明 1',
						createdAt: '',
						updatedAt: ''
					},
					{ id: 2, name: '社内ツール', description: '説明 2', createdAt: '', updatedAt: '' }
				]
			},
			params: {},
			form: undefined
		});

		expect(screen.getByRole('heading', { name: 'プロジェクト' })).toBeTruthy();
		expect(screen.getAllByRole('listitem')).toHaveLength(2);
		expect(screen.getByText('Web サイトのリニューアル')).toBeTruthy();
	});
});
