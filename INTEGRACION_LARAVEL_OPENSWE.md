---
name: Integración Completa Laravel-OpenSWE con Frontend Angular
overview: Plan completo que integra backend Laravel-OpenSWE con frontend Angular, incluyendo endpoints, webhooks, chat en tiempo real, pantalla de agentes, integración en ProjectTaskDetail y Product Backlog, y sistema de notificaciones.
todos: []
---

# Plan: Integración Completa Laravel-OpenSWE con Frontend Angular

## Arquitectura de Comunicación Backend

```mermaid
sequenceDiagram
    participant User as Usuario (Bisual UI)
    participant Laravel as Laravel Backend
    participant OpenSWE as OpenSWE Engine
    participant GitHub as GitHub API
    participant Sandbox as Daytona Sandbox

    Note over User,Sandbox: Flujo: Generar Backlog Automático
    User->>Laravel: Generar backlog desde Epic
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: plan)
    OpenSWE->>Laravel: GET /api/webhooks/openswe/projects/{id}/domain-context
    Laravel-->>OpenSWE: Contexto + constraints
    OpenSWE->>GitHub: Leer repos (usando tokens)
    OpenSWE->>OpenSWE: Generar plan con steps
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE-->>Laravel: Plan estructurado (ProjectAgenticPlan)
    Laravel->>Laravel: Crear ProjectTasks (con order, needs_design flag)
    Note over User,Sandbox: Iteraciones de conversación
    User->>Laravel: Evolucionar plan
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: plan, plan_id existente)
    OpenSWE->>OpenSWE: Generar nueva versión del plan
    OpenSWE-->>Laravel: Plan evolucionado (nueva versión)

    Note over User,Sandbox: Flujo: Ejecutar Tarea(s)
    User->>Laravel: Ejecutar tarea(s)
    Laravel->>Laravel: Cargar Application (tokens GitHub)
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: build, project_task_ids)
    OpenSWE->>Laravel: GET /api/webhooks/openswe/projects/{id}/domain-context
    Laravel-->>OpenSWE: Contexto + constraints
    OpenSWE->>OpenSWE: Crear ProjectAgenticExecution (type: build)
    OpenSWE->>OpenSWE: Agrupar tareas por repositorio
    OpenSWE->>GitHub: Leer repos (usando tokens)
    OpenSWE->>Sandbox: Ejecutar código
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE->>Laravel: POST /api/webhooks/openswe/events (task_progress)
    OpenSWE->>OpenSWE: Finalizar ejecución
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE->>Laravel: POST /api/webhooks/openswe/events (task_completed)

    Note over User,Sandbox: Flujo: Revisar (independiente)
    User->>Laravel: Revisar ejecución (humano o OpenSWE)
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: review, execution_id a revisar)
    OpenSWE->>Laravel: GET /api/webhooks/openswe/projects/{id}/review-context
    Laravel-->>OpenSWE: Contexto de revisión
    OpenSWE->>OpenSWE: Crear ProjectAgenticExecution (type: review)
    OpenSWE->>OpenSWE: Revisar trabajo
    OpenSWE->>GitHub: Comentarios generales y en línea
    OpenSWE->>GitHub: Solicitar cambios (si aplica)
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE->>Laravel: POST /api/webhooks/openswe/events (review_completed)
    Laravel->>Laravel: Mover ProjectTask a "done" o "in progress"
    OpenSWE->>OpenSWE: Consolidar cambios por repositorio
    OpenSWE->>GitHub: Crear 1 PR por repositorio (no por tarea)
    OpenSWE->>Laravel: POST /api/webhooks/openswe/events (pr_created)
    Laravel->>Laravel: Guardar eventos en OpenSweEvent

    Note over User,Sandbox: Flujo: Conversación sobre Proyecto
    User->>Laravel: Pregunta sobre proyecto
    Laravel->>OpenSWE: POST /api/projects/{id}/agentic-conversation
    OpenSWE->>Laravel: GET /api/webhooks/openswe/projects/{id}/domain-context
    Laravel-->>OpenSWE: Contexto relevante
    OpenSWE->>OpenSWE: Generar respuesta con contexto
    OpenSWE->>OpenSWE: Crear ProjectAgenticExecution (type: general_conversation)
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE-->>Laravel: Respuesta + conversation_id
    Laravel-->>User: Mostrar respuesta

    Note over User,Sandbox: Flujo: Debug and Propose
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: debug_and_propose)
    OpenSWE->>OpenSWE: Analizar código y proponer mejoras
    OpenSWE->>Laravel: POST /api/webhooks/openswe/project-agentic-executions/{id}/telemetry
    OpenSWE->>Laravel: POST /api/webhooks/openswe/events (debug_completed)
```



