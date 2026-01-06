# Laravel ↔ OpenSWE Integration

This document describes the integration flow between Laravel (Bisual backend) and OpenSWE (agentic orchestration engine).

## Architecture Overview

```
Laravel (Orchestrator)
    ↓ (REST API)
OpenSWE (Agentic Engine)
    ↓ (Webhooks)
Laravel (Notifications)
```

## Task Flow

### 1. Task Creation (Laravel → OpenSWE)

**Laravel receives task request:**
- User creates task in Bisual UI
- Laravel prepares task data with project context

**Laravel calls OpenSWE:**
- Endpoint: `POST /api/tasks`
- Payload structure (see API Contract below)

### 2. Domain Context Loading (OpenSWE → Laravel)

**OpenSWE loads domain context:**
- Queries: `GET /api/v1/projects/{project_id}/domain-context?task_description={...}`
- Receives constraints and relevant context
- Applies constraints to task execution

### 3. Task Execution (OpenSWE)

**OpenSWE executes task:**
- Plans solution based on domain constraints
- Executes code in isolated sandbox (Daytona)
- Creates coordinated Pull Requests across repositories
- Monitors progress and handles errors

### 4. Event Notifications (OpenSWE → Laravel)

**OpenSWE sends webhooks:**
- Structured webhooks to Laravel webhook URL
- Events: `task_started`, `task_progress`, `task_completed`, `needs_clarification`, `pr_created`, etc.

### 5. Event Processing (Laravel)

**Laravel processes events:**
- Updates task status in database
- Notifies users via UI/notifications
- Manages business clarifications
- Tracks PR status

## API Contract

### OpenSWE Endpoints

#### POST /api/tasks

Creates a new task for the agentic engine.

**Request:**
```json
{
  "project_id": 123,
  "task_description": "Implement feature X with validation",
  "repositories": [
    {
      "owner": "bisual",
      "repo": "frontend",
      "branch": "develop"
    },
    {
      "owner": "bisual",
      "repo": "backend",
      "branch": "develop"
    }
  ],
  "metadata": {
    "user_id": 456,
    "priority": "high",
    "webhook_url": "https://laravel.bisual.net/api/webhooks/openswe"
  }
}
```

**Response:**
```json
{
  "task_id": "task_abc123",
  "status": "pending",
  "created_at": "2025-01-XXT00:00:00Z"
}
```

#### GET /api/tasks/{task_id}

Gets task status and details.

**Response:**
```json
{
  "task_id": "task_abc123",
  "status": "in_progress",
  "progress": 0.65,
  "current_step": "Implementing backend validation",
  "repositories": [
    {
      "owner": "bisual",
      "repo": "frontend",
      "pr_url": "https://github.com/bisual/frontend/pull/123",
      "pr_status": "open"
    }
  ],
  "created_at": "2025-01-XXT00:00:00Z",
  "updated_at": "2025-01-XXT00:05:00Z"
}
```

#### GET /api/health

