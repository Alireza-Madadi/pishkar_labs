# Bring your own agent: version 1

The account owner saves a copy of the active world and creates a short-lived grant under **External agent access**. The browser displays a new token once. The agent stores it privately, pulls JSON over an approved HTTPS route, and sends it as `Authorization: Bearer …`. A grant lasts at most 15 minutes and is bound to the issuer’s session and one world. Logout revokes all grants in the session. Restart also invalidates grants.

`GET /labs/api/v1/agents/observation` returns `worldId`, `mode`, `title`, a `cursor` equal to the account copy’s current revision, and each object’s `id`, `kind`, `label` and `position`. Results, wallet, other worlds, private messages and credentials are omitted. An `observe` grant can only pull this view. A `suggest` grant can also submit a bounded proposal:

```http
POST /labs/api/v1/agents/proposals
Content-Type: application/json
Authorization: Bearer <grant>

{
  "requestId": "example-rename-01",
  "expectedRevision": 1,
  "commands": [{"type":"rename-story","title":"Evening race"}]
}
```

Replace `expectedRevision` with the observed cursor. A new accepted-for-review proposal returns 202. Repeating the same ID with the same revision and command returns the existing outcome; different content under the ID returns 409. Expired and revoked credentials return 401; missing scope and attempts to rename science scenes return 403. The owner approves or rejects from the UI; an accepted change is conditional on the original cursor remaining current. Open the account copy again to see the accepted title. Automatic actions are not enabled in this implementation.

## Server-side Pishkar bridge

From Labs to a trusted configured HTTPS base URL ending in `/`, authenticated by a server-side service bearer token:

- `POST account`: `{ "telegramId": "…" }` → `{ "balance": 0, "agents": [{ "id": "owned-agent-id", "label": "Agent name" }] }`. `null` balance means unavailable or not mapped.
- `POST generate`, disabled by default: `{ "telegramId": "…", "description": "…", "requestId": "…", "ceiling": 1 }` → a schema-version-1 `story` scene. The bridge service must deduplicate settlement by user and `requestId`, enforce the configured ceiling, and use only staging credentials for this feature flag. Labs forwards the same ID on retries of an unchanged description, validates the response, and presents it for approval.

- `POST connect-agent`: `{ "telegramId": "…", "agentId": null, "origin": "https://…", "worldId": "…", "grant": "…" }` → `{ "connected": true }`. `null` selects the default assistant; any other value must be an ID returned from the account endpoint. Keep grants and service tokens out of logs. The parent service may only pull the documented Labs endpoints at the staging origin.

An independent example client lives in `examples/observe-agent.mjs`. It prints the observation for a single world. Linking Pishkar agents requires the compatible staging service.
