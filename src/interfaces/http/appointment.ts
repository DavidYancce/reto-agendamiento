import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import {
	DynamoDBDocumentClient,
	PutCommand,
	QueryCommand,
	UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'crypto';
import { appointmentCreateSchema } from '../../application/validation/appointmentSchema';
import { getDynamoDocClient, getSNSClient } from '../../infrastructure/aws/clients';
import { requireAuth } from './auth';

const ddb: DynamoDBDocumentClient = getDynamoDocClient();
const sns: SNSClient = getSNSClient();

function json(statusCode: number, body: unknown) {
	return { statusCode, body: JSON.stringify(body) };
}

function tryParseJson<T = any>(value: unknown): { ok: true; data: T } | { ok: false } {
	if (typeof value === 'string') {
		try {
			return { ok: true, data: JSON.parse(value) };
		} catch {
			return { ok: false };
		}
	}
	if (typeof value === 'object' && value !== null) return { ok: true, data: value as T };
	return { ok: false };
}

export const handler = async (event: any) => {
	// SQS event (results)
	if (event?.Records && Array.isArray(event.Records)) {
		for (const record of event.Records) {
			try {
				const msg = JSON.parse(record.body);
				const detail = msg.detail || JSON.parse(msg.Message || '{}');
				const { requestId, insuredId } = detail || {};
				if (!requestId || !insuredId) continue;
				await ddb.send(
					new UpdateCommand({
						TableName: process.env.TABLE_NAME,
						Key: { insuredId, requestId },
						UpdateExpression: 'SET #s = :completed, updatedAt = :now',
						ExpressionAttributeNames: { '#s': 'status' },
						ExpressionAttributeValues: {
							':completed': 'completed',
							':now': new Date().toISOString(),
						},
						ConditionExpression:
							'attribute_exists(insuredId) AND attribute_exists(requestId)',
					}),
				);
			} catch (e) {
				console.error('Error processing results SQS record', { error: String(e), record });
			}
		}
		return {} as any;
	}

	const method = event?.requestContext?.http?.method;
	const auth = await requireAuth(event?.headers?.authorization || event?.headers?.Authorization);
	if (!auth) return json(401, { code: 'UNAUTHORIZED', message: 'Token inválido' });

	if (method === 'GET') {
		const insuredId = event?.pathParameters?.insuredId;
		if (!insuredId) {
			return json(400, { code: 'BAD_REQUEST', message: 'insuredId requerido' });
		}
		if (process.env.AUTH_MODE && process.env.AUTH_MODE !== 'none') {
			if (auth.subject !== insuredId)
				return json(403, {
					code: 'FORBIDDEN',
					message: 'insuredId no coincide con el sujeto',
				});
		}
		const qp = event?.queryStringParameters || {};
		const limit = Math.max(
			1,
			Math.min(100, Number(qp.limit ?? process.env.DEFAULT_LIMIT ?? 50)),
		);
		let exclusiveStartKey: any | undefined = undefined;
		if (qp.nextToken) {
			try {
				exclusiveStartKey = JSON.parse(
					Buffer.from(qp.nextToken, 'base64').toString('utf-8'),
				);
			} catch {}
		}
		try {
			const result = await ddb.send(
				new QueryCommand({
					TableName: process.env.TABLE_NAME,
					KeyConditionExpression: 'insuredId = :id',
					ExpressionAttributeValues: { ':id': insuredId },
					ScanIndexForward: false,
					Limit: limit,
					ExclusiveStartKey: exclusiveStartKey,
				}),
			);
			const nextToken = result.LastEvaluatedKey
				? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64')
				: undefined;
			return json(200, { items: result.Items ?? [], nextToken });
		} catch (e) {
			console.error('GET query failed', { error: String(e) });
			return json(500, { code: 'UNEXPECTED_ERROR', message: 'Error no controlado' });
		}
	}

	if (method !== 'POST') {
		return json(405, { code: 'METHOD_NOT_ALLOWED', message: 'Método no soportado' });
	}

	const correlationId = randomUUID();
	try {
		const parsedBody = tryParseJson(event?.body);
		if (!parsedBody.ok) {
			console.error('Invalid JSON body', { body: event?.body });
			return json(400, { code: 'INVALID_JSON', message: 'JSON inválido', correlationId });
		}
		const parsed = appointmentCreateSchema.parse(parsedBody.data);
		if (process.env.AUTH_MODE && process.env.AUTH_MODE !== 'none') {
			if (auth.subject !== parsed.insuredId)
				return json(403, {
					code: 'FORBIDDEN',
					message: 'insuredId no coincide con el sujeto',
				});
		}

		const requestId = randomUUID();
		const now = new Date().toISOString();
		const item = {
			insuredId: parsed.insuredId,
			requestId,
			scheduleId: parsed.scheduleId,
			countryISO: parsed.countryISO,
			date: parsed.date,
			status: 'pending',
			createdAt: now,
			updatedAt: now,
			correlationId,
		};

		await ddb.send(
			new PutCommand({
				TableName: process.env.TABLE_NAME,
				Item: item,
				ConditionExpression:
					'attribute_not_exists(insuredId) AND attribute_not_exists(requestId)',
			}),
		);

		console.log('DDB put ok', {
			table: process.env.TABLE_NAME,
			insuredId: parsed.insuredId,
			requestId,
		});

		const topicArn = process.env.TOPIC_ARN;
		if (!topicArn) {
			console.error('TOPIC_ARN not set');
			return json(500, { code: 'CONFIG_ERROR', message: 'TOPIC_ARN no configurado' });
		}
		await sns.send(
			new PublishCommand({
				TopicArn: topicArn,
				Message: JSON.stringify({
					requestId,
					insuredId: parsed.insuredId,
					scheduleId: parsed.scheduleId,
					countryISO: parsed.countryISO,
					date: parsed.date,
					correlationId,
				}),
				MessageAttributes: {
					countryISO: { DataType: 'String', StringValue: parsed.countryISO },
				},
			}),
		);
		console.log('SNS publish ok', { topicArn, countryISO: parsed.countryISO, requestId });

		return json(202, { requestId, status: 'pending' });
	} catch (err: any) {
		console.error('POST failed', { error: String(err), stack: err?.stack, event });
		if (err?.name === 'ZodError') {
			return json(422, {
				code: 'VALIDATION_ERROR',
				message: 'Payload inválido',
				correlationId,
			});
		}
		return json(500, {
			code: 'UNEXPECTED_ERROR',
			message: 'Error no controlado',
			correlationId,
		});
	}
};
