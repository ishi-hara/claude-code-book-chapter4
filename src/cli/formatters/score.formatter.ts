import chalk from 'chalk';

import { ScoreBreakdown, ScoreResult } from '../../models/score.model.js';

export function formatScoreBreakdown(result: ScoreResult): string {
  const { breakdown } = result;
  const lines: string[] = [
    chalk.dim('  Score Breakdown:'),
    formatSignal('  base      ', breakdown.base),
    formatSignal('  deadline  ', breakdown.deadline),
    formatSignal('  blocking  ', breakdown.blocking),
    formatSignal('  staleness ', breakdown.staleness),
    formatSignal('  context   ', breakdown.context),
  ];
  return lines.join('\n');
}

function formatSignal(label: string, signal: ScoreBreakdown[keyof ScoreBreakdown]): string {
  const value = String(signal.value).padStart(3);
  return `${chalk.dim(label)}: ${chalk.yellow(value)}  ${chalk.dim(signal.reason)}`;
}
