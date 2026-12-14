import { defineParams } from '@sveltejs/kit/params';

// ルートの [projectId=id]・[taskId=id] に使う。正の整数なら数を返し（load の params が number になる）、
// それ以外は undefined（ルートに合わず 404）
export const params = defineParams({
	id: (param: string) => {
		if (!/^[1-9]\d*$/.test(param)) return undefined;
		const id = Number(param);
		return Number.isSafeInteger(id) ? id : undefined;
	}
});
