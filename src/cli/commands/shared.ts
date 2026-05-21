import readline from 'readline';

import chalk from 'chalk';

import { DevTaskError } from '../../models/errors.js';

export function handleError(error: unknown): never {
  if (error instanceof DevTaskError) {
    process.stderr.write(chalk.red(`Error: ${error.message}\n`));
  } else if (error instanceof Error) {
    process.stderr.write(chalk.red(`Error: ${error.message}\n`));
  } else {
    process.stderr.write(chalk.red('Error: An unexpected error occurred.\n'));
  }
  process.exit(1);
}

export async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y');
    });
  });
}

export async function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export function parseId(raw: string): number {
  const id = parseInt(raw.replace(/^#/, ''), 10);
  if (isNaN(id) || id <= 0) {
    process.stderr.write(chalk.red(`Error: Invalid task ID: "${raw}"\n`));
    process.exit(1);
  }
  return id;
}
