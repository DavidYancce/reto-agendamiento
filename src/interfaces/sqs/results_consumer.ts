import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SQSEvent } from 'aws-lambda';
import { getDynamoDocClient } from '../../infrastructure/aws/clients';

const ddb = getDynamoDocClient();

export const handler = async (event: SQSEvent) => {
	for (const record of event.Records) {
		const msg = JSON.parse(record.body);
		const detail = msg.detail || JSON.parse(msg.Message || '{}');
		const { requestId, insuredId } = detail;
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
				ConditionExpression: 'attribute_exists(insuredId) AND attribute_exists(requestId)',
			}),
		);
	}
};
