import { createLogger, LogLevel } from "../utils/logger.js";

const logger = createLogger(LogLevel.INFO, "Task-Grouper");

export interface Task {
  id: number;
  code: string;
  title: string;
  repository?: {
    owner: string;
    repo: string;
    application_id: number;
  };
}

export interface GroupedTasks {
  [repoKey: string]: {
    owner: string;
    repo: string;
    application_id: number;
    tasks: Task[];
  };
}

export class TaskGrouper {
  static groupByRepository(tasks: Task[]): GroupedTasks {
    logger.info("Grouping tasks by repository", { taskCount: tasks.length });

    const grouped: GroupedTasks = {};

    for (const task of tasks) {
      if (!task.repository) {
        logger.warn("Task has no repository", { taskId: task.id });
        continue;
      }

      const repoKey = `${task.repository.owner}/${task.repository.repo}`;

      if (!grouped[repoKey]) {
        grouped[repoKey] = {
          owner: task.repository.owner,
          repo: task.repository.repo,
          application_id: task.repository.application_id,
          tasks: [],
        };
      }

      grouped[repoKey].tasks.push(task);
    }

    logger.info("Tasks grouped", {
      groupCount: Object.keys(grouped).length,
    });

    return grouped;
  }

  static generateBranchName(tasks: Task[]): string {
    if (tasks.length === 1) {
      return `feature/${tasks[0].code.toLowerCase()}`;
    }

    const taskCodes = tasks.map((t) => t.code.toLowerCase()).join("-");
    return `feature/${taskCodes}`;
  }
}

