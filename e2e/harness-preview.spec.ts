import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:4318' });

test('harness is 404 on the production preview', async ({ request }) => {
	const response = await request.get('/dev/harness');
	expect(response.status()).toBe(404);
});
