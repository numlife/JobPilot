import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  ApiErrorBodySchema,
  FieldDescriptorSchema,
  GenerateRequestSchema,
  GenerateResponseSchema,
  MatchRequestSchema,
  MatchResponseSchema,
  ProfileSummarySchema,
} from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(here, '../schema');

const targets: Record<string, z.ZodType> = {
  'field-descriptor': FieldDescriptorSchema,
  'match-request': MatchRequestSchema,
  'match-response': MatchResponseSchema,
  'generate-request': GenerateRequestSchema,
  'generate-response': GenerateResponseSchema,
  'api-error': ApiErrorBodySchema,
  'profile-summary': ProfileSummarySchema,
};

mkdirSync(outputDir, { recursive: true });

for (const [name, schema] of Object.entries(targets)) {
  const jsonSchema = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
  });
  const document = {
    $id: `https://jobpilot.local/schema/${name}.schema.json`,
    ...jsonSchema,
  };
  writeFileSync(
    resolve(outputDir, `${name}.schema.json`),
    `${JSON.stringify(document, null, 2)}\n`,
  );
}

console.log(`generated ${Object.keys(targets).length} schema files -> ${outputDir}`);