## Arquitectura Frontend con Pusher

```mermaid
sequenceDiagram
    participant User as Usuario (Angular)
    participant Laravel as Laravel Backend
    participant Pusher as Pusher (WebSockets)
    participant OpenSWE as OpenSWE Engine
    participant Slack as Slack (Notificaciones)

    Note over User,Slack: Flujo: Chat con Agente
    User->>Laravel: POST /api/v1/project-agentic-executions/{id}/messages
    Laravel->>OpenSWE: POST /api/project-agentic-executions o /api/projects/{id}/agentic-conversation
    OpenSWE->>Laravel: Respuesta
    Laravel->>Laravel: Guardar mensaje en AgenticChatMessage
    Laravel->>Pusher: Broadcast AgenticMessageReceivedEvent a user.{user_id}
    Pusher-->>User: Mensaje del agente
    Note over Laravel,Slack: Si no hay respuesta en 5 min
    Laravel->>Slack: Notificación

    Note over User,Slack: Flujo: Planning Interactivo
    User->>Laravel: Iniciar planning
    Laravel->>OpenSWE: POST /api/project-agentic-executions (type: plan)
    OpenSWE->>Laravel: Plan (markdown + JSON)
    Laravel->>Pusher: Broadcast AgenticPlanUpdatedEvent
    Pusher-->>User: Plan en markdown actualizado
    User->>Laravel: Chat para evolucionar plan
    OpenSWE->>Laravel: Nueva versión del plan
    Laravel->>Pusher: Broadcast plan actualizado
    User->>Laravel: Aceptar plan
    Laravel->>Laravel: Crear ProjectTasks desde JSON usando ProjectTaskRepository
```



## Modelos Laravel (a crear/modificar)

### ProjectAgenticExecution

**Tabla**: `project_agentic_executions`

**Campos**:

- `id` (bigint, primary key)

- `project_id` (bigint, foreign key)

- `title` (string) - Título autogenerado, editable desde frontend

- `type` (enum: general_conversation, plan, build, review, debug_and_propose, product_design)

- `status` (enum: pending, planning, executing, reviewing, completed, failed, waiting_clarification)

- `progress` (integer, 0-100)

- `plan_id` (bigint, nullable, foreign key a project_agentic_plans) - Solo si type="plan"

- `reviewed_execution_id` (bigint, nullable, foreign key a project_agentic_executions) - Solo si type="review"

- `openswe_execution_id` (string, ID de ejecución en OpenSWE)

- `last_message_at` (timestamp, nullable) - Último mensaje/interacción

- `created_at`, `updated_at`, `deleted_at` (timestamps)

**Relaciones**:

- `belongsTo(Project::class)`

- `belongsTo(ProjectAgenticPlan::class, 'plan_id', nullable)`

- `belongsTo(ProjectAgenticExecution::class, 'reviewed_execution_id', nullable)`

- `belongsToMany(ProjectTask::class, 'project_agentic_execution_project_task')` (N:N)

- `hasMany(OpenSweEvent::class)`

- `hasMany(AgenticChatMessage::class)` - Mensajes del chat

- `hasOne(ProjectAgenticPlan::class)` - Un plan viene de una execution type="plan"

**Generación de título**:

