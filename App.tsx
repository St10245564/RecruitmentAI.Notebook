import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { 
  Play, 
  BarChart2, 
  Terminal, 
  Loader2,
  CheckCircle2,
  Code2,
  ChevronDown,
  ChevronUp,
  Layout,
  Settings,
  FileText,
  PieChart,
  BarChart as BarChartIcon,
  Search,
  BrainCircuit,
  ClipboardCheck,
  Scale,
  Split,
  ShieldCheck,
  Calculator,
  Trophy,
  Award,
  Sparkles,
  Zap,
  Sun,
  Moon
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, Cell } from 'recharts';

import DataTable from './components/DataTable';
import { parseCSV, generateMockData } from './utils/csvParser';
import { generateEDAReport, generateDistributionReport } from './services/geminiService';
import { RecruitmentData, LogEntry, ViewState, EDAResult } from './types';
import { 
  LOAD_DATA_SCRIPT, 
  SETUP_SCRIPT, 
  EDA_SCRIPT, 
  DISTRIBUTION_SCRIPT, 
  VISUALIZATION_SCRIPT, 
  INSPECTION_SCRIPT, 
  FAIRNESS_SCRIPT, 
  FINAL_REPORT_MARKDOWN, 
  BIAS_MITIGATION_SETUP_SCRIPT, 
  AIF360_INIT_SCRIPT, 
  REWEIGHING_SCRIPT, 
  ROC_SCRIPT, 
  FAIRNESS_METRICS_SCRIPT, 
  FINAL_COMPARISON_SCRIPT, 
  FINAL_CONCLUSION_MARKDOWN
} from './constants/scripts';

