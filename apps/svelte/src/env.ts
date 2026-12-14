import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	API_URL: {
		description: 'API のベース URL（サーバーだけが使う）',
		schema: (value) => value || 'http://localhost:8787'
	}
});