- Si `type="plan"`: "Plan: {task_description}" (primeros 50 caracteres)

- Si `type="build"`: "Ejecución: {ProjectTask.code} - {ProjectTask.title}" (si una tarea) o "Ejecución: {count} tareas"

- Si `type="review"`: "Revisión: {reviewed_execution.title}"

- Si `type="debug_and_propose"`: "Debug: {project.name}"

- Si `type="general_conversation"`: "Conversación: {project.name}"

### AgenticChatMessage

**Tabla**: `agentic_chat_messages`**Campos**:

- `id` (bigint, primary key)

- `project_agentic_execution_id` (bigint, foreign key)

- `user_id` (bigint, nullable, foreign key) - Null si es mensaje del agente
- `message` (text)

- `is_from_agent` (boolean)

- `created_at`, `updated_at` (timestamps)

**Relaciones**:

- `belongsTo(ProjectAgenticExecution::class)`

- `belongsTo(User::class, nullable)`

### ProjectAgenticPlan

**Tabla**: `project_agentic_plans`

**Campos**:

- `id` (bigint, primary key)

- `project_id` (bigint, foreign key)

- `project_phase_epic_id` (bigint, nullable, foreign key)

- `project_agentic_execution_id` (bigint, foreign key) - Execution que generó el plan

- `version` (integer, versión/iteración del plan)

- `plan_data` (json, estructura del plan con steps) - JSON para crear ProjectTasks

- `plan_markdown` (text) - Markdown para visualización humana

- `constraints` (json, reglas de negocio aplicadas)

- `openswe_plan_id` (string, ID del plan en OpenSWE)

- `is_accepted` (boolean, default false) - Si el plan fue aceptado y se crearon las tasks

- `created_at`, `updated_at`, `deleted_at` (timestamps)

**Relaciones**:

- `belongsTo(Project::class)`

- `belongsTo(ProjectPhaseEpic::class, nullable)`

- `belongsTo(ProjectAgenticExecution::class)`

- `hasMany(ProjectAgenticExecution::class, 'plan_id')`

### OpenSweEvent

**Tabla**: `openswe_events`**Campos**:

- `id` (bigint, primary key)

- `project_agentic_execution_id` (bigint, foreign key) - SIEMPRE requerido

- `event_type` (string)

- `event_data` (json)

- `interaction_data` (json)

- `created_at`, `updated_at` (timestamps)

**Relaciones**:

- `belongsTo(ProjectAgenticExecution::class)`

### Migración WorkingTime

**Añadir campos a `working_times`**:

- `agentic_tokens` (bigint, nullable)

- `agentic_model` (string, nullable)

- `agentic_currency` (string, nullable)

- `agentic_cost` (decimal(10, 4), nullable)

- `is_agentic` (boolean, default false) - Flag para identificar si es tiempo de agente

## 1. Backend Laravel - Endpoints OpenSWE

### 1.1 Endpoints OpenSWE (ya definidos)

- `POST /api/project-agentic-executions` - Crear execution

- `GET /api/project-agentic-executions/:id` - Obtener execution

- `POST /api/project-agentic-executions/:id/answer` - Responder clarificación

- `GET /api/project-agentic-executions/:id/reviews` - Obtener revisiones

- `POST /api/projects/:id/agentic-conversation` - Conversación general

### 1.2 Endpoints Laravel para OpenSWE

**Todos bajo prefix `/api/webhooks/openswe/` con middleware `OpenSWEApiKeyMiddleware`**:

- `GET /api/webhooks/openswe/projects/{project_id}/domain-context`

- `GET /api/webhooks/openswe/projects/{project_id}/domain-context/chunks`

- `GET /api/webhooks/openswe/projects/{project_id}/review-context`

- `POST /api/webhooks/openswe/project-agentic-executions/{execution_id}/telemetry`

- `POST /api/webhooks/openswe/events`

- `GET /api/webhooks/openswe/applications/{application_id}/github-token`

## 2. Backend Laravel - Endpoints para Frontend

