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

const props = (total: number, query = {}, page = 1, items = [task]) => ({
	data: {
		user: null,
		project: {
			id: 1,
			name: 'Web サイトのリニューアル',
			description: '',
			createdAt: '',
			updatedAt: '',
			members: [
				{ id: 'user-ren', name: '鈴木 蓮', email: 'ren@example.com', role: 'member' as const }
			],
			tags: []
		},
		tasks: { items, page, perPage: 10, total, totalPages: Math.ceil(total / 10) },
		query
	},
	params: { projectId: 1 },
	form: undefined
});

describe('/projects/[projectId=id]/+page.svelte', () => {
	it('タスクの詳細へのリンクと、ステータス・優先度・担当者を並べる', () => {
		render(Page, props(1));

		expect(screen.getByText('タスク（1 件）')).toBeTruthy();
		const link = screen.getByRole('link', { name: 'トップページのデザイン案' });
		expect(link.getAttribute('href')).toBe('/projects/1/tasks/3');
		expect(screen.getByText('進行中・高')).toBeTruthy();
		expect(screen.queryByRole('navigation', { name: 'ページ送り' })).toBeNull();
	});

	it('フォームに URL の条件を入れ、担当者の選択肢はメンバーから作る', () => {
		render(Page, props(1, { status: 'doing', q: 'お知らせ', assigneeId: 'user-ren' }));

		expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'キーワード' }).value).toBe(
			'お知らせ'
		);
		expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'ステータス' }).value).toBe(
			'doing'
		);
		expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '担当者' }).value).toBe(
			'user-ren'
		);
	});

	it('ページ送りのリンクは、絞り込みを残してページだけを変える', () => {
		render(Page, props(21, { status: 'doing', page: 2 }, 2));

		expect(screen.getByText('2 / 3 ページ')).toBeTruthy();
		expect(screen.getByRole('link', { name: '前へ' }).getAttribute('href')).toBe(
			'/projects/1?status=doing'
		);
		expect(screen.getByRole('link', { name: '次へ' }).getAttribute('href')).toBe(
			'/projects/1?status=doing&page=3'
		);
	});

	it.each([
		[{ status: 'done' }, 0, 1, '条件に合うタスクはありません'],
		[{}, 0, 1, 'タスクはまだありません'],
		[{ page: 9 }, 16, 9, 'このページにはタスクがありません']
	])('0 件の文言（%j）', (query, total, page, text) => {
		render(Page, props(total, query, page, []));

		expect(screen.getByText(text)).toBeTruthy();
	});
});
