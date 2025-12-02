

export interface RecruitmentData {
  id: string;
  age: number;
  gender: string;
  education_level: string;
  years_experience: number;
  interview_score: number;
  hired: number; // 0 or 1
  [key: string]: any;
}

export enum ViewState {
  IDLE = 'IDLE',
  DATA_LOADED = 'DATA_LOADED',
  SETUP_COMPLETE = 'SETUP_COMPLETE',
  ANALYZING_BIAS = 'ANALYZING_BIAS',
  EDA_COMPLETE = 'EDA_COMPLETE',
  DISTRIBUTIONS_COMPLETE = 'DISTRIBUTIONS_COMPLETE',
  VISUALIZE_DEMOGRAPHICS_COMPLETE = 'VISUALIZE_DEMOGRAPHICS_COMPLETE',
  INSPECTION_COMPLETE = 'INSPECTION_COMPLETE',
  FAIRNESS_ANALYSIS_COMPLETE = 'FAIRNESS_ANALYSIS_COMPLETE',
  FINAL_REPORT = 'FINAL_REPORT',
  BIAS_MITIGATION_SETUP_COMPLETE = 'BIAS_MITIGATION_SETUP_COMPLETE',
  AIF360_INIT_COMPLETE = 'AIF360_INIT_COMPLETE',
  REWEIGHING_COMPLETE = 'REWEIGHING_COMPLETE',
  ROC_COMPLETE = 'ROC_COMPLETE',
  FAIRNESS_METRICS_COMPLETE = 'FAIRNESS_METRICS_COMPLETE',
  FINAL_COMPARISON_COMPLETE = 'FINAL_COMPARISON_COMPLETE',
  FINAL_CONCLUSION = 'FINAL_CONCLUSION',
}

export interface LogEntry {
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

export interface MetricCardProps {
  title: string;
  value: string;
  delta?: string;
  trend?: 'up' | 'down' | 'neutral';
  description: string;
}

export interface EDAResult {
  shape: { rows: number; columns: number };
  missing_values: { column: string; count: number }[];
  duplicates: number;
  numeric_stats: { feature: string; mean: number; std: number; min: number; max: number; count: number }[];
  categorical_stats: { feature: string; unique: number; top: string; freq: number }[];
}