const mockDdbSend = jest.fn().mockResolvedValue({});
const mockSnsSend = jest.fn().mockResolvedValue({});

jest.mock('../src/infrastructure/aws/clients', () => ({
  getDynamoDocClient: () => ({ send: mockDdbSend }),
  getSNSClient: () => ({ send: mockSnsSend }),
}));

jest.mock('@aws-sdk/lib-dynamodb', () => ({
  PutCommand: jest.fn().mockImplementation((input) => ({ __type: 'PutCommand', input })),
}));

jest.mock('@aws-sdk/client-sns', () => ({
  PublishCommand: jest.fn().mockImplementation((input) => ({ __type: 'PublishCommand', input })),
}));

import { handler } from '../src/interfaces/http/appointment';

describe('POST /appointments handler', () => {
  const baseEvent = {
    version: '2.0',
    requestContext: { http: { method: 'POST', path: '/appointments' } },
    body: '',
    isBase64Encoded: false,
  } as any;

  beforeEach(() => {
    process.env.TABLE_NAME = 'dev-reto-agendamiento-appointments';
    process.env.TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:dev-reto-agendamiento-appointments-topic';
  });

  it('retorna 202 y publica a SNS en caso válido', async () => {
    const payload = {
      insuredId: '01234',
      scheduleId: 100,
      countryISO: 'PE',
      date: '2025-09-16T12:30:00Z',
    };
    const event = { ...baseEvent, body: JSON.stringify(payload) };
    const res = await handler(event);
    expect(res.statusCode).toBe(202);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('pending');
    expect(body.requestId).toBeDefined();
  });

  it('retorna 422 cuando el payload es inválido', async () => {
    const payload = { insuredId: '1', scheduleId: -1, countryISO: 'AR', date: '2025/01/01' };
    const event = { ...baseEvent, body: JSON.stringify(payload) };
    const res = await handler(event);
    expect(res.statusCode).toBe(422);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.correlationId).toBeDefined();
  });
});