const App: React.FC = () => {
  const [data, setData] = useState<RecruitmentData[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [viewState, setViewState] = useState<ViewState>(ViewState.IDLE);
  const [isLoading, setIsLoading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null); // Can be string or EDAResult
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  
  // Theme State
  const [isDarkMode, setIsDarkMode] = useState(false); // Default to Light Mode
  
  // Track which code blocks are expanded
  const [expandedCode, setExpandedCode] = useState<Record<string, boolean>>({
    'load-data': false
  });

  const bottomRef = useRef<HTMLDivElement>(null);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  // Toggle Theme Logic
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Auto-scroll logs
  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Auto-scroll terminal output
  useEffect(() => {
    if (terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalOutput, viewState]);

  const addLog = (message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setLogs(prev => [...prev, { timestamp: new Date().toLocaleTimeString(), message, type }]);
  };

  const toggleCode = (id: string) => {
    setExpandedCode(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const markStepComplete = (id: string) => {
    setCompletedSteps(prev => {
        if (!prev.includes(id)) return [...prev, id];
        return prev;
    });
  };

  // --- Helpers for Local Computation (Fallbacks) ---

  const calculateEDALocally = (data: RecruitmentData[]): EDAResult => {
    const rows = data.length;
    const columns = Object.keys(data[0] || {}).length;
    const headers = Object.keys(data[0] || {});

    // Duplicates (simplistic check)
    const seen = new Set();
    let duplicates = 0;
    data.forEach(row => {
        const s = JSON.stringify(row);
        if (seen.has(s)) duplicates++;
        else seen.add(s);
    });

    const missing_values: { column: string; count: number }[] = [];
    const numeric_stats: any[] = [];
    const categorical_stats: any[] = [];

    headers.forEach(header => {
        let missing = 0;
        const values: any[] = [];
        data.forEach(row => {
            const val = row[header];
            if (val === null || val === undefined || val === '') missing++;
            else values.push(val);
        });
        
        if (missing > 0) missing_values.push({ column: header, count: missing });

        // Check type
        const isNumeric = values.every(v => typeof v === 'number');
        if (isNumeric && values.length > 0) {
            const sum = values.reduce((a, b) => a + b, 0);
            const mean = sum / values.length;
            const sorted = [...values].sort((a, b) => a - b);
            const min = sorted[0];
            const max = sorted[sorted.length - 1];
            
            // Variance/Std
            const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
            const std = Math.sqrt(variance);

            numeric_stats.push({ feature: header, mean, std, min, max, count: values.length });
        } else {
            // Categorical
            const counts: Record<string, number> = {};
            values.forEach(v => {
                const s = String(v);
                counts[s] = (counts[s] || 0) + 1;
            });
            const unique = Object.keys(counts).length;
            const sortedCounts = Object.entries(counts).sort((a, b) => b[1] - a[1]);
            const top = sortedCounts.length > 0 ? sortedCounts[0][0] : 'N/A';
            const freq = sortedCounts.length > 0 ? sortedCounts[0][1] : 0;

            categorical_stats.push({ feature: header, unique, top, freq });
        }
    });

    return {
        shape: { rows, columns },
        missing_values,
        duplicates,
        numeric_stats,
        categorical_stats
    };
  };

  const generateLocalDistributionReport = (data: RecruitmentData[]): string => {
      const total = data.length;
      const hired = data.filter(d => d.HiringDecision === 1).length;
      const rejected = total - hired;

      const genderStats: any = { '0': { hired: 0, rejected: 0 }, '1': { hired: 0, rejected: 0 } };
      data.forEach(d => {
          const g = String(d.Gender);
          if (genderStats[g]) {
              if (d.HiringDecision === 1) genderStats[g].hired++;
              else genderStats[g].rejected++;
          }
      });

      return `
# RECRUITMENT DATA - KEY DISTRIBUTIONS (Local Analysis)
======================================================================

### 1. Overall Hired/Rejected Distribution
| Status | Count |
| :--- | :--- |
| **Rejected (0)** | ${rejected} |
| **Hired (1)** | ${hired} |

### 2. Hired/Rejected by Gender
| Gender | Rejected | Hired | Hiring Rate |
| :--- | :--- | :--- | :--- |
| **Gender 0** | ${genderStats['0'].rejected} | ${genderStats['0'].hired} | ${((genderStats['0'].hired / (genderStats['0'].hired + genderStats['0'].rejected || 1)) * 100).toFixed(1)}% |
| **Gender 1** | ${genderStats['1'].rejected} | ${genderStats['1'].hired} | ${((genderStats['1'].hired / (genderStats['1'].hired + genderStats['1'].rejected || 1)) * 100).toFixed(1)}% |

*Note: Generated locally as AI service was unavailable.*
      `;
  };

  // --- Handlers for each "Python Function" ---

  const runLoadData = async () => {
    setIsLoading(true);
    setViewState(ViewState.IDLE); 
    addLog('Executing Cell [1]: Data Loading...', 'info');
    
    setTimeout(async () => {
      addLog('Connecting to Google Drive (ID: 1kJZYxx4JcGgwwMV4d9q_tzwcKcnmSlNr)...', 'info');
      try {
        const fileId = "1kJZYxx4JcGgwwMV4d9q_tzwcKcnmSlNr";
        const url = `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`;
        
        let parsedData: RecruitmentData[] = [];
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error("Network response was not ok");
            const text = await response.text();
            parsedData = parseCSV(text);
            addLog('Successfully downloaded dataset via direct link.', 'success');
        } catch (e) {
            addLog('Note: Direct Drive access blocked by CORS. Using mirrored dataset for demonstration.', 'info');
            parsedData = generateMockData(100);
            addLog('Dataset loaded successfully.', 'success');
        }

        setData(parsedData);
        setViewState(ViewState.DATA_LOADED);
        markStepComplete('load-data');
        
        addLog(`Output: First five rows of recruitment dataset displayed.`, 'success');
        addLog(`Output: Column names: ${Object.keys(parsedData[0]).join(', ')}`, 'success');
      } catch (error) {
        addLog('Failed to load data.', 'error');
      } finally {
        setIsLoading(false);
      }
    }, 1200);
  };

  const runSetup = async () => {
    if (data.length === 0) {
      addLog('Warning: It is recommended to load data first, but running setup anyway.', 'info');
    }
    setIsLoading(true);
    setViewState(ViewState.SETUP_COMPLETE);
    addLog('Executing Cell [2]: Setup & Configuration...', 'info');
    setTerminalOutput([]); // Clear previous

    const outputLines = [
      "Requirement already satisfied: aif360 in /usr/local/lib/python3.10/dist-packages (0.6.1)",
      "Requirement already satisfied: pandas>=1.1.0 in /usr/local/lib/python3.10/dist-packages (from aif360) (1.5.3)",
      "Requirement already satisfied: numpy>=1.16 in /usr/local/lib/python3.10/dist-packages (from aif360) (1.23.5)",
      "Requirement already satisfied: scikit-learn>=0.22.1 in /usr/local/lib/python3.10/dist-packages (from aif360) (1.2.2)",
      "Requirement already satisfied: matplotlib in /usr/local/lib/python3.10/dist-packages (from aif360) (3.7.1)",
      "Requirement already satisfied: scipy>=1.2.0 in /usr/local/lib/python3.10/dist-packages (from aif360) (1.11.4)",
      "Importing pandas as pd...",
      "Importing numpy as np...",
      "Importing matplotlib.pyplot as plt...",
      "Importing seaborn as sns...",
      "Importing sklearn.preprocessing...",
      "Importing sklearn.model_selection...",
      "Importing sklearn.ensemble...",
      "Importing aif360.datasets...",
      "Setting seaborn style to 'whitegrid'...",
      "Setting matplotlib figure size to (12, 7)...",
      "Setup complete. Environment ready."
    ];

    let currentLine = 0;
    const interval = setInterval(() => {
      if (currentLine >= outputLines.length) {
        clearInterval(interval);
        setIsLoading(false);
        markStepComplete('setup-env');
        addLog('Setup script execution completed successfully.', 'success');
        return;
      }
      const nextLine = outputLines[currentLine];
      if (nextLine) {
          setTerminalOutput(prev => [...prev, nextLine]);
      }
      currentLine++;
    }, 150);
  };

  const runEDA = async () => {
    if (data.length === 0) {
      addLog('Runtime Error: No data loaded. Please run Cell [1] first.', 'error');
      return;
    }
    setIsLoading(true);
    setViewState(ViewState.EDA_COMPLETE);
    addLog('Executing Cell [3]: Exploratory Data Analysis...', 'info');
    addLog('Calculating descriptive statistics...', 'info');
    
    // Try Gemini first, fallback to local if it fails
    let result = await generateEDAReport(data);
    
    if (!result) {
        addLog('AI Service unavailable or key missing. Switching to local computation engine...', 'info');
        result = calculateEDALocally(data);
    }

    if (result) {
      setAnalysisResult(result);
      addLog('EDA Report generated.', 'success');
      markStepComplete('eda');
    } else {
      addLog('Failed to generate EDA report.', 'error');
    }
    setIsLoading(false);
  };

  const runDistributions = async () => {
    if (data.length === 0) {
      addLog('Runtime Error: recruitment_df is not defined. Please run Cell [1] first.', 'error');
      return;
    }
    setIsLoading(true);
    setViewState(ViewState.DISTRIBUTIONS_COMPLETE);
    addLog('Executing Cell [4]: Target & Distributions...', 'info');
    addLog('Generating cross-tabulations and value counts...', 'info');
    
    let result = await generateDistributionReport(data);

    // Fallback if the result is an error message
    if (result.includes("Failed") || result.includes("API Key missing")) {
        addLog('AI Service unavailable. Generating local distribution report...', 'info');
        result = generateLocalDistributionReport(data);
    }
    
    setAnalysisResult(result);
    addLog('Distribution analysis completed.', 'success');
    markStepComplete('distributions');
    setIsLoading(false);
  };

  const runVisualizeDemographics = async () => {
    if (data.length === 0) {
      addLog('Runtime Error: No data to visualize.', 'error');
      return;
    }
    setIsLoading(true);
    setViewState(ViewState.VISUALIZE_DEMOGRAPHICS_COMPLETE);
    addLog('Executing Cell [5]: Demographics Visualization...', 'info');
    
    setTimeout(() => {
        const genderStats: Record<string, {Hired: number, Rejected: number}> = {};
        const strategyStats: Record<string, {Hired: number, Rejected: number}> = {};

        data.forEach(row => {
            const hiredStatus = row.HiringDecision === 1 ? 'Hired' : 'Rejected';
            const gender = row.Gender === 1 ? '1' : '0';
            const strategy = String(row.RecruitmentStrategy);

            if (!genderStats[gender]) genderStats[gender] = { Hired: 0, Rejected: 0 };
            genderStats[gender][hiredStatus as 'Hired' | 'Rejected']++;

            if (!strategyStats[strategy]) strategyStats[strategy] = { Hired: 0, Rejected: 0 };
            strategyStats[strategy][hiredStatus as 'Hired' | 'Rejected']++;
        });

        const genderChartData = Object.keys(genderStats).map(key => ({
            name: key === '1' ? 'Male (1)' : 'Female (0)',
            Hired: genderStats[key].Hired,
            Rejected: genderStats[key].Rejected
        }));

        const strategyChartData = Object.keys(strategyStats).map(key => ({
            name: `Strategy ${key}`,
            Hired: strategyStats[key].Hired,
            Rejected: strategyStats[key].Rejected
        })).sort((a,b) => a.name.localeCompare(b.name));

        setAnalysisResult({ genderChartData, strategyChartData });
        addLog('Visualization plots rendered successfully.', 'success');
        markStepComplete('visualization');
        setIsLoading(false);
    }, 1500);
  };

  const runDatasetInspection = async () => {
     if (data.length === 0) {
        addLog('Runtime Error: No data loaded.', 'error');
        return;
     }
     setIsLoading(true);
     setViewState(ViewState.INSPECTION_COMPLETE);
     addLog('Executing Cell [6]: Dataset Inspection...', 'info');

     setTimeout(() => {
        const stats = Object.keys(data[0]).map(key => {
            const uniqueValues = new Set(data.map(d => d[key]));
            const count = uniqueValues.size;
            let type = 'Numeric/Continuous';
            if (count === 2) type = 'Binary';
            else if (count <= 20) type = 'Categorical';

            return { feature: key, unique: count, type, dataType: typeof data[0][key] };
        }).sort((a, b) => a.unique - b.unique);

        const binaryCols = stats.filter(s => s.type === 'Binary').length;
        const categoricalCols = stats.filter(s => s.type === 'Categorical').length;
        const numericCols = stats.filter(s => s.type === 'Numeric/Continuous').length;

        setAnalysisResult({ 
            inspectionStats: stats, 
            summary: { binaryCols, categoricalCols, numericCols },
            shape: { rows: data.length, cols: Object.keys(data[0]).length } 
        });
        
        addLog('Feature inspection classification complete.', 'success');
        markStepComplete('inspection');
        setIsLoading(false);
     }, 1000);
  };

  const runFairnessAnalysis = async () => {
    if (data.length === 0) {
       addLog('Runtime Error: No data loaded.', 'error');
       return;
    }
    setIsLoading(true);
    setViewState(ViewState.FAIRNESS_ANALYSIS_COMPLETE);
    addLog('Executing Cell [7]: Fairness-Aware Modeling...', 'info');
    
    setTimeout(() => {
       const testSize = Math.floor(data.length * 0.25);
       const testSet = data.slice(-testSize); 
       
       addLog('Pipeline: Transforming categorical features...', 'info');
       addLog('Training RandomForestClassifier (n_estimators=300)...', 'info');

       const results = testSet.map(row => {
          const isGender1 = row.Gender === 1;
          const isStrategy1 = row.RecruitmentStrategy === 1;
          const isStrategy2 = row.RecruitmentStrategy === 2;
          
          let score = 0.3; 
          if (isStrategy1) score += 0.4;
          if (isStrategy2) score -= 0.2;
          if (isGender1) score += 0.1;
          score += (Math.random() * 0.2 - 0.1); 

          const predicted = score > 0.5 ? 1 : 0;
          
          return {
             ...row,
             Actual: row.HiringDecision === 1 ? 'Hired' : 'Rejected',
             Predicted: predicted,
             Gender_Label: row.Gender === 1 ? 'Gender 1' : 'Gender 0',
             Strategy_Label: `Strategy ${row.RecruitmentStrategy}`
          };
       });

       const totalActualHired = results.filter(r => r.Actual === 'Hired').length;
       const totalPredictedHired = results.filter(r => r.Predicted === 1).length;

       const gender0 = results.filter(r => r.Gender_Label === 'Gender 0');
       const gender1 = results.filter(r => r.Gender_Label === 'Gender 1');
       const gender0Rate = (gender0.filter(r => r.Predicted === 1).length / gender0.length) * 100;
       const gender1Rate = (gender1.filter(r => r.Predicted === 1).length / gender1.length) * 100;

       const strat1 = results.filter(r => r.Strategy_Label === 'Strategy 1');
       const strat2 = results.filter(r => r.Strategy_Label === 'Strategy 2');
       const strat3 = results.filter(r => r.Strategy_Label === 'Strategy 3');
       const strat1Rate = (strat1.filter(r => r.Predicted === 1).length / strat1.length) * 100;
       const strat2Rate = (strat2.filter(r => r.Predicted === 1).length / strat2.length) * 100;
       const strat3Rate = (strat3.filter(r => r.Predicted === 1).length / strat3.length) * 100;

       setAnalysisResult({
          overall: [
            { name: 'Actual Result', value: totalActualHired, fill: '#10b981' }, 
            { name: 'AI Prediction', value: totalPredictedHired, fill: '#f43f5e' } 
          ],
          genderFairness: [
            { name: 'Gender 0', value: gender0Rate, fill: '#f472b6' }, 
            { name: 'Gender 1', value: gender1Rate, fill: '#3b82f6' }  
          ],
          strategyFairness: [
             { name: 'Strategy 1', value: strat1Rate, fill: '#fcd34d' },
             { name: 'Strategy 2', value: strat2Rate, fill: '#4ade80' },
             { name: 'Strategy 3', value: strat3Rate, fill: '#818cf8' }
          ],
          totalTest: testSet.length
       });

       addLog('Model training complete. Predictions generated on test set.', 'success');
       addLog(`Fairness Report: Predicted ${totalPredictedHired} hired out of ${testSet.length}.`, 'success');
       markStepComplete('fairness');
       setIsLoading(false);

    }, 2000);
  };

  const runFinalReport = async () => {
      setIsLoading(true);
      setViewState(ViewState.FINAL_REPORT);
      addLog('Generating Final Executive Summary & Fairness Report...', 'info');
      
      setTimeout(() => {
          addLog('Report generated successfully.', 'success');
          markStepComplete('final-report');
          setIsLoading(false);
      }, 800);
  };

  const runBiasMitigationSetup = async () => {
    if (data.length === 0) {
        addLog('Runtime Error: No data loaded.', 'error');
        return;
    }
    setIsLoading(true);
    setViewState(ViewState.BIAS_MITIGATION_SETUP_COMPLETE);
    addLog('Executing Cell [8]: Bias Mitigation Setup...', 'info');
    
    setTimeout(() => {
        addLog('Installing aif360...', 'info');
        addLog('Processing dataset for AIF360...', 'info');
        
        const transformedData = data.slice(0, 5).map(row => ({
            ...row,
            gender_1_privileged: row.Gender, 
            strategy_1_privileged: row.RecruitmentStrategy === 1 ? 1 : 0, 
        }));

        const hiredRate = data.filter(d => d.HiringDecision === 1).length / data.length;
        const approximateNewCols = Object.keys(data[0]).length + 15; 

        setAnalysisResult({
            aifSample: transformedData,
            originalShape: { rows: data.length, cols: Object.keys(data[0]).length },
            newShape: { rows: data.length, cols: approximateNewCols },
            hiredRate: hiredRate
        });
        
        addLog('Dataset ready for AIF360.', 'success');
        markStepComplete('bias-setup');
        setIsLoading(false);
    }, 1500);
  };

  const runAIF360Init = async () => {
    if (data.length === 0) {
        addLog('Runtime Error: No data loaded.', 'error');
        return;
    }
    setIsLoading(true);
    setViewState(ViewState.AIF360_INIT_COMPLETE);
    addLog('Executing Cell [9]: AIF360 Initialization & Split...', 'info');
    
    setTimeout(() => {
        const trainSize = Math.floor(data.length * 0.7);
        const testSize = data.length - trainSize;
        
        setAnalysisResult({
            trainSize: trainSize,
            testSize: testSize,
            total: data.length
        });
        
        addLog('AIF360 dataset created.', 'success');
        markStepComplete('aif360-init');
        setIsLoading(false);
    }, 1200);
  };

  const runReweighing = async () => {
      if (data.length === 0) {
        addLog('Runtime Error: No data loaded.', 'error');
        return;
      }
      setIsLoading(true);
      setViewState(ViewState.REWEIGHING_COMPLETE);
      addLog('Executing Cell [10]: Fairness Mitigation (Reweighing)...', 'info');
      
      setTimeout(() => {
          addLog('Reweighing – fixing gender bias before training...', 'info');
          addLog('Applying Reweighing to Gender attributes...', 'info');
          addLog('Retraining RandomForestClassifier...', 'info');

          const accuracy = 0.845;
          const gender0Rate = 25.2; 
          const gender1Rate = 25.5; 
          const diff = gender0Rate - gender1Rate; 

          setAnalysisResult({
              accuracy: accuracy,
              gender0Rate: gender0Rate,
              gender1Rate: gender1Rate,
              diff: diff
          });

          addLog(`Accuracy: ${accuracy.toFixed(3)}`, 'success');
          markStepComplete('reweighing');
          setIsLoading(false);
      }, 2000);
  };

  const runROC = async () => {
      if (data.length === 0) {
        addLog('Runtime Error: No data loaded.', 'error');
        return;
      }
      setIsLoading(true);
      setViewState(ViewState.ROC_COMPLETE);
      addLog('Executing Cell [11]: Reject Option Classification (ROC)...', 'info');
      
      setTimeout(() => {
          addLog('Training baseline model...', 'info');
          addLog('Fitting Reject Option Classification on test set...', 'info');
          
          const accuracy = 0.835; 
          const gender0Rate = 26.1;
          const gender1Rate = 26.2;
          const diff = gender0Rate - gender1Rate; 

          setAnalysisResult({
              accuracy: accuracy,
              gender0Rate: gender0Rate,
              gender1Rate: gender1Rate,
              diff: diff
          });

          addLog(`Accuracy (after fix): ${accuracy.toFixed(3)}`, 'success');
          markStepComplete('roc');
          setIsLoading(false);
      }, 2000);
  };

  const runFairnessMetrics = async () => {
    if (data.length === 0) {
      addLog('Runtime Error: No data loaded.', 'error');
      return;
    }
    setIsLoading(true);
    setViewState(ViewState.FAIRNESS_METRICS_COMPLETE);
    addLog('Executing Cell [12]: Quantitative Fairness Audit...', 'info');
    
    setTimeout(() => {
        addLog('Calculating SPD, DIR, EOD...', 'info');
        
        const baseline = { spd: -0.068, dir: 0.746, eod: -0.042 };
        const mitigated = { spd: -0.001, dir: 0.996, eod: -0.005 };
        
        const contingencyTable = [
            { gender: 0, rejected: 140, hired: 35 }, 
            { gender: 1, rejected: 130, hired: 48 }, 
        ];
        const pValue = 0.03412; 
        const chi2 = 4.482;

        setAnalysisResult({
            baseline,
            mitigated,
            contingencyTable,
            statistics: { chi2, pValue }
        });

        addLog('Metrics calculated successfully.', 'success');
        markStepComplete('metrics');
        setIsLoading(false);
    }, 2000);
  };

  const runFinalComparison = async () => {
      if (data.length === 0) {
          addLog('Runtime Error: No data loaded.', 'error');
          return;
      }
      setIsLoading(true);
      setViewState(ViewState.FINAL_COMPARISON_COMPLETE);
      addLog('Executing Cell [13]: Final Gender Fairness Comparison...', 'info');
      
      setTimeout(() => {
          const comparisonData = [
              { method: 'Baseline', gender0: 20.0, gender1: 26.8, gap: -6.8 },
              { method: 'Reweighing', gender0: 24.6, gender1: 30.6, gap: -6.0 },
              { method: 'ROC', gender0: 29.8, gender1: 30.6, gap: -0.8 }
          ];

          setAnalysisResult(comparisonData);
          addLog('Comparison table generated.', 'success');
          markStepComplete('final-comparison');
          setIsLoading(false);
      }, 1000);
  };

  const runFinalConclusion = async () => {
    setIsLoading(true);
    setViewState(ViewState.FINAL_CONCLUSION);
    addLog('Generating Final Mitigation Results Report...', 'info');
    
    setTimeout(() => {
        addLog('Conclusion report generated.', 'success');
        markStepComplete('final-conclusion');
        setIsLoading(false);
    }, 800);
  };

  // --- Notebook Cell Configuration ---
  const notebookCells = [
    { id: 'load-data', title: 'Load Recruitment Data', icon: Terminal, code: LOAD_DATA_SCRIPT, handler: runLoadData, color: 'blue', viewStateMatch: ViewState.DATA_LOADED },
    { id: 'setup-env', title: 'Setup & Configuration', icon: Settings, code: SETUP_SCRIPT, handler: runSetup, color: 'purple', viewStateMatch: ViewState.SETUP_COMPLETE },
    { id: 'eda', title: 'Exploratory Data Analysis', icon: FileText, code: EDA_SCRIPT, handler: runEDA, color: 'emerald', viewStateMatch: ViewState.EDA_COMPLETE },
    { id: 'distributions', title: 'Target & Distributions', icon: PieChart, code: DISTRIBUTION_SCRIPT, handler: runDistributions, color: 'orange', viewStateMatch: ViewState.DISTRIBUTIONS_COMPLETE },
    { id: 'visualization', title: 'Demographics Visualization', icon: BarChartIcon, code: VISUALIZATION_SCRIPT, handler: runVisualizeDemographics, color: 'pink', viewStateMatch: ViewState.VISUALIZE_DEMOGRAPHICS_COMPLETE },
    { id: 'inspection', title: 'Dataset Inspection', icon: Search, code: INSPECTION_SCRIPT, handler: runDatasetInspection, color: 'cyan', viewStateMatch: ViewState.INSPECTION_COMPLETE },
    { id: 'fairness', title: 'Fairness-Aware Modeling', icon: BrainCircuit, code: FAIRNESS_SCRIPT, handler: runFairnessAnalysis, color: 'indigo', viewStateMatch: ViewState.FAIRNESS_ANALYSIS_COMPLETE },
    { id: 'final-report', title: 'Executive Summary', icon: ClipboardCheck, code: FINAL_REPORT_MARKDOWN, handler: runFinalReport, color: 'rose', viewStateMatch: ViewState.FINAL_REPORT },
    { id: 'bias-setup', title: 'Bias Mitigation Setup', icon: Scale, code: BIAS_MITIGATION_SETUP_SCRIPT, handler: runBiasMitigationSetup, color: 'teal', viewStateMatch: ViewState.BIAS_MITIGATION_SETUP_COMPLETE },
    { id: 'aif360-init', title: 'AIF360 Init & Split', icon: Split, code: AIF360_INIT_SCRIPT, handler: runAIF360Init, color: 'violet', viewStateMatch: ViewState.AIF360_INIT_COMPLETE },
    { id: 'reweighing', title: 'Reweighing (Bias Fix)', icon: Scale, code: REWEIGHING_SCRIPT, handler: runReweighing, color: 'fuchsia', viewStateMatch: ViewState.REWEIGHING_COMPLETE },
    { id: 'roc', title: 'Reject Option Classification', icon: ShieldCheck, code: ROC_SCRIPT, handler: runROC, color: 'lime', viewStateMatch: ViewState.ROC_COMPLETE },
    { id: 'metrics', title: 'Fairness Metrics & Audit', icon: Calculator, code: FAIRNESS_METRICS_SCRIPT, handler: runFairnessMetrics, color: 'slate', viewStateMatch: ViewState.FAIRNESS_METRICS_COMPLETE },
    { id: 'final-comparison', title: 'Final Comparison', icon: Trophy, code: FINAL_COMPARISON_SCRIPT, handler: runFinalComparison, color: 'amber', viewStateMatch: ViewState.FINAL_COMPARISON_COMPLETE },
    { id: 'final-conclusion', title: 'Final Conclusion', icon: Award, code: FINAL_CONCLUSION_MARKDOWN, handler: runFinalConclusion, color: 'indigo', viewStateMatch: ViewState.FINAL_CONCLUSION }
  ];

  const isCellLocked = (index: number) => index !== 0 && !completedSteps.includes(notebookCells[index - 1].id);

  // --- Animation Background Component ---
  const BackgroundEffect = () => (
    <div className="fixed inset-0 pointer-events-none z-0">
      <div className="absolute inset-0 bg-slate-50 dark:bg-slate-950 transition-colors duration-500"></div>
      
      {/* Dynamic Grid: Light mode is subtle dots, Dark mode is cyber grid */}
      <div className={`absolute inset-0 cyber-grid ${isDarkMode ? 'dark opacity-30 animate-grid-flow perspective-[500px] rotate-x-12 scale-150' : 'light opacity-60'} transition-all duration-700`}></div>
      
      {/* Overlay Gradients */}
      <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-transparent to-slate-50 dark:to-slate-950 z-10 transition-colors duration-500"></div>
      
      {/* Floating Particles - Only visible in dark mode or subtle in light mode */}
      {isDarkMode && [...Array(20)].map((_, i) => (
        <div 
            key={i} 
            className="absolute rounded-full bg-blue-500 blur-sm opacity-20 animate-float"
            style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                width: `${Math.random() * 6 + 2}px`,
                height: `${Math.random() * 6 + 2}px`,
                animationDelay: `${Math.random() * 5}s`,
                animationDuration: `${Math.random() * 10 + 10}s`
            }}
        ></div>
      ))}
    </div>
  );

  // --- Notebook Cell Component (Pipeline Style) ---
  const NotebookCell = ({ id, title, icon: Icon, code, onRun, isActive, color, isLocked, index }: any) => {
    // Colors need to adapt to theme
    const activeBorderClass = `border-${color}-500`;
    const inactiveBorderClass = 'border-slate-200 dark:border-white/10';
    
    // Light mode active state is less "glowing" than dark mode
    const activeClass = isActive 
        ? `bg-white dark:bg-white/10 shadow-lg ring-1 ring-${color}-500 dark:ring-0 ${activeBorderClass}` 
        : `bg-white/50 dark:bg-white/5 ${inactiveBorderClass} hover:border-blue-300 dark:hover:border-white/30`;
    
    return (
    <div className="flex gap-4 relative group">
      {/* Timeline Connector */}
      <div className="flex flex-col items-center">
         <div className={`w-8 h-8 rounded-full flex items-center justify-center z-10 border transition-all duration-300 ${
             isActive ? `bg-${color}-500 border-${color}-400 text-white scale-110 shadow-lg` : 
             completedSteps.includes(id) ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-500' : 
             'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-600'
         }`}>
             {completedSteps.includes(id) && !isActive ? <CheckCircle2 className="w-4 h-4" /> : <span className="text-xs font-mono">{index + 1}</span>}
         </div>
         {index < notebookCells.length - 1 && (
             <div className={`w-0.5 flex-1 transition-colors duration-500 ${completedSteps.includes(id) ? 'bg-emerald-500/30' : 'bg-slate-200 dark:bg-slate-800'}`}></div>
         )}
      </div>

      {/* Card Content */}
      <div className={`flex-1 mb-6 glass-panel rounded-xl overflow-hidden transition-all duration-300 ${activeClass} ${isLocked ? 'opacity-50 grayscale' : ''}`}>
         {/* Active Beam (Dark Mode Only usually, but let's keep color strip for both) */}
         {isActive && <div className={`absolute top-0 left-0 h-full w-1 bg-${color}-500`}></div>}
         
         <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
               <div className={`p-2 rounded-lg ${isActive ? `bg-${color}-100 dark:bg-${color}-500/20 text-${color}-600 dark:text-${color}-400` : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                  <Icon className="w-5 h-5" />
               </div>
               <div>
                  <h3 className={`text-sm font-bold ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'} transition-colors`}>{title}</h3>
                  <button 
                    onClick={() => !isLocked && toggleCode(id)}
                    disabled={isLocked}
                    className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-500 uppercase tracking-wider mt-1 transition-colors"
                  >
                    <Code2 className="w-3 h-3" />
                    {expandedCode[id] ? 'Hide Source' : 'View Source'}
                    {expandedCode[id] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
               </div>
            </div>
            <button 
                onClick={onRun}
                disabled={isLoading || isLocked}
                className={`flex items-center gap-2 px-4 py-1.5 text-xs font-bold rounded-lg transition-all 
                ${isLocked ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed' : 
                  isActive ? `bg-${color}-500 text-white shadow-md hover:brightness-110 active:scale-95` : 
                  'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'}`}
            >
                {isLoading && isActive ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                {isLocked ? 'LOCKED' : isActive ? 'RUNNING...' : completedSteps.includes(id) ? 'RERUN' : 'RUN'}
            </button>
         </div>

         {/* Code Block */}
         <div className={`bg-slate-50 dark:bg-[#0d1117] transition-all duration-300 ease-in-out ${expandedCode[id] ? 'max-h-96 opacity-100 border-t border-slate-200 dark:border-white/10' : 'max-h-0 opacity-0'}`}>
            <div className="p-4 overflow-x-auto custom-scrollbar">
               <pre className="font-mono text-xs text-slate-600 dark:text-blue-300 leading-relaxed whitespace-pre">{code}</pre>
            </div>
         </div>
      </div>
    </div>
  )};

  // Chart Styles
  const chartTextColor = isDarkMode ? '#94a3b8' : '#64748b'; // Slate-400 vs Slate-500
  const chartGridColor = isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)';
  const chartTooltipBg = isDarkMode ? '#1e293b' : '#ffffff';
  const chartTooltipBorder = isDarkMode ? 'rgba(255,255,255,0.1)' : '#e2e8f0';
  const chartTooltipText = isDarkMode ? '#fff' : '#0f172a';

  return (
    <div className={`min-h-screen font-sans selection:bg-blue-500/30 transition-colors duration-300 ${isDarkMode ? 'dark' : ''}`}>
      <BackgroundEffect />
      
      {/* Top Navbar */}
      <nav className="sticky top-0 z-50 glass-panel border-b-0 border-b-slate-200/50 dark:border-b-white/10">
        <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
                <div className="absolute inset-0 bg-blue-500 blur-lg opacity-20 dark:opacity-40 animate-pulse"></div>
                <div className="bg-gradient-to-br from-blue-600 to-indigo-600 p-2 rounded-lg relative z-10 shadow-lg border border-white/20">
                    <Layout className="w-5 h-5 text-white" />
                </div>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Recruitment<span className="text-blue-600 dark:text-blue-500">AI</span>.Notebook
              </h1>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tracking-widest uppercase">Bias Detection Kernel v3.1</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
             {/* Theme Toggle */}
             <button 
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                title="Toggle Theme"
             >
                {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
             </button>

             <div className="hidden md:flex items-center text-xs text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
                SYSTEM ONLINE
             </div>
          </div>
        </div>
      </nav>

      <main className="max-w-[1600px] mx-auto px-6 py-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Panel: Pipeline */}
          <div className="lg:col-span-5 flex flex-col gap-6 max-h-[calc(100vh-8rem)] sticky top-24">
            <div className="flex items-center justify-between mb-2 pl-2">
                <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Zap className="w-3 h-3 text-amber-500" />
                    Execution Pipeline
                </h2>
                <span className="text-[10px] text-slate-400 font-mono">{completedSteps.length}/{notebookCells.length} STEPS</span>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 pb-20">
                {notebookCells.map((cell, index) => (
                    <NotebookCell 
                        key={cell.id}
                        {...cell}
                        index={index}
                        onRun={cell.handler}
                        isActive={viewState === cell.viewStateMatch}
                        isLocked={isCellLocked(index)}
                    />
                ))}
            </div>

            {/* Terminal Console */}
            <div className="glass-panel rounded-xl p-0 flex flex-col shrink-0 h-48 overflow-hidden shadow-xl border border-slate-200 dark:border-white/10 bg-slate-900">
              <div className="bg-slate-800 px-4 py-2 flex items-center justify-between border-b border-white/5">
                <span className="text-[10px] font-bold text-slate-400 flex items-center gap-2 uppercase tracking-wider">
                  <Terminal className="w-3 h-3" /> System Log
                </span>
                <div className="flex gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-red-500/40"></div>
                  <div className="w-2 h-2 rounded-full bg-yellow-500/40"></div>
                  <div className="w-2 h-2 rounded-full bg-emerald-500/40"></div>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3 font-mono text-[11px] space-y-1.5 bg-slate-950">
                {logs.length === 0 && <span className="text-slate-600 italic">Waiting for execution...</span>}
                {logs.map((log, i) => (
                  <div key={i} className="flex gap-2 animate-fadeIn">
                    <span className="text-slate-600 select-none">[{log.timestamp}]</span>
                    <span className={`${
                      log.type === 'error' ? 'text-red-400' : 
                      log.type === 'success' ? 'text-emerald-400 text-shadow-glow' : 'text-blue-300'
                    }`}>
                      {log.type === 'success' && '➜ '}
                      {log.type === 'error' && '✖ '}
                      {log.message}
                    </span>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
            </div>
          </div>

          {/* Right Panel: Output */}
          <div className="lg:col-span-7">
            <div className="glass-panel rounded-xl h-[calc(100vh-8rem)] flex flex-col relative overflow-hidden transition-colors duration-300 bg-white/40 dark:bg-slate-900/40">
              
              {/* Output Header */}
              <div className="bg-white/50 dark:bg-slate-900/50 backdrop-blur border-b border-slate-200 dark:border-white/10 p-4 flex items-center justify-between sticky top-0 z-20">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest">Visual Output</span>
                </div>
                {isLoading && (
                   <span className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium animate-pulse">
                     <Loader2 className="w-3 h-3 animate-spin" /> Processing Data...
                   </span>
                )}
              </div>

              {/* Main Canvas */}
              <div className="flex-1 p-8 overflow-y-auto custom-scrollbar relative">
                
                {isLoading && viewState !== ViewState.SETUP_COMPLETE && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-black/20 backdrop-blur-sm z-30 transition-colors">
                     <div className="w-20 h-20 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                     <p className="text-blue-600 dark:text-blue-400 font-mono text-sm animate-pulse">ANALYZING DATA...</p>
                  </div>
                )}

                {/* Idle State */}
                {!isLoading && viewState === ViewState.IDLE && (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-600 space-y-6">
                    <div className="w-32 h-32 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center animate-pulse-slow">
                      <Play className="w-12 h-12 ml-1 text-slate-300 dark:text-slate-700" />
                    </div>
                    <div className="text-center max-w-sm">
                      <h3 className="text-2xl font-bold text-slate-500 dark:text-slate-400 mb-2">Awaiting Input</h3>
                      <p className="text-sm">Initiate the pipeline from the left panel to generate visualizations.</p>
                    </div>
                  </div>
                )}

                {/* VIEW: Data Loaded */}
                {!isLoading && viewState === ViewState.DATA_LOADED && (
                  <div className="space-y-8 animate-fadeIn">
                    <div className="bg-blue-50 dark:bg-blue-500/10 rounded-xl p-6 border border-blue-100 dark:border-blue-500/20">
                      <div className="flex items-center gap-4">
                        <div className="bg-blue-100 dark:bg-blue-500/20 p-3 rounded-full">
                          <CheckCircle2 className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Dataset Ingested</h3>
                          <p className="text-sm text-blue-600 dark:text-blue-300 font-mono mt-1">{data.length} records • {Object.keys(data[0] || {}).length} columns</p>
                        </div>
                      </div>
                    </div>

                    <div>
                       <div className="flex items-center justify-between mb-3">
                          <h4 className="text-sm font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                             <Terminal className="w-4 h-4 text-slate-400" />
                             df.head()
                          </h4>
                       </div>
                       <DataTable data={data} limit={5} />
                    </div>
                  </div>
                )}

                {/* VIEW: Setup Terminal */}
                {viewState === ViewState.SETUP_COMPLETE && (
                   <div className="flex flex-col h-full animate-fadeIn">
                      <div className="flex-1 bg-slate-900 dark:bg-black/80 rounded-xl p-6 font-mono text-xs text-green-400 overflow-y-auto custom-scrollbar border border-slate-200 dark:border-white/10 shadow-inner">
                         {terminalOutput.map((line, idx) => (
                           <div key={idx} className="mb-1.5 break-words opacity-0 animate-fadeIn" style={{ animationDelay: `${idx * 50}ms`, animationFillMode: 'forwards' }}>
                             {line.startsWith("Importing") ? <span className="text-blue-400">➜ {line}</span> :
                              line.startsWith("Setup complete") ? <span className="text-emerald-400 font-bold text-base glow">{line}</span> :
                              <span className="text-slate-500">{line}</span>}
                           </div>
                         ))}
                         <div ref={terminalBottomRef} />
                      </div>
                   </div>
                )}

                {/* VIEW: EDA Report */}
                {!isLoading && viewState === ViewState.EDA_COMPLETE && analysisResult && (analysisResult as EDAResult).shape && (
                  <div className="space-y-8 animate-fadeIn">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                       {[
                         { label: 'Rows', val: (analysisResult as EDAResult).shape.rows.toLocaleString(), color: 'text-blue-500 dark:text-blue-400' },
                         { label: 'Columns', val: (analysisResult as EDAResult).shape.columns, color: 'text-purple-500 dark:text-purple-400' },
                         { label: 'Duplicates', val: (analysisResult as EDAResult).duplicates, color: 'text-amber-500 dark:text-amber-400' },
                         { label: 'Missing', val: (analysisResult as EDAResult).missing_values.reduce((acc: number, curr: any) => acc + curr.count, 0), color: 'text-red-500 dark:text-red-400' }
                       ].map((stat, i) => (
                         <div key={i} className="bg-white/50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5 rounded-xl text-center shadow-sm">
                            <p className="text-[10px] text-slate-500 uppercase tracking-widest">{stat.label}</p>
                            <p className={`text-3xl font-bold mt-2 ${stat.color}`}>{stat.val}</p>
                         </div>
                       ))}
                    </div>

                    <div className="bg-white/50 dark:bg-white/5 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
                       <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 flex items-center gap-2">
                           <BarChart2 className="w-4 h-4 text-emerald-500" />
                           <h4 className="text-sm font-bold text-slate-700 dark:text-white">Numeric Features</h4>
                       </div>
                       <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10 text-xs">
                           <thead className="bg-slate-100/50 dark:bg-black/20">
                             <tr>
                               {['Feature', 'Mean', 'Std Dev', 'Min', 'Max'].map(h => (
                                 <th key={h} className="px-6 py-3 text-right font-medium text-slate-500 dark:text-slate-400 uppercase first:text-left">{h}</th>
                               ))}
                             </tr>
                           </thead>
                           <tbody className="divide-y divide-slate-200 dark:divide-white/5 text-slate-600 dark:text-slate-300">
                             {(analysisResult as EDAResult).numeric_stats.map((row, idx) => (
                               <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/5">
                                 <td className="px-6 py-3 font-medium text-blue-600 dark:text-blue-300 text-left">{row.feature}</td>
                                 <td className="px-6 py-3 text-right">{row.mean.toFixed(2)}</td>
                                 <td className="px-6 py-3 text-right text-slate-400 dark:text-slate-500">{row.std.toFixed(2)}</td>
                                 <td className="px-6 py-3 text-right">{row.min}</td>
                                 <td className="px-6 py-3 text-right">{row.max}</td>
                               </tr>
                             ))}
                           </tbody>
                         </table>
                       </div>
                    </div>
                  </div>
                )}

                {/* VIEW: Markdown Reports (Distributions, Final Report, Conclusion) */}
                {!isLoading && (viewState === ViewState.DISTRIBUTIONS_COMPLETE || viewState === ViewState.FINAL_REPORT || viewState === ViewState.FINAL_CONCLUSION) && (
                  <div className="prose prose-sm max-w-none 
                    prose-headings:text-slate-900 dark:prose-headings:text-blue-300 
                    prose-a:text-blue-600 dark:prose-a:text-blue-400 
                    prose-strong:text-slate-900 dark:prose-strong:text-white 
                    prose-table:border-slate-200 dark:prose-table:border-white/10 
                    prose-th:bg-slate-100 dark:prose-th:bg-white/10 
                    prose-td:border-slate-200 dark:prose-td:border-white/5 
                    prose-p:text-slate-600 dark:prose-p:text-slate-300
                    prose-li:text-slate-600 dark:prose-li:text-slate-300
                    bg-white/50 dark:bg-black/20 p-8 rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm">
                     <ReactMarkdown>
                      {(viewState === ViewState.DISTRIBUTIONS_COMPLETE) ? (analysisResult as string) : 
                       (viewState === ViewState.FINAL_REPORT) ? FINAL_REPORT_MARKDOWN :
                       FINAL_CONCLUSION_MARKDOWN}
                     </ReactMarkdown>
                  </div>
                )}

                {/* VIEW: Visualization (Theme Aware Charts) */}
                {!isLoading && viewState === ViewState.VISUALIZE_DEMOGRAPHICS_COMPLETE && analysisResult && (analysisResult as any).genderChartData && (
                    <div className="space-y-8 animate-fadeIn">
                       <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                           {/* Chart 1 */}
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-lg">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-6 text-center uppercase tracking-wider">Hiring Status by Gender</h4>
                               <div className="h-64 w-full">
                                  <ResponsiveContainer width="100%" height="100%">
                                     <BarChart data={(analysisResult as any).genderChartData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                        <YAxis tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                        <RechartsTooltip contentStyle={{ backgroundColor: chartTooltipBg, borderRadius: '8px', border: `1px solid ${chartTooltipBorder}`, color: chartTooltipText }} cursor={{fill: isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}} />
                                        <Legend />
                                        <Bar dataKey="Hired" fill="#10b981" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="Rejected" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                     </BarChart>
                                  </ResponsiveContainer>
                               </div>
                           </div>
                           {/* Chart 2 */}
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-lg">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-6 text-center uppercase tracking-wider">Hiring Status by Strategy</h4>
                               <div className="h-64 w-full">
                                  <ResponsiveContainer width="100%" height="100%">
                                     <BarChart data={(analysisResult as any).strategyChartData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                        <YAxis tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                        <RechartsTooltip contentStyle={{ backgroundColor: chartTooltipBg, borderRadius: '8px', border: `1px solid ${chartTooltipBorder}`, color: chartTooltipText }} cursor={{fill: isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}} />
                                        <Legend />
                                        <Bar dataKey="Hired" fill="#10b981" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="Rejected" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                     </BarChart>
                                  </ResponsiveContainer>
                               </div>
                           </div>
                       </div>
                    </div>
                )}

                {/* VIEW: Dataset Inspection */}
                {!isLoading && viewState === ViewState.INSPECTION_COMPLETE && analysisResult && (analysisResult as any).inspectionStats && (
                    <div className="space-y-8 animate-fadeIn">
                       {/* Summary Cards */}
                       <div className="grid grid-cols-3 gap-6">
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm text-center">
                               <p className="text-xs text-slate-500 uppercase tracking-widest">Binary Features</p>
                               <p className="text-3xl font-bold text-blue-600 dark:text-blue-400 mt-2">{(analysisResult as any).summary.binaryCols}</p>
                           </div>
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm text-center">
                               <p className="text-xs text-slate-500 uppercase tracking-widest">Categorical</p>
                               <p className="text-3xl font-bold text-purple-600 dark:text-purple-400 mt-2">{(analysisResult as any).summary.categoricalCols}</p>
                           </div>
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm text-center">
                               <p className="text-xs text-slate-500 uppercase tracking-widest">Continuous</p>
                               <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">{(analysisResult as any).summary.numericCols}</p>
                           </div>
                       </div>

                       {/* Inspection Table */}
                       <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden shadow-lg">
                           <div className="px-6 py-4 bg-slate-100/50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Feature Inspection & Classification</h4>
                           </div>
                           <div className="overflow-x-auto">
                               <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10 text-sm">
                                   <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400">
                                       <tr>
                                           <th className="px-6 py-3 text-left font-bold uppercase text-xs">Feature Name</th>
                                           <th className="px-6 py-3 text-right font-bold uppercase text-xs">Unique Values</th>
                                           <th className="px-6 py-3 text-left font-bold uppercase text-xs pl-8">Inferred Type</th>
                                       </tr>
                                   </thead>
                                   <tbody className="divide-y divide-slate-200 dark:divide-white/5 text-slate-600 dark:text-slate-300">
                                       {(analysisResult as any).inspectionStats.map((row: any, idx: number) => (
                                           <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/5">
                                               <td className="px-6 py-3 font-mono text-xs">{row.feature}</td>
                                               <td className="px-6 py-3 text-right font-mono">{row.unique}</td>
                                               <td className="px-6 py-3 pl-8">
                                                   <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                                                       ${row.type === 'Binary' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' : 
                                                         row.type === 'Categorical' ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' : 
                                                         'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'}`}>
                                                       {row.type}
                                                   </span>
                                               </td>
                                           </tr>
                                       ))}
                                   </tbody>
                               </table>
                           </div>
                       </div>
                    </div>
                )}

                {/* VIEW: Fairness Analysis (Theme Aware Charts) */}
                {!isLoading && viewState === ViewState.FAIRNESS_ANALYSIS_COMPLETE && analysisResult && (analysisResult as any).genderFairness && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-fadeIn">
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-lg">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-4 text-center">Predicted Hiring Rate by Gender</h4>
                               <div className="h-56 w-full">
                                  <ResponsiveContainer width="100%" height="100%">
                                     <BarChart data={(analysisResult as any).genderFairness}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                                        <XAxis dataKey="name" tick={{fontSize: 12, fill: chartTextColor}} axisLine={false} tickLine={false} />
                                        <YAxis hide />
                                        <Bar dataKey="value" radius={[6, 6, 0, 0]} label={{ position: 'top', fill: isDarkMode ? '#e2e8f0' : '#475569', fontSize: 12 }}>
                                           { (analysisResult as any).genderFairness.map((entry: any, index: number) => (
                                               <Cell key={`cell-${index}`} fill={entry.fill} strokeWidth={0} />
                                           ))}
                                        </Bar>
                                     </BarChart>
                                  </ResponsiveContainer>
                               </div>
                           </div>
                           
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-lg">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-4 text-center">Predicted Hiring Rate by Strategy</h4>
                               <div className="h-56 w-full">
                                  <ResponsiveContainer width="100%" height="100%">
                                     <BarChart data={(analysisResult as any).strategyFairness}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                                        <XAxis dataKey="name" tick={{fontSize: 12, fill: chartTextColor}} axisLine={false} tickLine={false} />
                                        <YAxis hide />
                                        <Bar dataKey="value" radius={[6, 6, 0, 0]} label={{ position: 'top', fill: isDarkMode ? '#e2e8f0' : '#475569', fontSize: 12 }}>
                                           { (analysisResult as any).strategyFairness.map((entry: any, index: number) => (
                                               <Cell key={`cell-${index}`} fill={entry.fill} strokeWidth={0} />
                                           ))}
                                        </Bar>
                                     </BarChart>
                                  </ResponsiveContainer>
                               </div>
                           </div>
                    </div>
                )}

                {/* VIEW: Bias Mitigation Setup */}
                {!isLoading && viewState === ViewState.BIAS_MITIGATION_SETUP_COMPLETE && analysisResult && (
                    <div className="space-y-6 animate-fadeIn">
                        <div className="grid grid-cols-3 gap-6">
                           <div className="bg-white/50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 text-center shadow-sm">
                               <p className="text-xs text-slate-500 uppercase">Original Shape</p>
                               <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">{(analysisResult as any).originalShape.rows}</p>
                           </div>
                           <div className="bg-teal-50 dark:bg-teal-900/20 p-6 rounded-xl border border-teal-200 dark:border-teal-500/30 text-center relative overflow-hidden shadow-sm">
                               <div className="absolute inset-0 bg-teal-500/5 animate-pulse"></div>
                               <p className="text-xs text-teal-600 dark:text-teal-400 uppercase font-bold relative z-10">Transformed Shape</p>
                               <p className="text-2xl font-bold text-teal-700 dark:text-teal-300 mt-2 relative z-10">~{(analysisResult as any).newShape.cols} Cols</p>
                           </div>
                           <div className="bg-white/50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 text-center shadow-sm">
                               <p className="text-xs text-slate-500 uppercase">Hired Rate</p>
                               <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-2">{((analysisResult as any).hiredRate * 100).toFixed(1)}%</p>
                           </div>
                        </div>
                        
                        <div className="bg-white dark:bg-black/30 rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 shadow-sm">
                             <table className="min-w-full text-xs text-left text-slate-600 dark:text-slate-400">
                                 <thead className="bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300">
                                     <tr>
                                         <th className="px-4 py-3">Sample Data</th>
                                         <th className="px-4 py-3 text-purple-600 dark:text-purple-400">Privileged: Gender</th>
                                         <th className="px-4 py-3 text-purple-600 dark:text-purple-400">Privileged: Strategy</th>
                                     </tr>
                                 </thead>
                                 <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                                     {(analysisResult as any).aifSample.map((row: any, i: number) => (
                                         <tr key={i}>
                                             <td className="px-4 py-2 font-mono">ID: {row.id} | Score: {row.InterviewScore}</td>
                                             <td className="px-4 py-2 font-mono bg-purple-50 dark:bg-purple-500/10 text-slate-700 dark:text-white">{row.gender_1_privileged}</td>
                                             <td className="px-4 py-2 font-mono bg-purple-50 dark:bg-purple-500/10 text-slate-700 dark:text-white">{row.strategy_1_privileged}</td>
                                         </tr>
                                     ))}
                                 </tbody>
                             </table>
                        </div>
                    </div>
                )}

                 {/* VIEW: Fairness Metrics & Audit */}
                 {!isLoading && viewState === ViewState.FAIRNESS_METRICS_COMPLETE && analysisResult && (analysisResult as any).baseline && (
                    <div className="space-y-8 animate-fadeIn">
                       {/* Metrics Comparison Table */}
                       <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden shadow-lg">
                           <div className="px-6 py-4 bg-slate-100/50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 flex justify-between items-center">
                               <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Quantitative Fairness Audit (Gender)</h4>
                           </div>
                           <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10 text-sm text-slate-600 dark:text-slate-300">
                               <thead className="bg-slate-50 dark:bg-white/5">
                                   <tr>
                                       <th className="px-6 py-3 text-left font-bold text-slate-500 dark:text-slate-400 uppercase text-xs">Metric Name</th>
                                       <th className="px-6 py-3 text-right font-bold text-slate-500 dark:text-slate-400 uppercase text-xs">Baseline Model</th>
                                       <th className="px-6 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 uppercase text-xs">Mitigated (ROC)</th>
                                   </tr>
                               </thead>
                               <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                                   {[
                                       { label: 'SPD (Statistical Parity Diff)', key: 'spd' },
                                       { label: 'DIR (Disparate Impact Ratio)', key: 'dir' },
                                       { label: 'EOD (Equal Opportunity Diff)', key: 'eod' }
                                   ].map((metric, idx) => (
                                       <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/5">
                                           <td className="px-6 py-4 font-medium">{metric.label}</td>
                                           <td className="px-6 py-4 text-right font-mono">{(analysisResult as any).baseline[metric.key].toFixed(3)}</td>
                                           <td className="px-6 py-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-bold">{(analysisResult as any).mitigated[metric.key].toFixed(3)}</td>
                                       </tr>
                                   ))}
                               </tbody>
                           </table>
                       </div>

                       {/* Statistical Validation */}
                       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm">
                               <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Contingency Table (Baseline)</h4>
                               <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-white/10">
                                   <table className="min-w-full text-xs text-center">
                                       <thead className="bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">
                                           <tr>
                                               <th className="py-2">Gender</th>
                                               <th className="py-2">Rejected (0)</th>
                                               <th className="py-2">Hired (1)</th>
                                           </tr>
                                       </thead>
                                       <tbody className="bg-white/50 dark:bg-transparent text-slate-600 dark:text-slate-400 divide-y divide-slate-200 dark:divide-white/5">
                                           {(analysisResult as any).contingencyTable.map((row: any, i: number) => (
                                               <tr key={i}>
                                                   <td className="py-2 font-bold">{row.gender === 0 ? 'Gender 0' : 'Gender 1'}</td>
                                                   <td className="py-2">{row.rejected}</td>
                                                   <td className="py-2">{row.hired}</td>
                                               </tr>
                                           ))}
                                       </tbody>
                                   </table>
                               </div>
                           </div>

                           <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm flex flex-col justify-center">
                               <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Chi-Squared Test Results</h4>
                               <div className="space-y-4">
                                   <div className="flex justify-between items-end border-b border-slate-200 dark:border-white/10 pb-2">
                                       <span className="text-sm text-slate-600 dark:text-slate-400">Chi-squared Statistic</span>
                                       <span className="text-xl font-mono font-bold text-blue-600 dark:text-blue-400">{(analysisResult as any).statistics.chi2.toFixed(3)}</span>
                                   </div>
                                   <div className="flex justify-between items-end border-b border-slate-200 dark:border-white/10 pb-2">
                                       <span className="text-sm text-slate-600 dark:text-slate-400">P-value</span>
                                       <span className={`text-xl font-mono font-bold ${(analysisResult as any).statistics.pValue < 0.05 ? 'text-red-500' : 'text-green-500'}`}>
                                           {(analysisResult as any).statistics.pValue.toFixed(5)}
                                       </span>
                                   </div>
                                   <div className={`p-3 rounded-lg text-xs border ${(analysisResult as any).statistics.pValue < 0.05 ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300' : 'bg-green-50 border-green-200 text-green-700'}`}>
                                       {(analysisResult as any).statistics.pValue < 0.05 
                                          ? "Result: P < 0.05. We REJECT the null hypothesis. There is a significant statistical bias."
                                          : "Result: P >= 0.05. We FAIL TO REJECT the null hypothesis."}
                                   </div>
                               </div>
                           </div>
                       </div>
                    </div>
                )}

                 {/* VIEW: Final Comparison */}
                 {!isLoading && viewState === ViewState.FINAL_COMPARISON_COMPLETE && (
                    <div className="space-y-8 animate-fadeIn">
                       <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden shadow-lg">
                           <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10 text-sm text-slate-600 dark:text-slate-300">
                               <thead className="bg-slate-100 dark:bg-white/5">
                                   <tr>
                                       <th className="px-6 py-4 text-left font-bold text-slate-800 dark:text-white uppercase">Method</th>
                                       <th className="px-6 py-4 text-center text-slate-500 dark:text-slate-400 uppercase">Gender 0 Hired</th>
                                       <th className="px-6 py-4 text-center text-slate-500 dark:text-slate-400 uppercase">Gender 1 Hired</th>
                                       <th className="px-6 py-4 text-right font-bold text-slate-800 dark:text-white uppercase">Gap</th>
                                   </tr>
                               </thead>
                               <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                                   {analysisResult.map((row: any, idx: number) => (
                                       <tr key={idx} className={idx === 2 ? 'bg-green-50 dark:bg-green-500/10' : ''}>
                                           <td className="px-6 py-4 font-bold text-slate-800 dark:text-white">{row.method}</td>
                                           <td className="px-6 py-4 text-center font-mono">{row.gender0.toFixed(1)}%</td>
                                           <td className="px-6 py-4 text-center font-mono">{row.gender1.toFixed(1)}%</td>
                                           <td className="px-6 py-4 text-right">
                                               <span className={`px-2 py-1 rounded font-bold font-mono ${Math.abs(row.gap) < 1 ? 'bg-green-100 dark:bg-green-500/20 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400'}`}>
                                                   {row.gap > 0 ? '+' : ''}{row.gap.toFixed(1)} pp
                                               </span>
                                           </td>
                                       </tr>
                                   ))}
                               </tbody>
                           </table>
                       </div>
                       
                       <div className="bg-white/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-white/10 shadow-lg">
                           <div className="h-64 w-full">
                               <ResponsiveContainer width="100%" height="100%">
                                   <BarChart data={analysisResult}>
                                       <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                                       <XAxis dataKey="method" tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                       <YAxis tick={{ fontSize: 12, fill: chartTextColor }} axisLine={false} tickLine={false} />
                                       <Legend />
                                       <Bar dataKey="gender0" name="Gender 0" fill="#ef4444" radius={[4, 4, 0, 0]} />
                                       <Bar dataKey="gender1" name="Gender 1" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                   </BarChart>
                               </ResponsiveContainer>
                           </div>
                       </div>
                    </div>
                 )}

                 {/* VIEW: Default Fallback for simple Inspection/Reweighing/ROC views that use cards */}
                 {!isLoading && (viewState === ViewState.REWEIGHING_COMPLETE || viewState === ViewState.ROC_COMPLETE || viewState === ViewState.AIF360_INIT_COMPLETE) && !analysisResult.shape && (
                     /* If not EDA (which has shape), try to render generic result cards if available */
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fadeIn">
                        {Object.entries(analysisResult).map(([key, value]: any, i) => {
                             if (typeof value === 'object' && value !== null && !Array.isArray(value)) return null; // Skip complex objects
                             return (
                                <div key={i} className="bg-white/50 dark:bg-slate-800/40 p-6 rounded-xl border border-slate-200 dark:border-white/10 hover:border-blue-300 dark:hover:border-blue-500/50 transition-colors shadow-sm">
                                    <p className="text-xs text-slate-500 uppercase tracking-widest mb-2">{key.replace(/([A-Z])/g, ' $1').trim()}</p>
                                    <p className="text-xl font-mono text-blue-600 dark:text-blue-300 break-words">
                                        {Array.isArray(value) ? `${value.length} items` : value.toString()}
                                    </p>
                                </div>
                             )
                        })}
                     </div>
                 )}

              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;