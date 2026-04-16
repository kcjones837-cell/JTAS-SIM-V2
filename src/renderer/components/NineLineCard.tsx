import React from 'react';
import type { NineLineDisplay } from '../nineline-parser';

interface Props {
  nineLine: NineLineDisplay;
}

interface LineRow {
  num: string;
  label: string;
  field: keyof NineLineDisplay;
}

const LINE_ROWS: LineRow[] = [
  { num: '1', label: 'IP / BP',          field: 'line1' },
  { num: '2', label: 'HEADING',          field: 'line2' },
  { num: '3', label: 'DISTANCE',         field: 'line3' },
  { num: '4', label: 'TGT ELEVATION',    field: 'line4' },
  { num: '5', label: 'TGT DESCRIPTION',  field: 'line5' },
  { num: '6', label: 'TGT LOCATION',     field: 'line6' },
  { num: '7', label: 'MARK / LASER',     field: 'line7' },
  { num: '8', label: 'FRIENDLIES',       field: 'line8' },
  { num: '9', label: 'EGRESS',           field: 'line9' },
];

export function NineLineCard({ nineLine }: Props) {
  return (
    <div className="bg-gray-900 border border-gray-700 flex flex-col h-full overflow-hidden">
      <div className="bg-gray-800 px-3 py-2 border-b border-gray-700">
        <span className="text-gray-400 text-sm font-semibold">9-LINE BRIEF</span>
        <span className="text-gray-600 text-xs ml-2">(KNEEBOARD)</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 font-mono text-xs space-y-1">
        {LINE_ROWS.map(row => (
          <NineLineRow key={row.num} num={row.num} label={row.label} value={nineLine[row.field]} />
        ))}
        <div className="mt-2 pt-2 border-t border-gray-700">
          <div className="text-gray-500 mb-1">REMARKS / RESTRICTIONS</div>
          <div className={`min-h-[1.5rem] px-2 py-1 rounded ${nineLine.remarks ? 'bg-gray-800 text-amber-300' : 'bg-gray-850 text-gray-700 italic'}`}>
            {nineLine.remarks || '— pending —'}
          </div>
        </div>
      </div>
    </div>
  );
}

function NineLineRow({ num, label, value }: { num: string; label: string; value: string }) {
  const isSet = value.length > 0;
  return (
    <div className="flex items-center gap-2">
      <span className="text-gray-600 w-4 text-right">{num}.</span>
      <span className="text-gray-500 w-32 truncate">{label}</span>
      <span className={`flex-1 px-2 py-0.5 rounded ${isSet ? 'bg-gray-800 text-green-300' : 'bg-gray-850 text-gray-700 italic'}`}>
        {isSet ? value : '—'}
      </span>
    </div>
  );
}
