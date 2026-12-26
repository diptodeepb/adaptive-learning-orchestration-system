import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { MODEL_OPTIONS } from '../lib/settings';

interface ModelSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export default function ModelSelect({ id, value, onChange }: ModelSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, MODEL_OPTIONS.findIndex((o) => o.value === value))
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption =
    MODEL_OPTIONS.find((o) => o.value === value) ?? MODEL_OPTIONS[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectAt = (index: number) => {
    const option = MODEL_OPTIONS[index];
    if (option) {
      onChange(option.value);
      setActiveIndex(index);
    }
    setOpen(false);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        const current = Math.max(0, MODEL_OPTIONS.findIndex((o) => o.value === value));
        setActiveIndex(current);
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1) % MODEL_OPTIONS.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        const current = Math.max(0, MODEL_OPTIONS.findIndex((o) => o.value === value));
        setActiveIndex(current);
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev - 1 + MODEL_OPTIONS.length) % MODEL_OPTIONS.length);
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setActiveIndex(MODEL_OPTIONS.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        const current = Math.max(0, MODEL_OPTIONS.findIndex((o) => o.value === value));
        setActiveIndex(current);
        setOpen(true);
      } else {
        selectAt(activeIndex);
      }
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  const getBadgeClasses = (badge: string) => {
    if (badge === 'Default') return 'bg-sage-soft text-sage';
    if (badge === 'Capable') return 'bg-slate-soft text-slate-ink';
    return 'bg-brass-soft text-brass';
  };

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          if (!open) {
            const current = Math.max(0, MODEL_OPTIONS.findIndex((o) => o.value === value));
            setActiveIndex(current);
          }
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className="w-full bg-subtle hover:bg-hover/65 rounded-lg pl-3.5 pr-3 py-2.5 min-h-[46px] flex items-center justify-between gap-2 text-left cursor-pointer focus:outline-none input-3d transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-ink font-semibold text-xs sm:text-sm truncate">
              {selectedOption.label}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide badge-3d shrink-0 ${getBadgeClasses(
                selectedOption.badge
              )}`}
            >
              {selectedOption.badge}
            </span>
          </div>
          <div className="text-[11px] text-ink-muted truncate mt-0.5">
            {selectedOption.value}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-ink' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={id}
          className="absolute left-0 right-0 mt-2 z-40 bg-surface rounded-xl card-3d p-1.5 space-y-1 max-h-72 overflow-y-auto animate-fade-in"
        >
          {MODEL_OPTIONS.map((option, idx) => {
            const isSelected = option.value === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  // Prevent blur before click selection
                  e.preventDefault();
                  selectAt(idx);
                }}
                className={`rounded-lg px-3 py-2.5 cursor-pointer transition-colors border ${
                  isSelected
                    ? 'bg-hover border-line-strong'
                    : isActive
                    ? 'bg-subtle border-line'
                    : 'bg-transparent border-transparent hover:bg-subtle/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-ink">
                        {option.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide badge-3d shrink-0 ${getBadgeClasses(
                          option.badge
                        )}`}
                      >
                        {option.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-secondary mt-1 leading-snug">
                      {option.description}
                    </p>
                    <p className="text-[10px] text-ink-muted mt-0.5 break-all">
                      {option.value}
                    </p>
                  </div>
                  <div className="w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                    {isSelected && <Check className="w-4 h-4 text-accent" strokeWidth={2.4} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
