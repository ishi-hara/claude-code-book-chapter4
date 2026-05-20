export interface SignalScore {
  value: number;
  reason: string;
}

export interface ScoreBreakdown {
  base: SignalScore;
  deadline: SignalScore;
  blocking: SignalScore;
  staleness: SignalScore;
  context: SignalScore;
}

export interface ScoreResult {
  score: number;
  breakdown: ScoreBreakdown;
  isBlocked: boolean;
}
