<script lang="ts">
	import { count, type LabTask } from './lab';

	// この <script> は行ごとに 1 回だけ動く
	let { task, ontoggle }: { task: LabTask; ontoggle: (id: number) => void } = $props();

	// テンプレートの式（checked={checked()}）は、コンパイラが「その式を読み直して DOM に当てる effect」に変える。
	// task.done が変わると、その effect だけがもう一度動く
	const checked = () => {
		count('rows');
		return task.done;
	};
</script>

<li>
	<label>
		<input type="checkbox" checked={checked()} onchange={() => ontoggle(task.id)} />
		{task.title}
	</label>
</li>
