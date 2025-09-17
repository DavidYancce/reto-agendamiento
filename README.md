### Reto técnico — Backend de agendamiento (MVP)

Aplicación backend en AWS para registrar y orquestar agendamientos médicos. Implementa flujo nominal: registro inmediato en DynamoDB, publicación a SNS, consumo por país (SQS→Lambda→MySQL), emisión de evento a EventBridge y cierre del ciclo actualizando el estado a `completed`.

---

## Arquitectura (MVP)
- **API Gateway (HTTP API)** → `lambda_appointment`
- **DynamoDB**: tabla `appointments` (PK: `insuredId`, SK: `requestId`)
- **SNS**: `appointments-topic` con filtro por atributo `countryISO`
- **SQS**: `sqs_pe`, `sqs_cl`, y `sqs_errors` (DLQ 14 días)
- **Lambdas por país**: `appointment_pe`, `appointment_cl` → escriben en **MySQL** (PE/CL)
- **EventBridge**: emite `AppointmentProjected` → **SQS resultados** → `lambda_appointment` actualiza a `completed`

Eventos principales:
- `AppointmentCreated` (SNS)
- `AppointmentProjected` (EventBridge)

---

## Principios
- Node.js 18 + TypeScript + Serverless Framework
- Arquitectura limpia (capas `domain`, `application`, `infrastructure`, `interfaces`)
- SOLID + Pub/Sub (SNS/SQS) + Outbox (write-through DynamoDB) + consumidor idempotente
- Logs JSON, `correlationId` y `requestId`; retención 14 días

---

## Endpoints
- `POST /appointments`
  - Body: `{ insuredId: '#####', scheduleId: number, countryISO: 'PE'|'CL', date: ISO8601 }`
  - Respuesta: `202 { requestId, status: 'pending' }`
- `GET /appointments/{insuredId}?limit=50&nextToken=...`
  - Respuesta: `200 { items: [...], nextToken? }`

Validación:
- `insuredId` exactamente 5 dígitos
- `scheduleId` entero positivo
- `countryISO` en {`PE`,`CL`}
- `date` ISO-8601 UTC (MVP no restringe rangos de fecha)

Autenticación (MVP):
- Por ahora deshabilitada (`AUTH_MODE=none`).
- Métodos de verificación JWT ya implementados y listos para activarse (`AUTH_MODE=mock` HS256 con `MOCK_JWT_SECRET`, o `AUTH_MODE=cognito` con `COGNITO_ISSUER`/`COGNITO_AUDIENCE`).

---

## Modelos
- DynamoDB `appointments`:
  - PK: `insuredId` (S)
  - SK: `requestId` (S)
  - Atributos: `scheduleId`, `countryISO`, `date`, `status`, `createdAt`, `updatedAt`, `correlationId`
- MySQL PE/CL (tabla `appointments`): `id` (PK), `request_id` (unique), `insured_id`, `schedule_id`, `country_iso`, `date`, `created_at`

---

## Requisitos previos
- Node 18, npm
- Credenciales AWS con permisos para: CloudFormation, S3 (bucket de deploy), IAM (limitado al stack), API Gateway, Lambda, DynamoDB, SNS, SQS, EventBridge, Secrets Manager

---

## Instalación y pruebas
```bash
npm ci
npm run build
npm test
```

---

## Despliegue a dev (us-east-1)
1) Desplegar infraestructura y Lambdas
```bash
serverless deploy --stage dev --region us-east-1
```

2) Crear secretos de RDS en Secrets Manager
```bash
aws secretsmanager create-secret \
  --name dev-reto-agendamiento-mysql-pe \
  --secret-string '{"host":"<host-pe>","port":3306,"database":"appointments","username":"<user>","password":"<pass>"}'

aws secretsmanager create-secret \
  --name dev-reto-agendamiento-mysql-cl \
  --secret-string '{"host":"<host-cl>","port":3306,"database":"appointments","username":"<user>","password":"<pass>"}'
```

3) Preparar MySQL PE/CL (migración mínima)
```sql
-- ejecutar en ambas DBs PE/CL
CREATE TABLE IF NOT EXISTS appointments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id VARCHAR(36) NOT NULL UNIQUE,
  insured_id CHAR(5) NOT NULL,
  schedule_id INT NOT NULL,
  country_iso ENUM('PE','CL') NOT NULL,
  date DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_insured_id (insured_id)
);
```

4) Autenticación mock (JWT HS256)
- Variable: `AUTH_MODE=mock`
- Secreto: `MOCK_JWT_SECRET` (recomendado en SSM/Secret)
- Generar token (Node.js):
```bash
node -e "(async()=>{const {SignJWT}=require('jose');const secret=new TextEncoder().encode(process.env.MOCK_JWT_SECRET||'dev-secret');const t=await new SignJWT({sub:'01234'}).setProtectedHeader({alg:'HS256'}).sign(secret);console.log(t)})()"
```

5) Probar
- `POST /appointments` con JWT (sub=insuredId)
- Confirmar en DynamoDB: item con `status=pending`
- Confirmar en MySQL del país: inserción de la fila
- Confirmar cierre por EventBridge→SQS resultados: item actualizado a `completed`
- `GET /appointments/{insuredId}`: lista con paginación

---

## Seguridad
- IAM mínimo por Lambda (DynamoDB, SNS, SQS, Secrets, EventBridge)
- CORS habilitado; logs 14 días
- No loggear secretos; enmascarar datos sensibles en errores

---

## Estructura del proyecto
```
src/
  application/validation/appointmentSchema.ts
  infrastructure/aws/{clients.ts,secrets.ts}
  interfaces/http/appointment.ts
  interfaces/sqs/{appointment_pe.ts,appointment_cl.ts}
tests/
serverless.yml
openapi.yaml
specs.md
```

---

## OpenAPI
- Especificación en `openapi.yaml` para `POST` y `GET`.

---

## Decisiones clave (MVP)
- Autenticación mock (Cognito pospuesto)
- TTL deshabilitado en DynamoDB (documentado para revisión)
- DLQ con retención de 14 días
- Idempotencia con `ConditionExpression` en DynamoDB

---

## Roadmap (post-MVP)
- Authorizer Cognito y claims por rol
- Alertas/Alarmas CloudWatch más finas y X-Ray
- CI/CD (build, tests, deploy) por `stage`
- Validaciones de fecha (futuro/ventana configurable)


