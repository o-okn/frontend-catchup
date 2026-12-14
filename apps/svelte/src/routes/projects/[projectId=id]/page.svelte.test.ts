import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

const task = {
	id: 3,
	projectId: 1,
	title: 'トップページのデザイン案',
	body: '',
	status: 'doing' as const,
	priority: 'high' as const,
	dueAt: null,
	assignee: null,
	tags: [],
	createdAt: '',
	updatedAt: ''
};

const props = (total: number) => ({
	data: {
		user: null,
		project: {
			id: 1,
			name: 'Web サイトのリニューアル',
			description: '',
			createdAt: '',
			updatedAt: '',
			members: [],
			tags: []
		},
		tasks: { items: [task], page: 1, perPage: 20, total, totalPages: 1 }
	},
	params: { projectId: 1 },
	form: undefined
});

describe('/projects/[projectId=id]/+page.svelte', () => {
	it('タスクの詳細へのリンクとステータスを並べる', () => {
		render(Page, props(1));

		expect(screen.getByText('タスク（1 件）')).toBeTruthy();
		const link = screen.getByRole('link', { name: 'トップページのデザイン案' });
		expect(link.getAttribute('href')).toBe('/projects/1/tasks/3');
		expect(screen.getByText('進行中')).toBeTruthy();
		expect(screen.queryByText(/先頭の/)).toBeNull();
	});

	it('20 件を超えたら、先頭だけを出していると知らせる', () => {
		render(Page, props(21));

		expect(screen.getByText('先頭の 1 件を表示しています')).toBeTruthy();
	});
});
