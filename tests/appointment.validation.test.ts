import { z } from 'zod';

const schema = z.object({
  insuredId: z.string().regex(/^\d{5}$/),
  scheduleId: z.number().int().positive(),
  countryISO: z.enum(['PE', 'CL']),
  date: z.string().datetime({ offset: true }),
});

describe('POST /appointments validation', () => {
  it('accepts a valid payload', () => {
    const payload = {
      insuredId: '01234',
      scheduleId: 100,
      countryISO: 'PE',
      date: '2025-09-16T12:30:00Z',
    };
    expect(() => schema.parse(payload)).not.toThrow();
  });

  it('rejects invalid insuredId', () => {
    const payload = { insuredId: '123', scheduleId: 1, countryISO: 'PE', date: '2025-09-16T12:30:00Z' };
    expect(() => schema.parse(payload as any)).toThrow();
  });

  it('rejects invalid countryISO', () => {
    const payload = { insuredId: '01234', scheduleId: 1, countryISO: 'AR', date: '2025-09-16T12:30:00Z' };
    expect(() => schema.parse(payload as any)).toThrow();
  });

  it('rejects invalid date', () => {
    const payload = { insuredId: '01234', scheduleId: 1, countryISO: 'PE', date: '2025/09/16' };
    expect(() => schema.parse(payload as any)).toThrow();
  });
});


