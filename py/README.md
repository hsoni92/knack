# Python (stub)

Knack no longer ships long-running Python services (LiteLLM proxy, ML tools, MCP helpers). This directory is kept so you can add Python utilities later:

```bash
cd py && uv sync
```

Use `runPyScript()` from `js/common.js` to invoke scripts under `py/` when you add them.