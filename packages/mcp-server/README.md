# @newcommerce/esign-mcp

MCP server that gives any MCP-compatible AI agent (Claude Desktop, Claude Code, etc.) the ability to orchestrate e-signing via [esign.newcommerce.no](https://esign.newcommerce.no).

## Install

```bash
npm install -g @newcommerce/esign-mcp
```

## Claude Desktop config

`~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "esign": {
      "command": "esign-mcp",
      "env": {
        "ESIGN_API_BASE_URL": "https://esign.newcommerce.no/api/v1",
        "ESIGN_DEFAULT_SENDER_EMAIL": "you@example.com"
      }
    }
  }
}
```

## Tools

- `create_signing_request` — kick off a new signing flow.
- `get_signing_status` — see progress (needs sender_lookup_token).
- `cancel_signing_request` — cancel before completion.

The signed PDF is delivered only by email. To process it from an AI agent, use a Gmail/IMAP MCP server to fetch the attachment from the recipient's inbox.

The flow: agent calls `create_signing_request` → the sender gets a confirmation email, opens the link, reviews the document and clicks **Bekreft** → signers receive invitations → when all signers sign, the final PDF is emailed to everyone and all data is immediately deleted from our servers.

> Only the sender can confirm. The confirmation link is in the email and is not in the API response. To open the link shows a preview; the invitations go out when the sender clicks **Bekreft**, so link prefetchers and email scanners cannot release them.
