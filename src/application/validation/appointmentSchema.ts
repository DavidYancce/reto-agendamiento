import { z } from 'zod';

export const appointmentCreateSchema = z.object({
	insuredId: z.string().regex(/^\d{5}$/),
	scheduleId: z.number().int().positive(),
	countryISO: z.enum(['PE', 'CL']),
	date: z.string().datetime({ offset: true }),
});

export type AppointmentCreateInput = z.infer<typeof appointmentCreateSchema>;
