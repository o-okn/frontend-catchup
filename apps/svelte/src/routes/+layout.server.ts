import type { LayoutServerLoad } from './$types';

// ヘッダーにユーザーの名前を出すために渡す。ページを守るのはここではなく各ページの load
export const load: LayoutServerLoad = ({ locals }) => ({ user: locals.user });
