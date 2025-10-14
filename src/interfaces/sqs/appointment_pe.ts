import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { SQSEvent } from 'aws-lambda';
import mysql from 'mysql2/promise';
import { getJsonSecret } from '../../infrastructure/aws/secrets';

const ev = new EventBridgeClient({ region: process.env.REGION || 'us-east-1' });

export const handler = async (event: SQSEvent) => {
	const secretName = process.env.MYSQL_PE_SECRET_NAME as string;
	const secret = await getJsonSecret<{
		host: string;
		port: number;
		database: string;
		username: string;
		password: string;
	}>(secretName);
	const conn = await mysql.createConnection({
		uri: `mysql://${secret.username}:${secret.password}@${secret.host}:${secret.port}/${secret.database}?allowPublicKeyRetrieval=true`,
	});
	try {
		for (const record of event.Records) {
			const msg = JSON.parse(record.body);
			const { requestId, insuredId, scheduleId, countryISO, date, correlationId } =
				JSON.parse(msg.Message || '{}');
			await conn.execute(
				'INSERT INTO appointments (request_id, insured_id, schedule_id, country_iso, date) VALUES (?,?,?,?,?)',
				[requestId, insuredId, scheduleId, countryISO, new Date(date)],
			);
			await ev.send(
				new PutEventsCommand({
					Entries: [
						{
							Source: 'app.appointments',
							DetailType: 'AppointmentProjected',
							Detail: JSON.stringify({
								requestId,
								insuredId,
								countryISO,
								status: 'projected',
								projectedAt: new Date().toISOString(),
								correlationId,
							}),
							EventBusName: process.env.EVENTS_BUS_NAME,
						},
					],
				}),
			);
		}
	} finally {
		await conn.end();
	}
};
