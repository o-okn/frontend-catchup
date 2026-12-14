import { describe, expect, it } from 'vitest';
import { safeRedirect } from './safe-redirect';

describe('safeRedirect', () => {
	it.each([
		['/?page=2', '/?page=2'],
		['//evil.example.com', '/'],
		['/\\evil.example.com', '/'],
		['/\t/evil.example.com', '/'],
		['/\n/evil.example.com', '/'],
		['https://evil.example.com', '/'],
		['evil', '/']
	])('%j → %j', (value, expected) => {
		expect(safeRedirect(value)).toBe(expected);
	});
});
