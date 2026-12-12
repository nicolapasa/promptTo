# PromptToInvoice

Generate an editable invoice draft from an English description and download it as a PDF.

## Run locally

1. Use Node.js 22.17 or newer.
2. Set `OPENAI_API_KEY` in the server process environment. You can also keep an environment file outside the project and run `node --env-file="absolute-path-to-private-env-file" server.mjs`.
3. Run `node server.mjs` if you set the environment variable directly.
4. Open [PromptToInvoice](http://127.0.0.1:3000) in your browser.

The server listens on the loopback interface. Set `PORT` to change the port or `OPENAI_MODEL` to select another model that supports Structured Outputs. The default model is `gpt-5.4-mini`. The app uses the [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create).
