# PromoLingo

PromoLingo generates promotional restaurant posters from photos and prompts.

## Web

The Next.js frontend lives in [`web/`](web/). It contains the menu translation
and poster generation MVP interface.

## Backend

The Node.js backend that generates posters using Azure AI Foundry lives in
[`server/`](server/). See [`server/README.md`](server/README.md) for setup and
API documentation.

## Microsoft Foundry hosted agent

[`agents/image-generation/`](agents/image-generation/) contains an
`invocations`-protocol Hosted Agent that uses a multimodal reasoning model to
plan the final visual prompt and GPT Image to generate the image. The Node
backend keeps request validation, business prompt composition, and image
storage.