### 2.1 Chat

**POST /api/v1/project-agentic-executions/{execution_id}/messages**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectAgenticExecutionController.php`**Responsabilidades**:

- Enviar mensaje a un agente

- Guardar mensaje en `agentic_chat_messages`

- Enviar a OpenSWE según tipo de execution

- Retornar respuesta del agente

- Emitir evento Pusher

**Payload**:

```json
{
  "message": "Texto del mensaje",
  "metadata": {
    "user_id": 123
  }
}
```



**Response**:

```json
{
  "message_id": 456,
  "agent_response": "Respuesta del agente",
  "execution_updated": true
}
```



**GET /api/v1/project-agentic-executions/{execution_id}/messages**

**Responsabilidades**:

- Obtener historial de mensajes del chat

- Paginado

**Response**:

```json
{
  "messages": [
    {
      "id": 1,
      "message": "Hola",
      "is_from_agent": false,
      "user": {
        "id": 123,
        "name": "Juan"
      },
      "created_at": "2025-01-XXT00:00:00Z"
    },
    {
      "id": 2,
      "message": "Hola, ¿en qué puedo ayudarte?",
      "is_from_agent": true,
      "created_at": "2025-01-XXT00:00:01Z"
    }
  ],
  "pagination": {}
}
```



### 2.2 Pantalla de Agentes

**GET /api/v1/projects/{project_id}/agentic-executions**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectAgenticExecutionController.php`

**Responsabilidades**:

- Listar todas las executions de un proyecto

- Incluir: título, estado, último mensaje, tiempo invertido, ProjectTasks relacionadas

- Filtrado y ordenación

**Query Parameters**:

- `type` (opcional): Filtrar por tipo

- `status` (opcional): Filtrar por estado

- `search` (opcional): Buscar por título, código de tarea, nombre de tarea

**Response**:

```json
{
  "executions": [
    {
      "id": 123,
      "title": "Plan: Implementar autenticación OAuth2",
      "type": "plan",
      "status": "completed",
      "project": {
        "id": 1,
        "name": "Proyecto X"
      },
      "last_message_at": "2025-01-XXT00:00:00Z",
      "time_invested_seconds": 3600,
      "project_tasks": [
        {
          "id": 456,
          "code": "P1",
          "title": "Tarea 1"
        }
      ],
      "created_at": "2025-01-XXT00:00:00Z"
    }
  ]
}
```



**GET /api/v1/project-agentic-executions/{execution_id}**

**Responsabilidades**:

- Obtener detalles completos de una execution
- Incluir eventos, mensajes, plan (si aplica), ProjectTasks

**Response**:

```json
{
  "id": 123,
  "title": "Plan: Implementar autenticación",
  "type": "plan",
  "status": "completed",
  "project": {},
  "plan": {
    "id": 789,
    "version": 1,
    "plan_markdown": "# Plan\n\n1. Step 1\n2. Step 2",
    "plan_data": {
      "steps": [...]
    },
    "is_accepted": false
  },
  "events": [...],
  "messages": [...],
  "project_tasks": [...]
}
```



**PATCH /api/v1/project-agentic-executions/{execution_id}/title**

**Responsabilidades**:

- Actualizar título de una execution

- Validar que el usuario tenga permisos

**Payload**:

```json
{
  "title": "Nuevo título"
}
```



### 2.3 Asignar Agente a ProjectTask

**POST /api/v1/project-tasks/{task_id}/assign-agent**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectTaskController.php` (método nuevo)

**Responsabilidades**:

- Asignar un agente a una ProjectTask

- Crear ProjectAgenticExecution type="build"

- Iniciar ejecución en OpenSWE

**Payload**:

```json
{
  "repositories": [
    {
      "owner": "bisual",
      "repo": "frontend",
      "source_branch": "develop",
      "new_branch_name": "feature/task-123",
      "target_branch": "develop",
      "application_id": 1
    }
  ],
  "metadata": {
    "user_id": 123
  }
}
```



**Response**:

```json
{
  "execution_id": 456,
  "status": "pending"
}
```



### 2.4 Planning en Backlog

**POST /api/v1/project-phases/{phase_id}/agentic-planning**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectPhaseController.php` (método nuevo)

