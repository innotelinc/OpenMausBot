# OpenCompany in OpenMaus

OpenCompany is the company: employees, goals, the task queue, approvals, budget,
knowledge and the audit trail. OpenMaus is the chat where the owner directs it.
This integration puts the roster and the controls in one screen and gives every
OpenMaus bot the company's tools through MCP. OpenCompany stays the authority —
the screen cannot approve anything OpenCompany would not approve itself, and an
approval is still bound to the action hash server-side.

```
OpenMaus  ──(MCP tools)──────────────►  openco-mcp  ──►  OpenCompany /api
   │            bots                        │
   └──(GET/POST /api/opencompany)───────────┘
        the Company screen
```

`openco-mcp` holds the one OpenCompany credential. OpenMaus never stores the
console's session cookie and the bridge token never reaches the renderer.

## Configuration

On the OpenMaus server:

```bash
OPENCO_MCP_URL=http://192.168.1.53:8810   # the /mcp suffix is accepted too
OPENCO_MCP_TOKEN=…                        # the bridge's MCP_TOKEN
OPENCO_CONSOLE_URL=https://opencompany.innotel.site   # optional: the "Open console" link
```

Restart the harness. Without `OPENCO_MCP_URL` the Company screen says the
company is not connected instead of showing an empty roster.

## The Company screen

Sidebar → **Company** (`showCompany`). It shows:

- the live counts OpenCompany reports: employees, working, open, completed, blocked;
- every employee with status, authority, current task, **Assign** and **Pause/Resume**;
- pending decisions with **Approve / Reject / Request change**;
- goals and the recent activity trail;
- **Halt all work / Resume company** (two clicks to halt), and **New employee**.

Every button calls `POST /api/opencompany`, which maps a fixed action list onto
`openco-mcp`'s `POST /company/action`; anything not on that list is refused.
Both routes are owner/admin only: one bridge token is the whole company's
authority, so a guest must not borrow it.

## Bots driving the company

`openco-mcp` exposes the company as MCP tools. Register it as an MCP server in
**Plugins → MCP servers → Add server** so the bots can call:

| Tool | Effect |
|---|---|
| `openco_snapshot` | the whole company in one read |
| `openco_list_bots`, `openco_create_bot`, `openco_bot_action` | roster |
| `openco_assign_task`, `openco_task_action`, `openco_list_tasks` | work |
| `openco_submit_brief`, `openco_decide`, `openco_company` | owner loop |
| `openco_goals`, `openco_create_goal`, `openco_update_goal` | goals |
| `openco_set_budget`, `openco_activity`, `openco_deployments` | money and history |
| `openco_knowledge`, `openco_departments`, `openco_routine`, `openco_autonomy` | company setup |
| `openmaus_list_bots`, `openmaus_send` | the reverse bridge |

Paste-ready block (token in the header, as the server expects it):

```json
{
  "mcpServers": {
    "openco": {
      "type": "http",
      "url": "http://192.168.1.53:8810/mcp",
      "headers": { "Authorization": "Bearer <MCP_TOKEN>" }
    }
  }
}
```

A bot's grant is the whole company. Scope it deliberately, and prefer a
dedicated OpenCompany owner session so revoking that session revokes exactly
this access.
