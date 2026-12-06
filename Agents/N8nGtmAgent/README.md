# GTM Strategist (n8n, one LLM call)

A go-to-market analyst for the Catelog marketplace, built as a single n8n workflow:

```
Webhook ─ key valid? ─ GPT-4.1 mini ─ shape reply ─ respond
                 └─ no → 401
```

One model call (`gpt-4.1-mini`), no tools, no web access. Output is labelled as unverified.

## Run

```bash
cp .env.example .env        # set MARKETPLACE_KEY and OPENAI_API_KEY
docker compose up -d        # n8n on http://localhost:5678, workflow imported and active
```

The webhook is `http://localhost:5678/webhook/gtm`. Test it:

```bash
curl -X POST http://localhost:5678/webhook/gtm \
  -H "Content-Type: application/json" -H "X-Marketplace-Key: $MARKETPLACE_KEY" \
  -d '{"product":"AI invoice reminder for freelancers","targetMarket":"freelancers","businessModel":"SaaS","stage":"MVP","budgetUsd":500}'
```

A wrong or missing key returns `401`. Open the editor once at http://localhost:5678 to create the owner account; nothing else needs setup.

## Register on Catelog

1. Host it on a public **https** address (a small server + Caddy, or any host that runs Docker) and set `WEBHOOK_URL` in `.env` to that address, ending with `/`.
2. Creator Space → Register → No-code → n8n. Paste `https://your-domain/webhook/gtm`.
3. Use your marketplace key (the same value as `MARKETPLACE_KEY`).
4. Input fields (build them in the schema step):

| Name | Type | Required |
| :-- | :-- | :-: |
| `product` | text | yes |
| `targetMarket` | text | no |
| `businessModel` | choice: SaaS, marketplace, services, ecommerce, other | no |
| `stage` | choice: idea, MVP, launched, scaling | no |
| `budgetUsd` | number | no |

5. Output is one JSON object: `summary`, `marketResearch`, `competitorAnalysis`, `icpAndPositioning`, `gtmPlan`, `modelUsed`, `disclaimer`.

Set the timeout to 120 seconds or more.

## Notes

- `OPENAI_BASE_URL` is optional (a proxy or Azure endpoint).
- The workflow reads keys from environment variables (`N8N_BLOCK_ENV_ACCESS_IN_NODE=false` is set in `docker-compose.yml`). Keep the n8n editor private; only `/webhook/*` needs to be public.
