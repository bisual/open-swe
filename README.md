<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/docs/logo/dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="apps/docs/logo/light.svg">
    <img src="apps/docs/logo/dark.svg" alt="Open SWE Logo" width="35%">
  </picture>
</div>

<div align="center">
  <h1>Open SWE - An Open-Source Asynchronous Coding Agent</h1>
</div>

Open SWE is an open-source cloud-based asynchronous coding agent built with [LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview). It autonomously understands codebases, plans solutions, and executes code changes across entire repositories—from initial planning to opening pull requests.

> [!TIP]
> Try out Open SWE yourself using our [public demo](https://swe.langchain.com)!
>
> **Note: you're required to set your own LLM API keys to use the demo.**

> [!NOTE]
> 📚 See the **Open SWE documentation files [here](https://github.com/langchain-ai/open-swe/tree/main/apps/docs)**
>
> 💬 Read the **announcement blog post [here](https://blog.langchain.com/introducing-open-swe-an-open-source-asynchronous-coding-agent/)**
>
> 📺 Watch the **announcement video [here](https://youtu.be/TaYVvXbOs8c)**

# Features

![UI Screenshot](./static/ui-screenshot.png)

- 📝 **Planning**: Open SWE has a dedicated planning step which allows it to deeply understand complex codebases and nuanced tasks. You're also given the ability to accept, edit, or reject the proposed plan before it's executed.
- 🤝 **Human in the loop**: With Open SWE, you can send it messages while it's running (both during the planning and execution steps). This allows for giving real time feedback and instructions without having to interrupt the process.
- 🏃 **Parallel Execution**: You can run as many Open SWE tasks as you want in parallel! Since it runs in a sandbox environment in the cloud, you're not limited by the number of tasks you can run at once.
- 🧑‍💻 **End to end task management**: Open SWE will automatically create GitHub issues for tasks, and create pull requests which will close the issue when implementation is complete.


## Local Development Setup

### Prerequisites

- Node.js (version 20 or higher)
- Yarn (version 3.5.1 or higher)
- Git

**Note:** OpenSWE does **NOT** require local databases (PostgreSQL, MySQL) or Redis for its core functionality. However:

**State Storage:**
- The `langgraphjs dev` command starts a **local LangGraph server** that stores thread state and checkpoints
- In development, state is typically stored in SQLite or file-based storage by the LangGraph server
- The web UI queries thread state from this LangGraph server, not from a database directly
- In production, you can use LangGraph Cloud Platform or configure your own state backend

**External Cloud Services:**
- **Daytona** (required): Cloud sandbox service for code execution
- **LangSmith** (optional): For tracing and monitoring
- **LLM APIs**: Anthropic, OpenAI, or Google (at least one required)
- **Firecrawl** (optional): For URL content extraction

### Quick Start

1. **Install dependencies:**
   ```bash
   yarn install
   ```

2. **Set up environment files:**
   ```bash
   # Copy environment example files
   cp apps/web/.env.example apps/web/.env
   cp apps/open-swe/.env.example apps/open-swe/.env
   ```

3. **Configure environment variables:**
   - Edit `apps/open-swe/.env` with your API keys:
     - `DAYTONA_API_KEY` (required) - Get from [Daytona](https://daytona.io)
     - `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` (at least one required)
     - `LANGCHAIN_API_KEY` (optional, for LangSmith tracing)
     - `FIRECRAWL_API_KEY` (optional, for URL extraction)
   - Edit `apps/web/.env` with your GitHub App credentials
   - See [Development Setup Documentation](apps/docs/setup/development.mdx) for detailed configuration

4. **Start development servers:**

   **Terminal 1 - LangGraph Agent:**
   ```bash
   cd apps/open-swe
   yarn dev
   ```
   Starts the LangGraph server at `http://localhost:2024`

   **Terminal 2 - Web Application:**
   ```bash
   cd apps/web
   yarn dev
   ```
   Starts the Next.js web app at `http://localhost:3000`

   **Or from root (runs both):**
   ```bash
   yarn dev
   ```

### How Task State is Stored

OpenSWE uses the **LangGraph server** to manage task state:

- **Development**: When you run `yarn dev`, it starts a local LangGraph server that stores thread state (typically in SQLite or file-based storage)
- **State includes**: Task progress, thread status, checkpoints, and conversation history
- **Web UI**: Queries the LangGraph server via API to display tasks and their status
- **Production**: Can use LangGraph Cloud Platform or configure a custom state backend

**No separate database setup is required** - the LangGraph server handles all state management.

### External Services Required

- **Daytona**: Cloud sandbox service (required for code execution)
- **LLM Provider**: At least one of Anthropic, OpenAI, or Google (required)
- **LangSmith**: Optional, for tracing and debugging
- **Firecrawl**: Optional, for extracting content from URLs

### Additional Commands

- **Build:** `yarn build` - Build all packages
- **Lint:** `yarn lint` - Lint all packages
- **Format:** `yarn format` - Format code with Prettier
- **Test:** `yarn test` - Run unit tests

For detailed setup instructions including GitHub App configuration, see the [Development Setup Documentation](apps/docs/setup/development.mdx).

## Usage

Open SWE can be used in multiple ways:

- 🖥️ **From the UI**. You can create, manage and execute Open SWE tasks from the [web application](https://swe.langchain.com).
- 📝 **From GitHub**. You can start Open SWE tasks directly from GitHub issues simply by adding a label `open-swe`, or `open-swe-auto` (adding `-auto` will cause Open SWE to automatically accept the plan, requiring no intervention from you). For enhanced performance on complex tasks, use `open-swe-max` or `open-swe-max-auto` labels which utilize Claude Opus 4.1 for both planning and programming.

