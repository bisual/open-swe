# Environment Variables

This document lists all required and optional environment variables for the OpenSWE integration with Laravel.

## OpenSWE Environment Variables

### Required

- `LARAVEL_API_URL`: URL of the Laravel backend API (e.g., `http://localhost:8000`)
- `OPENSWE_API_KEY`: API key for authenticating with Laravel (must match Laravel's `OPENSWE_API_KEY`)

### Optional

- `NODE_ENV`: Environment mode (`development` or `production`)
- `LANGGRAPH_API_URL`: LangGraph server URL (default: `http://localhost:2024`)

## Laravel Environment Variables

### Required

- `OPENSWE_API_URL`: URL of the OpenSWE API (e.g., `http://localhost:2024`)
- `OPENSWE_API_KEY`: API key for OpenSWE to authenticate with Laravel
- `OPENAI_API_KEY`: OpenAI API key for embeddings and LLM operations
- `OPENAI_EMBEDDING_MODEL`: OpenAI embedding model (default: `text-embedding-3-small`)

### Optional

- `PUSHER_APP_ID`: Pusher app ID for real-time updates
- `PUSHER_APP_KEY`: Pusher app key
- `PUSHER_APP_SECRET`: Pusher app secret
- `PUSHER_APP_CLUSTER`: Pusher cluster (e.g., `eu`)

## Example .env Configuration

### OpenSWE (.env)

```env
LARAVEL_API_URL=http://localhost:8000
OPENSWE_API_KEY=your-secret-key-here
NODE_ENV=development
```

### Laravel (.env)

```env
OPENSWE_API_URL=http://localhost:2024
OPENSWE_API_KEY=your-secret-key-here
OPENAI_API_KEY=sk-...
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

PUSHER_APP_ID=your-pusher-app-id
PUSHER_APP_KEY=your-pusher-app-key
PUSHER_APP_SECRET=your-pusher-app-secret
PUSHER_APP_CLUSTER=eu
```

