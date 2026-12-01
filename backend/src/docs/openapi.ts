import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

/**
 * The OpenAPI spec is generated from the same Zod schemas that validate requests,
 * so the docs can't drift from the real behaviour.
 *
 * Modules import `z` and `registry` from here, which guarantees `.openapi()` is available before use.
 */
extendZodWithOpenApi(z);

export { z };
export const registry = new OpenAPIRegistry();

export const ErrorResponseSchema = z
  .object({
    success: z.literal(false),
    error: z.object({
      code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
      message: z.string().openapi({ example: 'Request validation failed' }),
      details: z
        .array(z.object({ path: z.string(), message: z.string() }))
        .optional()
        .openapi({ example: [{ path: 'body.email', message: 'Invalid email address' }] }),
      requestId: z.string().openapi({ example: '6f1c2b1e-3a4d-4f6b-9a51-2b0f6b3f9a10' }),
    }),
  })
  .openapi('ErrorResponse');

/** Wraps a data schema in the `{ success: true, data }` envelope. */
export const successEnvelope = <T extends z.ZodType>(data: T) => z.object({ success: z.literal(true), data });

export const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

export function generateOpenApiDocument() {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Myntra Clone API',
      version: process.env.npm_package_version ?? '0.1.0',
      description:
        'REST API for the Myntra clone. All responses use the envelope `{ success, data }` or `{ success: false, error }`.',
    },
    servers: [{ url: '/api/v1' }],
  });
}
