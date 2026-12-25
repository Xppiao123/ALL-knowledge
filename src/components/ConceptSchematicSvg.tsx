import React from 'react';
import { DISCIPLINE_META } from '../data/seedConcepts';
import { DisciplineId } from '../types/atlas';

interface ConceptSchematicSvgProps {
  steps: string[];
  discipline: DisciplineId;
  compact?: boolean;
}

export const ConceptSchematicSvg: React.FC<ConceptSchematicSvgProps> = ({
  steps,
  discipline,
  compact = false,
}) => {
  const safeSteps = steps.slice(0, 5);
  const meta = DISCIPLINE_META[discipline];

  if (safeSteps.length === 0) {
    return null;
  }

  const rowHeight = compact ? 42 : 48;
  const height = safeSteps.length * rowHeight + 16;

  return (
    <div className="w-full bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
      <svg
        viewBox={`0 0 420 ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="概念演化结构示意图"
      >
        {/* Vertical backbone spine */}
        {safeSteps.length > 1 && (
          <line
            x1="28"
            y1="26"
            x2="28"
            y2={height - 24}
            stroke={meta.color}
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        )}

        {safeSteps.map((step, index) => {
          const y = 26 + index * rowHeight;
          const isLast = index === safeSteps.length - 1;

          return (
            <g key={`${index}-${step}`}>
              {/* Arrow connector to next step */}
              {!isLast && (
                <polygon
                  points={`24,${y + rowHeight - 16} 32,${y + rowHeight - 16} 28,${y + rowHeight - 10}`}
                  fill={meta.color}
                  fillOpacity="0.65"
                />
              )}

              {/* Step node circle */}
              <circle
                cx="28"
                cy={y}
                r={isLast ? 11 : 10}
                fill={isLast ? meta.color : '#FFFFFF'}
                stroke={meta.color}
                strokeWidth="2"
              />
              <text
                x="28"
                y={y + 4}
                textAnchor="middle"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="600"
                fill={isLast ? '#FFFFFF' : meta.color}
              >
                {index + 1}
              </text>

              {/* Step box */}
              <rect
                x="48"
                y={y - 15}
                width="360"
                height="30"
                rx="6"
                fill="#FFFFFF"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x="60"
                y={y + 4}
                fontSize="12"
                fill="#0F172A"
                fontFamily="Plus Jakarta Sans, Noto Sans SC, sans-serif"
              >
                {step.length > 26 ? `${step.slice(0, 26)}…` : step}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
