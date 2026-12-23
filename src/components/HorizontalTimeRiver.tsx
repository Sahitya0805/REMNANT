import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { TimelineGenerator } from '../ai/timelineGenerator';
import { MemoryCard } from './MemoryCard';
import { ZoomIn, ZoomOut } from 'lucide-react';

interface HorizontalTimeRiverProps {
  memories: OrderMemory[];
  onSelectMemory: (mem: OrderMemory) => void;
  onRelive: (mem: OrderMemory) => void;
}

export const HorizontalTimeRiver: React.FC<HorizontalTimeRiverProps> = ({
  memories,
  onSelectMemory,
  onRelive
}) => {
  const timelineGroups = TimelineGenerator.generateTimeline(memories);
  const [zoomLevel, setZoomLevel] = useState(1);

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-12 py-12 space-y-8">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
            Rewind
          </h2>
          <p className="text-base font-mono-meta text-[var(--text-secondary)] mt-1">
            Your orders, month by month
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono-meta text-base">
          <button
            onClick={() => setZoomLevel(Math.max(0.75, zoomLevel - 0.25))}
            className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-primary)] hover:border-[var(--accent-color)] transition-all"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[var(--text-secondary)] px-2">{Math.round(zoomLevel * 100)}%</span>
          <button
            onClick={() => setZoomLevel(Math.min(1.75, zoomLevel + 0.25))}
            className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-primary)] hover:border-[var(--accent-color)] transition-all"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Printed Book Timeline Stream */}
      <div className="overflow-x-auto scrollbar-none py-4">
        <div 
          className="flex items-start gap-12 min-w-max transition-all duration-300"
          style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }}
        >
          {timelineGroups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-6 flex-shrink-0 w-80">
              
              {/* Year & Month Printed Pillar */}
              <div className="border-b-2 border-[var(--accent-color)] pb-3 font-mono-meta">
                <div className="text-base font-bold text-[var(--accent-text)]">{group.year}</div>
                <h3 className="text-3xl font-extrabold text-[var(--text-primary)] font-sans mt-0.5">{group.month}</h3>
                {group.eventTitle && (
                  <div className="text-base text-[var(--text-secondary)] mt-1 italic">
                    "{group.eventTitle}"
                  </div>
                )}
              </div>

              {/* Memory Cards */}
              <div className="space-y-6">
                {group.memories.map(mem => <MemoryCard key={mem.id} memory={mem} onOpen={onSelectMemory} onRelive={onRelive} />)}
              </div>

            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
