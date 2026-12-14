import { describe, expect, it } from 'vitest';
import { formText, toFieldErrors, toTaskJson, toTaskValues } from './task-form';

const form = (entries: Record<string, string>) => {
	const data = new FormData();
	for (const [name, value] of Object.entries(entries)) data.set(name, value);
	return data;
};

describe('フォームの値 → API の本文', () => {
	it('空の期限・担当者は null、知らない選択肢は送らない（API の既定・今の値のまま）', () => {
		const values = toTaskValues(
			form({ title: 'タイトル', body: '', status: 'doing', priority: 'urgent', dueAt: '' })
		);

		expect(values.assigneeId).toBe('');
		expect(toTaskJson(values)).toEqual({
			title: 'タイトル',
			body: '',
			status: 'doing',
			priority: undefined,
			dueAt: null,
			assigneeId: null
		});
	});

	it('ファイルなど文字列でない値は空として扱う', () => {
		const data = new FormData();
		data.set('title', new Blob(['x']));
		expect(formText(data, 'title')).toBe('');
		expect(formText(data, 'none')).toBe('');
	});
});

describe('422 の issues → 入力欄ごとのエラー', () => {
	it('入力欄の path は欄へ（最初の 1 件）、それ以外は others へ', () => {
		expect(
			toFieldErrors([
				{ path: 'title', message: 'Too small' },
				{ path: 'title', message: '2 つ目' },
				{ path: 'assigneeId', message: 'メンバーではありません' },
				{ path: 'tagIds.0', message: '別のプロジェクトのタグです' }
			])
		).toEqual({
			fieldErrors: { title: 'Too small', assigneeId: 'メンバーではありません' },
			others: ['別のプロジェクトのタグです']
		});
	});
});
