import { appointmentCreateSchema } from '../src/application/validation/appointmentSchema';

describe('appointmentCreateSchema', () => {
	it('valida payload correcto', () => {
		const payload = {
			insuredId: '00001',
			scheduleId: 1,
			countryISO: 'CL',
			date: '2025-01-01T00:00:00Z',
		};
		expect(() => appointmentCreateSchema.parse(payload)).not.toThrow();
	});

	it('falla si insuredId no tiene 5 dígitos', () => {
		const payload = {
			insuredId: '1',
			scheduleId: 1,
			countryISO: 'CL',
			date: '2025-01-01T00:00:00Z',
		} as any;
		expect(() => appointmentCreateSchema.parse(payload)).toThrow();
	});
});
