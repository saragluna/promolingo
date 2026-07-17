import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const serverTemplateUrl = new URL('../../cloud-deploy/promolingo-server.json', import.meta.url);

test('server cloud deployment configures every model-facing backend capability', () => {
  const template = JSON.parse(readFileSync(serverTemplateUrl, 'utf8'));
  const container = template.resources[0].properties.template.containers[0];
  const environment = new Map(container.env.map((entry) => [entry.name, entry]));

  assert.equal(template.parameters.imageGenerationProvider.defaultValue, 'hosted-agent');
  assert.equal(environment.get('AZURE_OPENAI_CHAT_DEPLOYMENT')?.value, 'gpt-5.6-sol');
  assert.equal(environment.get('FOUNDRY_IMAGE_AGENT_TIMEOUT_MS')?.value, '230000');
  assert.ok(environment.has('FOUNDRY_IMAGE_AGENT_ENDPOINT'));
});
