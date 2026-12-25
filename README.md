# Customer Support Agent with Human in the Loop Demo

[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![NextJS](https://img.shields.io/badge/Built_with-NextJS-blue)
![OpenAI API](https://img.shields.io/badge/Powered_by-OpenAI_API-orange)

This repository contains a NextJS demo app of a Customer Service with a Human in the loop (HITL) use case built on top of the [Responses API](https://platform.openai.com/docs/api-reference/responses).
It leverages the [file search](https://platform.openai.com/docs/guides/tools-file-search) built-in tool and implements 2 views of a chat interface: one for the customer, and one for the human agent.

This demo is an example flow where a human agent would be assisted by an AI agent to answer customer questions, while staying in control of sensitive actions.

![screenshot](./public/screenshot.jpg)

Features:

- Multi-turn conversation handling
- File search tool
- Vector store creation & file upload for use with the file search
- Knowledge base display
- Function calling
- Streaming suggested responses
- Suggested actions to execute tool calls
- Auto-execution of tool calls for non-sensitive actions

Feel free to customize this demo to suit your specific use case.

## How to use

Use Node.js 24 or newer with npm. The demo has no authentication. Run it locally and keep your API key on the server.

1. Clone the repository and install the locked dependencies.

   ```sh
   git clone https://github.com/openai/openai-support-agent-demo.git
   cd openai-support-agent-demo
   npm ci
   ```

2. [Create an API key](https://platform.openai.com/docs/quickstart) and set `OPENAI_API_KEY` in your environment or in a local `.env.local` file. See [.env.example](.env.example).

3. Run `npm run dev` and open [the demo](http://localhost:3000). Chat and function calling work without a vector store.

4. To enable file search, open [the initializer](http://localhost:3000/init_vs). It creates a new vector store and uploads the Markdown files from `public/faq` and `public/knowledge_base` to OpenAI. Only include content you intend to upload. Set `VECTOR_STORE_ID` in `.env.local` to the returned ID (including its `vs_` prefix), then restart the server. Leave it empty to disable file search. API and storage charges may apply.

## Development and testing

Use TypeScript and ES modules throughout the project. Node.js 24 runs the unit tests and local OpenAI test server directly. Use explicit `.ts` extensions for relative imports in code that Node runs directly, and `import type` for types.

The checks run without an OpenAI API key. The Playwright suite starts the production server and a local OpenAI test server on ports 3123 and 3124. It exercises the SDK, browser flows, and API routes without contacting OpenAI.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium --only-shell
npm run test:e2e
```

Use `npm run format` to apply Biome fixes. GitHub Actions checks pull requests and pushes to main, including a dependency audit. CodeQL scans the app and workflows on pull requests, pushes to main, and weekly. The security workflow audits the entire lockfile on each run and also checks for newly introduced vulnerabilities when the GitHub dependency review API is available.

## Demo Flow

With file search enabled, try questions about the knowledge base.

Example questions:

- What is the return policy?
- How do I return a product?
- How can I cancel an order?

When an answer is generated, it will be displayed as a suggested response for the customer support representative.
In the agent view, you can edit the message or send it as is.

Sending a reply leaves suggested actions pending. To run one, open the action, review or edit its values, and click **Confirm**. The agent can expand the approved action to check the submitted values and result, even if the next draft fails. The customer sees only the messages the agent sends.

You can also click on the "Relevant articles" to see the corresponding articles in the knowledge base or FAQ.

You can then continue the conversation as the user.

You can ask for help to trigger actions.

Example questions:

- Help me cancel order ORD1001 => Should suggest the `cancel_order` action
- Help me reset my password => Should suggest the `reset_password` action
- Give me a list of my past orders => Should trigger the execution of `get_order_history`

### End-to-end demo flow

1. Ask as the user "How can I cancel my order?"
2. Confirm the suggested response
3. Ask as the user "Help me cancel order ORD1001"
4. Confirm the suggested response
5. Confirm the suggested action to cancel the order
6. Confirm the suggested response

### Limitations

Note that the functions that are executed are just placeholders and are not actually modifying any data, so the actions will not have any effect. For example, calling `cancel_order` won't change the status of the order.

## Customization

The demo uses [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) with medium reasoning effort.

To customize this demo you can:

- Edit prompts, initial message and model in `config/constants.ts`
- Edit tool schemas and the list of automatically executed functions in `config/tools-list.ts`
- Edit the demo API calls in `config/functions.ts`
- (optional) Edit the demo data in `config/demoData.ts`

You can also customize the endpoints in the `app/api` folder to call your own backend or external services.

If you want to use this code repository as a starting point for your own project in production, please note that this demo is not production-ready and that you would need to implement safety measures such as input guardrails, user authentication, etc.

## Contributing

You are welcome to open issues or submit PRs to improve this app, however, please note that we may not review all suggestions.

## License

This project is licensed under the MIT License. See the LICENSE file for details.

## HO HO HO! MERRY CHRISTMASS!
<!-- advisory-L2 -->
