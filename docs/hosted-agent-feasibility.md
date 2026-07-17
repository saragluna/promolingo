# Azure AI Foundry hosted-agent feasibility

Assessment date: 2026-07-17

## Conclusion

**Not feasible as a conversion or drop-in replacement for the current Node.js
REST API. The features are only partially feasible as a new Python or C#
implementation with a different API contract.**

Foundry Hosted Agents can run custom agent code and call the Azure services
used by PromoLingo. However, the supported hosted-agent runtimes and protocol
libraries are currently Python and C#, while PromoLingo is an Express/Node.js
application. Hosted agents expose the Responses and/or Invocations protocols
through a dedicated Foundry endpoint; they do not publish the application's
existing REST routes.

Consequently, an Azure CLI script cannot convert `server/` into an equivalent
hosted agent today. Such a script would deploy an unsupported container that
does not implement the hosted-agent runtime contract. The conditional
deployment-script and usage-sample acceptance criteria therefore do not apply.

For the existing API contract, Azure Container Apps or App Service is a better
fit. A hosted-agent proof of concept should be a separate Python or C# rewrite
using the Invocations protocol, followed by corresponding frontend changes.

## Current API capability matrix

The routes are defined in [`server/debug-api.http`](../server/debug-api.http).

| Current feature | Hosted-agent result | Gap or required change |
| --- | --- | --- |
| `GET /health` | Not equivalent | The protocol libraries provide `/readiness` for platform health checks, not the public `/health` contract. |
| `GET /api/poster/styles` | Logic is portable | Represent this as an Invocations operation or keep it in the client; the current route is not exposed. |
| `POST /api/poster/generate` | Business logic is portable after a rewrite | Replace multipart REST with an Invocations/file workflow and reimplement validation, prompt composition, `images.edit`, persistence, and response mapping in Python or C#. |
| `GET /api/menu/languages` | Logic is portable | Represent this as an Invocations operation or keep it in the client. |
| `POST /api/menu/translate` | Business logic is portable after a rewrite | Reimplement the one-image-edit-per-language fan-out and artifact persistence. The built-in image-generation tool accepts text prompts; it does not replace the current reference-image edit calls. |
| `GET /api/speech/token` | Custom code is required | Hosted agents do not provide a Speech-token tool. A rewritten agent could call Azure Speech, but clients must use the Foundry invocation/authentication contract. |
| Downloadable image URLs | Different lifecycle by default | Session files are isolated and temporary. Preserve the existing URL contract by writing to Blob Storage and granting the agent identity access, or redesign clients around the session file APIs. |

## Gaps and hard limits

### API and runtime

- Hosted-agent containers use protocol libraries that serve on port `8088`.
  Responses provides an OpenAI-compatible `/responses` contract; Invocations
  provides arbitrary JSON on `/invocations`. Neither preserves the current
  methods, paths, multipart field names, status codes, or response schemas.
- Official hosted-agent language support is currently Python and C#. There is
  no supported JavaScript/Node.js protocol library, so the Express application
  cannot simply be packaged and registered.
- Invocations is the closer match because poster generation and menu
  translation are structured, non-conversational operations. Clients would
  still need a new operation discriminator and a separate file upload flow.

### Images and artifacts

- The Foundry Agent Service image-generation tool generates an image from a
  text prompt and returns base64 output. It does not expose the multi-reference
  `images.edit` request used by PromoLingo.
- A rewritten hosted agent can call the Azure OpenAI image-edit API directly,
  so poster generation and menu translation are technically implementable.
  Model availability, quotas, supported input formats/sizes, output sizes, and
  content filtering continue to apply independently of the hosted runtime.
- Each session has an isolated persistent filesystem. Compute is deprovisioned
  after 15 minutes idle, and the session is deleted after 30 days of
  inactivity. Session storage is therefore not a durable public artifact
  store. Blob Storage remains necessary for the current downloadable-link
  behavior.

### Authentication and security

- Calls to the hosted-agent endpoint use Microsoft Entra authentication and
  Foundry RBAC. The current server has no equivalent inbound authentication
  requirement, so direct browser clients need a new sign-in and token flow or
  a trusted API facade.
- Every hosted agent receives a dedicated Entra identity. It can call project
  models by default; access to external resources such as Blob Storage and
  Azure Speech requires explicit RBAC.
- Secrets must not be placed in the image or committed configuration. Prefer
  the agent identity and least-privilege RBAC. If the existing account-key SAS
  implementation is retained, inject it through a managed Foundry connection;
  preferably rewrite storage to use a user-delegation SAS with Entra ID.

### Latency, scaling, and cost

- Compute scales per session and is deprovisioned after 15 minutes idle. The
  first request for a new or resumed session includes sandbox provisioning and
  state restoration, adding latency beyond the image-model call.
- Menu translation makes one image-edit call per requested language, so its
  model latency and model cost continue to scale linearly with the number of
  languages.
- Hosted-agent runtime billing is based on CPU and memory consumed by active
  sessions. Each concurrent session gets its own sandbox, so over-allocation
  multiplies runtime cost. Model inference, Blob Storage, networking, and
  Application Insights are additional charges. Prices and quotas are
  subscription-, model-, and region-dependent and should be checked before a
  proof of concept.
- Hosted agents are available only in the regions listed by Microsoft. Model,
  Speech, and storage availability must also overlap with the selected region
  and data-residency requirements.

## Recommendation

1. Keep `server/` for the current product contract and deploy it to a general
   web/container host if removing self-managed infrastructure is the goal.
2. Only pursue Hosted Agents if the managed agent lifecycle is itself a
   requirement. Start with one Python or C# Invocations endpoint for poster
   generation, use Entra identity for downstream calls, and retain Blob
   Storage for durable output.
3. Measure cold-start latency, concurrent-session compute, image-model latency,
   and per-poster/per-language cost before migrating the remaining features.
4. Reassess a direct conversion if Microsoft adds supported Node.js protocol
   libraries or arbitrary REST application hosting.

## Official references

- [Hosted agents overview and limits](https://learn.microsoft.com/azure/foundry/agents/concepts/hosted-agents)
- [Deploy a hosted agent and runtime requirements](https://learn.microsoft.com/azure/foundry/agents/how-to/deploy-hosted-agent)
- [Hosted-agent `azure.yaml` reference](https://learn.microsoft.com/azure/foundry/agents/concepts/azure-yaml-reference)
- [Hosted-agent infrastructure](https://learn.microsoft.com/azure/foundry/agents/concepts/cli-infrastructure)
- [Manage hosted agents](https://learn.microsoft.com/azure/foundry/agents/how-to/manage-hosted-agent)
- [Image-generation tool (preview)](https://learn.microsoft.com/azure/foundry/agents/how-to/tools/image-generation)
- [Azure OpenAI image generation and editing](https://learn.microsoft.com/azure/foundry/openai/how-to/dall-e)
- [Foundry Agent Service pricing](https://azure.microsoft.com/pricing/details/foundry-agent-service/)
