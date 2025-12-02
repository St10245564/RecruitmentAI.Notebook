import React from 'react';
import { RecruitmentData } from '../types';

interface DataTableProps {
  data: RecruitmentData[];
  limit?: number;
}

const DataTable: React.FC<DataTableProps> = ({ data, limit }) => {
  const displayData = limit ? data.slice(0, limit) : data;
  
  if (displayData.length === 0) return <div className="text-slate-400 italic">No data available</div>;

  const headers = Object.keys(displayData[0]);

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-lg">
      <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10 bg-white/50 dark:bg-slate-900/40 text-sm backdrop-blur-sm">
        <thead className="bg-slate-100/50 dark:bg-slate-800/50">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 text-left font-medium text-slate-500 dark:text-slate-300 uppercase tracking-wider text-xs">
                {header.replace(/_/g, ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
          {displayData.map((row, idx) => (
            <tr key={idx} className={`transition-colors ${idx % 2 === 0 ? 'bg-transparent' : 'bg-slate-50/50 dark:bg-white/5'} hover:bg-slate-100 dark:hover:bg-white/10`}>
              {headers.map((header) => (
                <td key={`${idx}-${header}`} className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {row[header]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default DataTable;