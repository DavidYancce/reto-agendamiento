export type AuthResult = { subject: string };

function getAuthMode(): 'none' | 'mock' | 'cognito' {
	const mode = (process.env.AUTH_MODE || 'none').toLowerCase();
	if (mode === 'mock' || mode === 'cognito') return mode;
	return 'none';
}

export async function requireAuth(authorizationHeader?: string): Promise<AuthResult | null> {
	const mode = getAuthMode();
	if (mode === 'none') return { subject: 'anonymous' };
	if (!authorizationHeader?.startsWith('Bearer ')) return null;
	const token = authorizationHeader.slice('Bearer '.length);

	try {
		if (mode === 'mock') {
			const { jwtVerify } = await import('jose');
			const secret = new TextEncoder().encode(process.env.MOCK_JWT_SECRET || 'dev-secret');
			const { payload } = await jwtVerify(token, secret);
			const sub = String(payload.sub || '');
			return sub ? { subject: sub } : null;
		}
		if (mode === 'cognito') {
			const { jwtVerify, createRemoteJWKSet } = await import('jose');
			const iss = process.env.COGNITO_ISSUER as string;
			const aud = process.env.COGNITO_AUDIENCE as string | undefined;
			if (!iss) return null;
			const JWKS = createRemoteJWKSet(new URL(`${iss}/.well-known/jwks.json`));
			const { payload } = await jwtVerify(token, JWKS, { issuer: iss, audience: aud });
			const sub = String(payload.sub || '');
			return sub ? { subject: sub } : null;
		}
		return null;
	} catch {
		return null;
	}
}


