
import { GoogleGenAI, Type } from "@google/genai";
import { RecruitmentData, EDAResult } from "../types";

const getAIClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.warn("API_KEY not found in environment variables");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const analyzeBiasWithGemini = async (data: RecruitmentData[]): Promise<string> => {
  const ai = getAIClient();
  if (!ai) return "API Key missing. Unable to perform AI analysis.";

  // Take a sample to avoid token limits
  const sample = data.slice(0, 20); 
  const prompt = `
    Analyze the following recruitment dataset sample for potential biases. 
    Focus on 'gender', 'age', and 'education_level' versus the 'hired' status.
    Provide a professional data science summary in Markdown format.
    
    Dataset Sample (JSON):
    ${JSON.stringify(sample)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return "Failed to generate bias analysis. Please try again.";
  }
};

export const generateEDAReport = async (data: RecruitmentData[]): Promise<EDAResult | null> => {
  const ai = getAIClient();
  if (!ai) return null;

  const sample = data.slice(0, 20);
  const prompt = `
    Perform a simulated Exploratory Data Analysis (EDA) on this dataset sample as if you were the python script provided.
    
    Calculate or infer the following statistics for the WHOLE dataset based on this sample and the total row count provided:
    1. Dataset Shape
    2. Missing Values per column
    3. Duplicate Rows count
    4. Numeric Statistics (mean, std, min, max) for numeric columns (like Age, InterviewScore, etc).
    5. Categorical Statistics (unique count, top value, frequency) for categorical columns (Gender, EducationLevel, RecruitmentStrategy, HiringDecision).

    Total Rows in real dataset: ${data.length}
    Total Columns: ${Object.keys(data[0] || {}).length}

    Dataset Sample:
    ${JSON.stringify(sample)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            shape: {
              type: Type.OBJECT,
              properties: {
                rows: { type: Type.NUMBER },
                columns: { type: Type.NUMBER }
              }
            },
            missing_values: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  column: { type: Type.STRING },
                  count: { type: Type.NUMBER }
                }
              }
            },
            duplicates: { type: Type.NUMBER },
            numeric_stats: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  feature: { type: Type.STRING },
                  mean: { type: Type.NUMBER },
                  std: { type: Type.NUMBER },
                  min: { type: Type.NUMBER },
                  max: { type: Type.NUMBER },
                  count: { type: Type.NUMBER }
                }
              }
            },
            categorical_stats: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  feature: { type: Type.STRING },
                  unique: { type: Type.NUMBER },
                  top: { type: Type.STRING },
                  freq: { type: Type.NUMBER }
                }
              }
            }
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as EDAResult;
    }
    return null;
  } catch (error) {
    console.error("Gemini EDA Error:", error);
    return null;
  }
};

export const generateDistributionReport = async (data: RecruitmentData[]): Promise<string> => {
  const ai = getAIClient();
  if (!ai) return "API Key missing.";

  const sample = data.slice(0, 30);
  const prompt = `
    I am running a python script to analyze recruitment distributions.
    
    Script Purpose:
    1. Create 'HiringStatus' column from 'HiringDecision' (1=Hired, 0=Rejected).
    2. Print value counts for HiringDecision.
    3. Print value counts for HiringStatus.
    4. Print Hired/Rejected by Gender (crosstab) and percentages.
    5. Print Hired/Rejected by RecruitmentStrategy (crosstab) and percentages.
    6. Display head of ['Gender', 'RecruitmentStrategy', 'InterviewScore', 'SkillScore', 'HiringDecision', 'HiringStatus'].

    Task:
    Using the provided JSON dataset sample (treat it as representative), generate the text output for this script in Markdown.
    
    Format requirements:
    - Include the separator lines ("=======", etc) as seen in a python console.
    - Use Markdown tables for the crosstabs/percentages.
    - For the 'display' call at the end, show a markdown table.
    - If specific columns (like RecruitmentStrategy) are missing in the sample, infer reasonable placeholders or note it, but try to generate a realistic looking report based on the keys present.
    
    Dataset Sample:
    ${JSON.stringify(sample)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No distribution report generated.";
  } catch (error) {
    console.error("Gemini Distribution Error:", error);
    return "Failed to generate distribution report.";
  }
};

export const getModelPerformanceMetrics = async (data: RecruitmentData[]): Promise<string> => {
  const ai = getAIClient();
  if (!ai) return "API Key missing.";

   const prompt = `
    Simulate that I have trained a logistic regression model on this recruitment data to predict 'hired'.
    Based on the following data characteristics, generate a plausible classification report.
    Return the response in Markdown format with a table for Precision, Recall, F1-Score for classes 0 (Not Hired) and 1 (Hired).
    Also include a brief interpretation of the model's strengths and weaknesses.

    Data Summary:
    Total Records: ${data.length}
    Hired Count: ${data.filter(d => d.hired === 1).length}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No metrics generated.";
  } catch (error) {
    console.error("Gemini Metrics Error:", error);
    return "Failed to generate metrics.";
  }
};