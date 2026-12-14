<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let pending = $state(false);
</script>

<main class="mx-auto max-w-sm p-6">
	<h1 class="mb-4 text-2xl font-bold">ログイン</h1>
	<form
		method="POST"
		class="space-y-3"
		use:enhance={() => {
			pending = true;
			return async ({ update }) => {
				await update();
				pending = false;
			};
		}}
	>
		<label class="block">
			メールアドレス
			<input
				name="email"
				type="email"
				autocomplete="username"
				required
				value={form?.email ?? ''}
				class="mt-1 block w-full rounded border px-2 py-1"
			/>
		</label>
		<label class="block">
			パスワード
			<input
				name="password"
				type="password"
				autocomplete="current-password"
				required
				class="mt-1 block w-full rounded border px-2 py-1"
			/>
		</label>
		{#if form?.message}
			<p role="alert" class="text-red-600">{form.message}</p>
		{/if}
		<button
			type="submit"
			disabled={pending}
			class="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
		>
			{pending ? 'ログイン中…' : 'ログイン'}
		</button>
	</form>
</main>
