# PromoLingo

PromoLingo generates promotional restaurant posters from photos and prompts.

## Web

The Next.js frontend lives in [`web/`](web/). It contains the menu translation
and poster generation MVP interface.

## Backend

The Node.js backend that generates posters using Azure AI Foundry lives in
[`server/`](server/). See [`server/README.md`](server/README.md) for setup and
API documentation.

See the [hosted-agent feasibility assessment](docs/hosted-agent-feasibility.md)
for the investigation into replacing this API with an Azure AI Foundry hosted
agent.
