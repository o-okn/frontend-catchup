// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			// hooks.server.ts の handle が入れる。ログインしていなければ null
			user: import('#lib/server/session.js').User | null;
			// API の get-session が失敗した（ログインしているかどうか分からない）
			sessionError: boolean;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
