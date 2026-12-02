import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';

export const LivenessSchema = z
  .object({
    status: z.literal('ok'),
    clientIp: z
      .string()
      .optional()
      .openapi({ description: 'Caller IP as resolved through TRUST_PROXY', example: '203.0.113.7' }),
    uptimeSeconds: z.number().openapi({ example: 1234 }),
    timestamp: z.string().openapi({ example: '2026-12-01T10:00:00.000Z' }),
    version: z.string().openapi({ example: '0.1.0' }),
  })
  .openapi('Liveness');

export const ReadinessSchema = z
  .object({
    status: z.literal('ready'),
    checks: z.object({
      database: z.object({
        status: z.enum(['up', 'down']),
        latencyMs: z.number().optional().openapi({ example: 3 }),
      }),
    }),
  })
  .openapi('Readiness');

registry.registerPath({
  method: 'get',
  path: '/health',
  tags: ['Health'],
  summary: 'Liveness probe',
  description: 'Returns 200 while the process is running. Does not touch dependencies.',
  responses: {
    200: {
      description: 'Process is alive',
      content: { 'application/json': { schema: successEnvelope(LivenessSchema) } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/health/ready',
  tags: ['Health'],
  summary: 'Readiness probe',
  description:
    'Returns 200 only when dependencies (MongoDB) are reachable. Load balancers use this to route traffic.',
  responses: {
    200: {
      description: 'Ready to serve traffic',
      content: { 'application/json': { schema: successEnvelope(ReadinessSchema) } },
    },
    503: errorResponse('A dependency is unavailable'),
  },
});
