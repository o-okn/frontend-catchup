<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="mx-auto max-w-2xl p-6">
	<p role="alert" class="text-red-600">
		読み込めませんでした（{page.status}）: {page.error?.message}
	</p>
</main>
