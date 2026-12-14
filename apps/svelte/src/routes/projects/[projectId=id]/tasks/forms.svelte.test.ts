import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import TaskForm from './TaskForm.svelte';
import TaskPage from './[taskId=id]/+page.svelte';

const members = [{ id: 'user-ren', name: '鈴木 蓮' }];
const task = {
	id: 3,
	projectId: 1,
	title: 'トップページのデザイン案',
	body: '',
	status: 'doing' as const,
	priority: 'high' as const,
	dueAt: null,
	assignee: { id: 'user-ren', name: '鈴木 蓮' },
	tags: [],
	createdAt: '',
	updatedAt: ''
};

describe('TaskForm', () => {
	it('作成: 空のフォームと「作成」、やめると一覧へ', () => {
		render(TaskForm, { members, projectId: 1 });

		expect(screen.getByLabelText<HTMLInputElement>('タイトル').value).toBe('');
		expect(screen.getByLabelText<HTMLSelectElement>('ステータス').value).toBe('todo');
		expect(screen.getByRole('button', { name: '作成' })).toBeTruthy();
		expect(screen.getByRole('link', { name: 'やめる' }).getAttribute('href')).toBe('/projects/1');
	});

	it('422 で戻ったら、欄の横にエラーを出し、送った値を残す', () => {
		render(TaskForm, {
			members,
			projectId: 1,
			task,
			failure: {
				message: '入力を確かめてください',
				fieldErrors: { title: 'Too small' },
				values: { title: '   ', body: '本文', assigneeId: '' }
			}
		});

		const title = screen.getByLabelText<HTMLInputElement>('タイトル');
		expect(title.value).toBe('   ');
		expect(title.getAttribute('aria-invalid')).toBe('true');
		expect(title.getAttribute('aria-describedby')).toBe('title-error');
		expect(document.getElementById('title-error')?.textContent).toBe('Too small');
		expect(screen.getByLabelText<HTMLTextAreaElement>('本文').value).toBe('本文');
		expect(screen.getByLabelText<HTMLSelectElement>('担当者').value).toBe('');
		// 送っていない欄は今のタスクの値
		expect(screen.getByLabelText<HTMLSelectElement>('優先度').value).toBe('high');
		expect(screen.getByRole('alert').textContent).toBe('入力を確かめてください');
		expect(screen.getByRole('link', { name: 'やめる' }).getAttribute('href')).toBe(
			'/projects/1/tasks/3'
		);
	});
});

describe('タスクの詳細の +page.svelte', () => {
	const props = (form: unknown = null) => ({
		data: {
			user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' },
			project: { id: 1, name: 'Web サイトのリニューアル', members },
			task,
			comments: Promise.resolve([])
		},
		form,
		params: { projectId: 1, taskId: 3 }
	});

	it('編集へのリンクと、今のステータス以外を押せるボタン', () => {
		render(TaskPage, props() as never);

		expect(screen.getByRole('link', { name: '編集' }).getAttribute('href')).toBe(
			'/projects/1/tasks/3/edit'
		);
		const doing = screen.getByRole<HTMLButtonElement>('button', { name: '進行中にする' });
		expect([doing.disabled, doing.getAttribute('aria-pressed')]).toEqual([true, 'true']);
		expect(screen.getByRole<HTMLButtonElement>('button', { name: '完了にする' }).disabled).toBe(
			false
		);
		expect(screen.getByRole('button', { name: '投稿' })).toBeTruthy();
	});

	it('form の失敗は intent のフォームにだけ出る', () => {
		render(
			TaskPage,
			props({
				intent: 'comment',
				message: '入力を確かめてください',
				fieldErrors: { body: 'Too small' },
				values: { body: '  ' }
			}) as never
		);

		const alerts = screen.getAllByRole('alert');
		expect(alerts.map((alert) => alert.textContent?.trim())).toEqual([
			'コメントを確かめてください（Too small）'
		]);
		expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'コメント' }).value).toBe('  ');
	});

	it('コメントの失敗の後に別の action の結果が来ても、打ち直している文は消えない', async () => {
		const failed = {
			intent: 'comment',
			message: '入力を確かめてください',
			fieldErrors: { body: 'Too small' },
			values: { body: '  ' }
		};
		const { rerender } = render(TaskPage, props(failed) as never);
		const textarea = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'コメント' });
		await fireEvent.input(textarea, { target: { value: '打ち直した文' } });

		await rerender(props({ intent: 'status' }) as never);
		expect(textarea.value).toBe('打ち直した文');

		// 新しいコメントの失敗が来たら、送った文に戻す
		await rerender(props({ ...failed, values: { body: '送った文' } }) as never);
		expect(textarea.value).toBe('送った文');
	});
});
