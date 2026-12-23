import React from 'react';
import { motion } from 'framer-motion';

export const ArchitectureFlow: React.FC = () => {
  const nodes = [
    'You',
    'Swiggy login',
    'Swiggy MCP',
    'REMNANT server',
    'Your browser'
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay: 0.2 }}
      className="p-8 rounded-[32px] bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 space-y-6 transition-all duration-300 shadow-sm hover:shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-4">
        <div>
          <h3 className="text-xl font-extrabold text-[var(--text-primary)] tracking-tight">
            How Your Orders Reach You
          </h3>
          <p className="text-base font-mono-meta text-[var(--text-secondary)] mt-0.5">
            The path from Swiggy to this page
          </p>
        </div>
      </div>

      {/* Horizontal Connected Node Pipeline */}
      <div className="overflow-x-auto py-4 scrollbar-none">
        <div className="flex items-center gap-3 min-w-max">
          {nodes.map((node, idx) => (
            <React.Fragment key={idx}>
              
              {/* Node Pill */}
              <motion.div
                whileHover={{ scale: 1.08, y: -2 }}
                className="px-5 py-3 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] hover:border-[var(--accent-color)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-base font-mono-meta font-extrabold tracking-wider transition-all duration-300 shadow-sm cursor-pointer"
              >
                {node}
              </motion.div>

              {/* Animated Connecting Arrow */}
              {idx < nodes.length - 1 && (
                <div className="flex items-center gap-1">
                  <div className="w-8 h-[2px] bg-gradient-to-r from-[var(--accent-color)] to-[var(--border-color)] animate-pulse" />
                  <span className="text-[var(--accent-text)] text-base font-mono-meta">►</span>
                </div>
              )}

            </React.Fragment>
          ))}
        </div>
      </div>

    </motion.div>
  );
};
