# EU PPWR (2025/40) 50% Empty Space Void-Ratio & Box Fleet Optimizer (`flyinghippo/eu-ppwr-box-empty-space-mcp`)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-xiaomo945-eu-ppwr-box-empty-space-mcp-1512db80/badge.svg)](https://www.tensorblock.co/mcp/servers/github-xiaomo945-eu-ppwr-box-empty-space-mcp-1512db80)

[![Glama MCP Server](https://glama.ai/mcp/servers/xiaomo945/eu-ppwr-box-empty-space-mcp/badges/score.svg)](https://glama.ai/mcp/servers/xiaomo945/eu-ppwr-box-empty-space-mcp)

> 🔍 **Glama MCP Listing & Inspector**: Browse tool schemas, inspect quality checks, or test live via [Glama MCP Inspector](https://glama.ai/mcp/inspector) on [https://glama.ai/mcp/servers/xiaomo945/eu-ppwr-box-empty-space-mcp](https://glama.ai/mcp/servers/xiaomo945/eu-ppwr-box-empty-space-mcp).

Zero-Playwright **Apify Pay-Per-Event (PPE)** Actor & **Model Context Protocol (MCP)** server (`mcpReady: true`) for EU e-commerce brands, Amazon EU sellers, and 3PL warehouses under **Regulation (EU) 2025/40 (PPWR)**. Calculates exact empty-space percentages `(V_pack - V_prod) / V_pack` (counting bubble wrap, air pillows, and paper fill strictly as empty space under Article 24), flags >50% void violations, and picks minimal-waste 3D cartons for Article 10 packaging minimization technical files (applicable August 12, 2026).

- **Free Zero-Upload Browser Tools**: [EU PPWR Void-Fill Box Auditor](https://tryouraitools.com/tools/ppwr-void-fill-auditor/) · [FBA 60-Day Reimbursement Auditor](https://tryouraitools.com/tools/fba-reimbursement-auditor/) · [Compliance Hub](https://tryouraitools.com/kit/)
- **Offline Compliance Packs (One-Time Commercial License)**: [**FBA 60-Day Reimbursement + EU PPWR Kit ($59 Gumroad)**](https://9062378722276.gumroad.com/l/2027-fba-60day-reimbursement-eu-ppwr-kit) · [EU GPSR + PPWR Compliance Pack (Gumroad)](https://9062378722276.gumroad.com/l/eu-gpsr-ppwr-compliance-pack) · [**`BP1` All-Access B2B Suite ($149 Creem)**](https://www.creem.io/product/prod_4IW32tBICwiOF5P6j1QdEG)

## Quick Install in Claude Code / Claude Desktop / Cursor (`mcp.json`)

```json
{
  "mcpServers": {
    "eu-ppwr-box-empty-space-mcp": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mcp.apify.com/?actors=flyinghippo/eu-ppwr-box-empty-space-mcp"]
    }
  }
}
```

Or run locally via stdio without cloud dependencies:

```bash
node src/main.mjs --mcp-stdio
```

## Pay-Per-Event Pricing & MCP Tools

| Tool / PPE Event | Price (USD) | Deterministic 3D Geometry Check |
|---|---|---|
| `actor-start` | `$0.0005` | Actor startup / MCP initialization |
| `ppwr-void-ratio-audit` | `$0.003` | Computes void percentage per SKU, catches Art. 24 void-fill classification mistakes, and flags >50% empty-space risks |
| `box-fleet-optimizer` | `$0.005` | Matches SKUs across 6 orthogonal rotations against your carton catalog to cut wasted air volume and freight dimensional weight |

## Offline Compliance Kits & Notice

- Offline EU Compliance Suites ($59 PPWR / $49–$149 Vaults): https://tryouraitools.com/kit/
- 100% deterministic 3D geometry & regulatory rule mapping; verify national Member State packaging producer obligations locally.

## Local Verification

```bash
npm test
```