Health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2025-01-XXT00:00:00Z"
}
```

### Laravel Endpoints (for OpenSWE to call)

#### GET /api/v1/projects/{project_id}/domain-context

Returns domain context for a project.

**Query Parameters:**
- `task_description` (optional): Task description for semantic search
- `limit` (optional, default: 50): Maximum chunks to return
- `department` (optional): Filter by department
- `source_type` (optional): Filter by source type

**Response:**
```json
{
  "summary": "Executive summary of relevant context...",
  "constraints": [
    "Rule 1: Purchase orders must be approved by manager",
    "Rule 2: Sales require customer validation"
  ],
  "top_chunks": [
    {
      "id": "chunk_123",
      "content": "Context fragment...",
      "source": "reunion_2024_01_15",
      "department": "compras",
      "relevance_score": 0.95
    }
  ],
  "total_chunks_available": 247,
  "query_url": "/api/v1/projects/123/domain-context/chunks?query=..."
}
```

#### GET /api/v1/projects/{project_id}/domain-context/chunks

Returns additional domain context chunks on-demand.

**Query Parameters:**
- `query` (required): Semantic query
- `department` (optional): Filter by department
- `source_type` (optional): Filter by source type
- `limit` (optional, default: 50): Maximum chunks

**Response:**
```json
{
  "chunks": [
    {
      "id": "chunk_456",
      "content": "Additional context...",
      "source": "email_2024_01_20",
      "department": "ventas",
      "relevance_score": 0.88
    }
  ],
  "total": 50
}
```

#### POST /api/webhooks/openswe

Receives webhook events from OpenSWE.

**Request:**
```json
{
  "event_type": "task_progress",
  "task_id": "task_abc123",
  "project_id": 123,
  "data": {
    "status": "planning",
    "progress": 0.3,
    "message": "Generating plan..."
  },
  "timestamp": "2025-01-XXT00:00:00Z"
}
```

## Webhook Events

### Event Types

- **`task_started`**: Task execution has started
  ```json
  {
    "event_type": "task_started",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "status": "started"
    }
  }
  ```

- **`task_progress`**: Task progress update
  ```json
  {
    "event_type": "task_progress",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "status": "in_progress",
      "progress": 0.65,
      "current_step": "Implementing backend validation"
    }
  }
  ```

- **`task_completed`**: Task completed successfully
  ```json
  {
    "event_type": "task_completed",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "status": "completed",
      "repositories": [
        {
          "owner": "bisual",
          "repo": "frontend",
          "pr_url": "https://github.com/bisual/frontend/pull/123",
          "pr_status": "open"
        }
      ]
    }
  }
  ```

- **`task_failed`**: Task failed
  ```json
  {
    "event_type": "task_failed",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "status": "failed",
      "error": "Error message",
      "error_type": "technical"
    }
  }
  ```

- **`needs_clarification`**: Needs business clarification
  ```json
  {
    "event_type": "needs_clarification",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "status": "waiting_clarification",
      "questions": [
        {
          "id": "q1",
          "question": "Should validation be case-sensitive?",
          "context": "Implementing email validation"
        }
      ]
    }
  }
  ```

- **`pr_created`**: Pull Request created
  ```json
  {
    "event_type": "pr_created",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "repository": {
        "owner": "bisual",
        "repo": "frontend"
      },
      "pr_url": "https://github.com/bisual/frontend/pull/123",
      "pr_number": 123,
      "title": "Implement feature X",
      "branch": "feature/implement-x"
    }
  }
  ```

- **`pr_merged`**: Pull Request merged
  ```json
  {
    "event_type": "pr_merged",
    "task_id": "task_abc123",
    "project_id": 123,
    "data": {
      "repository": {
        "owner": "bisual",
        "repo": "frontend"
      },
      "pr_url": "https://github.com/bisual/frontend/pull/123",
      "pr_number": 123
    }
  }
  ```

## Authentication

### OpenSWE → Laravel

- API Key authentication via `Authorization: Bearer {token}` header
- Token configured in OpenSWE environment variables

### Laravel → OpenSWE

- API Key authentication via `Authorization: Bearer {token}` header
- Token configured in Laravel environment variables

## Error Handling

### OpenSWE Errors

- **4xx errors**: Client errors (invalid request, authentication, etc.)
- **5xx errors**: Server errors (retry with exponential backoff)

### Laravel Errors

- **4xx errors**: Client errors (invalid project_id, missing context, etc.)
- **5xx errors**: Server errors (retry with exponential backoff)

## Rate Limiting

- OpenSWE: 100 requests/minute per API key
- Laravel: 200 requests/minute per API key

## Implementation Notes

- All timestamps are in ISO 8601 format (UTC)
- All API responses are JSON
- Webhook delivery is best-effort (implement retry logic)
- Domain context queries are cached for 5 minutes


