import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({ region: process.env.REGION || 'us-east-1' });

const cache = new Map<string, any>();

export async function getJsonSecret<T = any>(secretName: string): Promise<T> {
	if (cache.has(secretName)) return cache.get(secretName);
	const res = await client.send(new GetSecretValueCommand({ SecretId: secretName }));
	const value = res.SecretString ? JSON.parse(res.SecretString) : {};
	cache.set(secretName, value);
	return value as T;
}



