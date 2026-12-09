// src/components/Common/Table.jsx
import React from 'react';

export const Table = ({ 
  columns = [], 
  data = [], 
  keyField = 'id', 
  emptyMessage = 'Tidak ada data tersedia', 
  className = '',
  onRowClick = null,
  activeRowKey = null
}) => {
  return (
    <div className={`overflow-hidden rounded-[20px] bg-[#121216] border border-white/[0.08] ${className}`}>
      <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]" tabIndex={0} role="region" aria-label="Tabel Data">
        <table className="w-full min-w-[600px] divide-y divide-white/[0.08]">
          <thead className="bg-[#18181D]">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={col.key || idx}
                  scope="col"
                  className={`px-3.5 py-3 sm:px-5 sm:py-3.5 text-left text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-wider whitespace-nowrap ${col.className || ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
            {data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-12 text-center text-sm text-[#63636E]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, rIdx) => {
                const rowKey = row[keyField] || rIdx;
                const isActive = activeRowKey !== null && activeRowKey === rowKey;

                return (
                  <tr 
                    key={rowKey} 
                    onClick={() => onRowClick && onRowClick(row)}
                    className={`group transition-all duration-150 ${
                      isActive 
                        ? 'bg-[#8B5CF6]/15 font-semibold text-white' 
                        : 'hover:bg-[#18181D] text-white'
                    } ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {columns.map((col, cIdx) => (
                      <td 
                        key={col.key || cIdx} 
                        className={`px-3.5 py-3 sm:px-5 sm:py-3.5 whitespace-nowrap text-xs sm:text-sm ${col.cellClassName || ''}`}
                      >
                        {col.render ? col.render(row[col.key], row, rIdx) : (row[col.key] ?? '-')}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Table;
