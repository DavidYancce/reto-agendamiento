import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { SNSClient } from '@aws-sdk/client-sns';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export function getDynamoDocClient(): DynamoDBDocumentClient {
	const region = process.env.REGION || 'us-east-1';
	const client = new DynamoDBClient({ region });
	return DynamoDBDocumentClient.from(client);
}

export function getSNSClient(): SNSClient {
	const region = process.env.REGION || 'us-east-1';
	return new SNSClient({ region });
}


