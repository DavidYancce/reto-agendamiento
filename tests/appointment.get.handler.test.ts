import { handler } from '../src/interfaces/http/appointment';

const mockSend = jest.fn();

jest.mock('../src/infrastructure/aws/clients', () => ({
	getDynamoDocClient: () => ({ send: (...args: any[]) => mockSend(...args) }),
	getSNSClient: () => ({ send: jest.fn().mockResolvedValue({}) }),
}));

jest.mock('@aws-sdk/lib-dynamodb', () => ({
	QueryCommand: jest.fn().mockImplementation((input) => ({ __type: 'QueryCommand', input })),
}));

jest.mock('@aws-sdk/client-sns', () => ({
	PublishCommand: jest.fn().mockImplementation((input) => ({ __type: 'PublishCommand', input })),
}));

describe('GET /appointments/{insuredId}', () => {
	beforeEach(() => {
		mockSend.mockReset();
		process.env.TABLE_NAME = 'dev-reto-agendamiento-appointments';
		process.env.DEFAULT_LIMIT = '50';
	});

	it('retorna 200 con lista de citas', async () => {
		mockSend.mockResolvedValueOnce({
			Items: [
				{
					insuredId: '01234',
					requestId: 'r2',
					scheduleId: 2,
					countryISO: 'PE',
					date: '2025-01-02T00:00:00Z',
					status: 'pending',
					createdAt: '2025-01-02T00:00:00Z',
					updatedAt: '2025-01-02T00:00:00Z',
				},
				{
					insuredId: '01234',
					requestId: 'r1',
					scheduleId: 1,
					countryISO: 'PE',
					date: '2025-01-01T00:00:00Z',
					status: 'completed',
					createdAt: '2025-01-01T00:00:00Z',
					updatedAt: '2025-01-01T00:00:00Z',
				},
			],
		});

		const event = {
			version: '2.0',
			requestContext: { http: { method: 'GET', path: '/appointments/01234' } },
			pathParameters: { insuredId: '01234' },
			queryStringParameters: null,
		} as any;

		const res = await handler(event);
		expect(res.statusCode).toBe(200);
		const body = JSON.parse(res.body);
		expect(Array.isArray(body.items)).toBe(true);
		expect(body.items.length).toBe(2);
		expect(body.nextToken).toBeUndefined();
	});

	it('usa limit y nextToken si se proveen', async () => {
		mockSend.mockResolvedValueOnce({
			Items: [],
			LastEvaluatedKey: { insuredId: '01234', requestId: 'r9' },
		});
		const nextToken = Buffer.from(
			JSON.stringify({ insuredId: '01234', requestId: 'r5' }),
		).toString('base64');
		const event = {
			version: '2.0',
			requestContext: { http: { method: 'GET', path: '/appointments/01234' } },
			pathParameters: { insuredId: '01234' },
			queryStringParameters: { limit: '10', nextToken },
		} as any;
		const res = await handler(event);
		expect(res.statusCode).toBe(200);
		const body = JSON.parse(res.body);
		expect(body.nextToken).toBeDefined();
	});
});