**Responsabilidades**:

- Iniciar planning para un ProjectPhaseEpic o fase completa

- Crear ProjectAgenticExecution type="plan"

**Payload**:

```json
{
  "task_description": "Implementar sistema de notificaciones",
  "project_phase_epic_id": 123,
  "repositories": [...],
  "metadata": {
    "user_id": 456
  }
}
```



**POST /api/v1/project-agentic-plans/{plan_id}/accept**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectAgenticPlanController.php`

**Responsabilidades**:

- Aceptar un plan

- Crear ProjectTasks desde `plan_data` (JSON)

- Usar `ProjectTaskRepository::store()` para cada step

- Marcar plan como `is_accepted = true`

**Response**:

```json
{
  "plan_id": 123,
  "tasks_created": [
    {
      "id": 456,
      "code": "P1",
      "title": "Tarea 1"
    }
  ]
}
```



### 2.5 Resumen de Proyecto

**GET /api/v1/projects/{project_id}/agentic-summary**

**Ubicación**: `bisual/app/Http/Controllers/API/ProjectController.php` (método nuevo)

**Responsabilidades**:

- Retornar dinero invertido en agentes en últimos 30 días

- Agrupar por tipo de execution

**Response**:

```json
{
  "total_cost": 150.50,
  "currency": "USD",
  "period": {
    "from": "2025-01-01",
    "to": "2025-01-31"
  },
  "by_type": {
    "plan": 20.00,
    "build": 100.00,
    "review": 30.50
  },
  "executions_count": 15
}
```



### 2.6 PDF de Working Times

**Modificar**: `bisual/app/Repositories/WorkingTimeRepository.php::getWorkingTimeReportForBusiness()`

**Cambios**:

- Añadir campo `is_agentic` en la query

- Añadir campo `agentic_model`, `agentic_cost`, `agentic_currency` si `is_agentic = true`

- En el sumatorio, NO sumar tiempo si `is_agentic = true`

- Mostrar comentario y tiempo de agentic working times

- Diferenciar visualmente agentic vs trabajador

## 3. Sistema de Notificaciones

### 3.1 Routing de Notificaciones

**Ubicación**: `bisual/app/Services/AgenticNotificationService.php` (nuevo)

**Responsabilidades**:

- Determinar a quién notificar según tipo de execution

- Enviar notificaciones vía Pusher

- Programar notificación a Slack si no hay respuesta en 5 minutos

**Lógica de routing**:

- `type="general_conversation"` + `user_id` presente: Notificar al usuario que inició

- `type="build"`: Notificar al tech lead del proyecto

- `type="plan"` o planning: Notificar al product manager

- `type="review"`: Notificar al tech lead

- `type="product_design"`: Notificar al product designer, si no existe → product manager
- `type="debug_and_propose"`: Notificar al tech lead

**Métodos**:

- `notifyClarification(ProjectAgenticExecution $execution, string $question)`

- `scheduleSlackNotification(ProjectAgenticExecution $execution, int $delayMinutes = 5)`

### 3.2 Eventos Pusher

**Eventos a crear**:

**AgenticMessageReceivedEvent**

- Canal: `user.{user_id}` (privado)

- Payload: `{ execution_id, message, type, question_id? }`

**AgenticExecutionUpdatedEvent**

- Canal: `private-execution-{execution_id}` o `private-project-{project_id}`

- Payload: `{ execution_id, status, progress, updates }`

**AgenticPlanUpdatedEvent**

- Canal: `private-execution-{execution_id}`

- Payload: `{ plan_id, version, plan_markdown, plan_data }`

**Ubicación**: `bisual/app/Events/Agentic*.php`

### 3.3 Notificaciones Chrome/Electron

**Frontend Angular**:

- Usar `Notification API` para Chrome

- Usar `Electron.Notification` para Electron

- Solicitar permisos al usuario

- Mostrar notificación cuando llegue evento Pusher de nuevo mensaje

### 3.4 Notificaciones Slack

**Ubicación**: `bisual/app/Jobs/SendAgenticSlackNotificationJob.php`**Responsabilidades**:

- Enviar notificación a Slack si no hay respuesta en 5 minutos

- Usar `SlackMessageWithDecoding::content()`

- Incluir enlace a la execution en Bisual

## 4. Frontend Angular

### 4.1 Chat Global

**Componente**: `bisual/src/app/components/main/shared/agentic-chat/agentic-chat.component.ts`**Características**:

- Accesible desde cualquier pantalla (excepto modo reunión)

- Botón flotante o sidebar

- Buscador de agentes:

- Por ProjectTask (código, nombre)
- Por proyecto

- Por nombre de execution

- Lista de conversaciones activas

- Chat con historial de mensajes

- Integración con Pusher para recibir mensajes en tiempo real

**Servicios**:

- `AgenticChatService` - Comunicación con Laravel

- `PusherService` - Suscripción a canales Pusher (`user.{user_id}`)

**Rutas**:

- No requiere ruta específica, es componente global

### 4.2 Pantalla de Agentes

**Componente**: `bisual/src/app/components/main/projects/agentic-executions/agentic-executions.component.ts`

**Características**:

- Lista de todas las executions de un proyecto

- Filtros: tipo, estado, búsqueda

- Información mostrada:

- Título (editable)

- Proyecto
- Estado

- Último mensaje

- Tiempo invertido

- ProjectTasks relacionadas

- Click en execution → ver detalles

**Ruta**: `/projects/{project_id}/agentic-executions`

**Componente de Detalle**: `agentic-execution-detail.component.ts`

- Ver eventos

- Ver mensajes del chat
- Ver plan (si type="plan")

- Ver ProjectTasks relacionadas

- Ver progreso y estado

### 4.3 Integración en ProjectTaskDetail

**Componente**: `bisual/src/app/components/main/projects/project-task-detail/project-task-detail.component.ts`

**Cambios**:

- Añadir sección "Agente"

- Botón "Asignar a Agente"
- Si hay execution asociada:

- Mostrar estado

- Botón para abrir chat

- Ver progreso

**Servicio**: `ProjectTaskAgenticService` - Métodos para asignar agente

### 4.4 Integración en Product Backlog

**Componente**: `bisual/src/app/components/main/projects/product-backlog/product-backlog.component.ts`**Cambios**:

- Botón "Iniciar Planning" (por Epic o fase)

- Si hay planning activo:

- Mostrar plan en markdown (visualización)

- Chat interactivo para evolucionar plan

- Ver plan actualizado después de cada respuesta del agente

- Botón "Aceptar Plan" → crea ProjectTasks

- Ver tareas generadas del plan aceptado

**Componente de Planning**: `agentic-planning.component.ts`

- Chat interactivo

- Visualización de plan en markdown

- JSON oculto (solo se usa al aceptar)

- Botones: "Evolucionar Plan", "Aceptar Plan", "Cancelar"

### 4.5 Resumen de Proyecto

**Componente**: `bisual/src/app/components/main/projects/project-summary/project-summary.component.ts`

**Cambios**:

- Añadir sección "Inversión en Agentes (últimos 30 días)"

- Mostrar:

- Coste total

- Desglose por tipo

- Número de executions

**Servicio**: `ProjectAgenticSummaryService`

### 4.6 PDF de Working Times

**Modificar**: Componente/generación de PDF de working times**Cambios**:

- Diferenciar visualmente working times de agente vs trabajador
- Mostrar:

- Si es agente: modelo, tokens, coste, divisa

- Si es trabajador: nombre del usuario

- En sumatorio, excluir tiempo de agentes

### 4.7 Planning Interactivo (Modo Cursor)

**Componente**: `bisual/src/app/components/main/projects/agentic-planning-interactive/agentic-planning-interactive.component.ts`

**Características**:

- Chat en tiempo real

- Plan visible en markdown que se actualiza después de cada respuesta

- JSON oculto (solo para backend al aceptar)

- Interacción conversacional

- Botón "Aceptar" genera las ProjectTasks

**Flujo**:

1. Usuario inicia planning

2. Agente genera plan v1 (markdown + JSON)

3. Usuario ve plan en markdown

4. Usuario chatea para evolucionar

5. Agente genera nueva versión (v2, v3, etc.)

6. Usuario acepta → Laravel crea ProjectTasks desde JSON

## 5. Archivos a Crear/Modificar

### Backend Laravel:

**Modelos**:

- `bisual/app/Models/ProjectAgenticExecution.php` - Con campo `title` y `last_message_at`

- `bisual/app/Models/AgenticChatMessage.php` - Mensajes del chat

- `bisual/app/Models/ProjectAgenticPlan.php` - Con `plan_markdown` y `is_accepted`

- `bisual/app/Models/OpenSweEvent.php`

**Migraciones**:

- `bisual/database/migrations/XXXX_XX_XX_create_project_agentic_executions_table.php` - Con `title` y `last_message_at`

- `bisual/database/migrations/XXXX_XX_XX_create_agentic_chat_messages_table.php`

- `bisual/database/migrations/XXXX_XX_XX_create_project_agentic_plans_table.php` - Con `plan_markdown` y `is_accepted`

- `bisual/database/migrations/XXXX_XX_XX_create_openswe_events_table.php`

- `bisual/database/migrations/XXXX_XX_XX_create_project_agentic_execution_project_task_table.php`

- `bisual/database/migrations/XXXX_XX_XX_add_agentic_fields_to_working_times_table.php` - Con `is_agentic`

**Controladores**:

- `bisual/app/Http/Controllers/API/OpenSWE/OpenSweProjectDomainContextController.php`

- `bisual/app/Http/Controllers/API/OpenSWE/OpenSweProjectAgenticExecutionController.php`

- `bisual/app/Http/Controllers/API/OpenSWE/OpenSweApplicationController.php`

- `bisual/app/Http/Controllers/API/OpenSWE/OpenSweEventController.php`

- `bisual/app/Http/Controllers/API/ProjectAgenticExecutionController.php` - CRUD + chat + título

- `bisual/app/Http/Controllers/API/ProjectAgenticPlanController.php` - Aceptar plan

- `bisual/app/Http/Controllers/API/ProjectTaskController.php` - Método `assignAgent`

- `bisual/app/Http/Controllers/API/ProjectPhaseController.php` - Método `agenticPlanning`

- `bisual/app/Http/Controllers/API/ProjectController.php` - Método `agenticSummary`

**Servicios**:

- `bisual/app/Services/AgenticNotificationService.php` - Routing de notificaciones

- `bisual/app/Services/OpenSweTelemetryService.php`

- `bisual/app/Services/ProjectTaskStatusService.php`

**Jobs**:

- `bisual/app/Jobs/SendAgenticSlackNotificationJob.php` - Notificación Slack después de 5 min

- `bisual/app/Jobs/ProcessOpenSWEEventJob.php`

**Eventos**:

- `bisual/app/Events/AgenticMessageReceivedEvent.php`

- `bisual/app/Events/AgenticExecutionUpdatedEvent.php`

- `bisual/app/Events/AgenticPlanUpdatedEvent.php`

**Repositorios**:

- `bisual/app/Repositories/ProjectAgenticExecutionRepository.php` - Con generación de título

- `bisual/app/Repositories/AgenticChatMessageRepository.php`

- `bisual/app/Repositories/ProjectAgenticPlanRepository.php` - Con creación de ProjectTasks al aceptar

- `bisual/app/Repositories/OpenSweEventRepository.php`

- `bisual/app/Repositories/ProjectDomainContextRepository.php`

- `bisual/app/Repositories/ProjectReviewContextRepository.php`

- `bisual/app/Repositories/WorkingTimeRepository.php` - Modificar PDF para excluir agentes del sumatorio

**Middleware**:

- `bisual/app/Http/Middleware/OpenSWEApiKeyMiddleware.php`

**Canales Pusher**:

- `bisual/routes/channels.php` - Añadir canales:

- `private-execution.{execution_id}`

- `private-project.{project_id}`

**Rutas**:

- `bisual/routes/api.php` - Registrar todas las rutas

### Frontend Angular:

**Componentes**:

- `bisual/src/app/components/main/shared/agentic-chat/agentic-chat.component.ts` - Chat global

- `bisual/src/app/components/main/projects/agentic-executions/agentic-executions.component.ts` - Lista de agentes

- `bisual/src/app/components/main/projects/agentic-execution-detail/agentic-execution-detail.component.ts` - Detalle de agente

- `bisual/src/app/components/main/projects/agentic-planning/agentic-planning.component.ts` - Planning en backlog

- `bisual/src/app/components/main/projects/agentic-planning-interactive/agentic-planning-interactive.component.ts` - Planning interactivo

**Servicios**:

- `bisual/src/app/services/agentic-chat.service.ts`

- `bisual/src/app/services/agentic-execution.service.ts`

- `bisual/src/app/services/project-task-agentic.service.ts`

- `bisual/src/app/services/project-agentic-summary.service.ts`

- `bisual/src/app/services/pusher.service.ts` - Extender para agentic events

**Modificaciones**:

- `project-task-detail.component.ts` - Añadir sección de agente

- `product-backlog.component.ts` - Añadir planning interactivo

- `project-summary.component.ts` - Añadir resumen de agentes

- PDF de working times - Diferenciar agentes

## 6. Flujos Detallados

### 6.1 Chat con Agente

1. Usuario abre chat global

2. Busca agente por ProjectTask, proyecto o nombre
3. Selecciona execution

4. Envía mensaje → Laravel → OpenSWE

5. OpenSWE responde → Laravel guarda mensaje

6. Laravel envía evento Pusher a `user.{user_id}`

7. Angular recibe evento y muestra mensaje

8. Si no hay respuesta en 5 min → Slack notification

### 6.2 Planning Interactivo

1. Usuario en backlog → "Iniciar Planning"

2. Laravel crea ProjectAgenticExecution type="plan"

3. OpenSWE genera plan v1 (markdown + JSON)

4. Angular muestra plan en markdown

5. Usuario chatea para evolucionar

6. OpenSWE genera nueva versión

7. Angular actualiza plan (después de respuesta)

8. Usuario acepta plan

9. Laravel lee JSON de `plan_data`

10. Laravel crea ProjectTasks usando `ProjectTaskRepository::store()`

11. Plan marcado como `is_accepted = true`

### 6.3 Asignar Agente a ProjectTask

1. Usuario en ProjectTaskDetail → "Asignar a Agente"

2. Angular muestra formulario con repositorios

3. Usuario confirma

4. Laravel crea ProjectAgenticExecution type="build"
5. Laravel envía a OpenSWE

6. OpenSWE inicia ejecución

7. Angular muestra progreso vía Pusher

### 6.4 Notificaciones según Tipo

1. OpenSWE envía evento de clarificación

2. Laravel determina destinatario según tipo:

- `general_conversation` + `user_id`: Usuario que inició

- `build`: Tech lead del proyecto

- `plan`: Product manager

- `product_design`: Product designer → Product manager (fallback)

3. Laravel envía evento Pusher a `user.{destinatario_id}`
4. Si no hay respuesta en 5 min → Slack

## 7. Testing

- Unit tests para servicios de notificación

- Integration tests para chat

- Tests para creación de ProjectTasks desde plan

- Tests para routing de notificaciones
- Tests para generación de títulos

- E2E tests para planning interactivo

- Tests para PDF con agentes
- Tests para eventos Pusher

