import React from 'react';
import { Modal } from '../components/common/Modal';
import { Sparkles, TrendingUp, BarChart3, Clock, Cpu, CheckCircle2 } from 'lucide-react';

interface PredictionPlaceholderProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PredictionPlaceholder: React.FC<PredictionPlaceholderProps> = ({
  isOpen,
  onClose,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Smart Stock Prediction (AI Forecasting)"
      subtitle="Upcoming Intelligent Restock Assistant for Ahesh Phones"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-6 text-slate-700">
        {/* Banner */}
        <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 flex items-start gap-4">
          <div className="p-3 bg-indigo-600 rounded-xl text-white shadow-md shadow-indigo-500/20">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-slate-900 text-base">Under Engineering Development</h4>
              <span className="text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">
                Phase 2
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              This module will analyze historical sales velocities, seasonal Sri Lankan demand cycles, and repair frequency to automatically predict optimal restock quantities for phone accessories and repair spare parts.
            </p>
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-brand-600 font-bold text-sm mb-1.5">
              <TrendingUp className="w-4 h-4" />
              <span>Velocity-Based Reordering</span>
            </div>
            <p className="text-xs text-slate-500 leading-normal">
              Calculates run-rate consumption of high-turnover items (e.g. 9D tempered glass, 20W adapters) to prevent out-of-stock events.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-purple-600 font-bold text-sm mb-1.5">
              <BarChart3 className="w-4 h-4" />
              <span>Repair Spare Parts Trend</span>
            </div>
            <p className="text-xs text-slate-500 leading-normal">
              Detects surges in specific repair models (e.g. iPhone 11 displays vs iPhone 13 batteries) and forecasts spare inventory needs.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-emerald-600 font-bold text-sm mb-1.5">
              <Cpu className="w-4 h-4" />
              <span>Supplier Lead-Time Safety</span>
            </div>
            <p className="text-xs text-slate-500 leading-normal">
              Considers supplier delivery delays and Pettah market stock availability to compute the safest reorder trigger point.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm mb-1.5">
              <Clock className="w-4 h-4" />
              <span>Dead Capital Identification</span>
            </div>
            <p className="text-xs text-slate-500 leading-normal">
              Highlights stagnant stock older than 90 days to help the owner launch bundled clearance promotions before stock deprecates.
            </p>
          </div>
        </div>

        {/* Status note */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Currently collecting sales & repair data in live POS. Activates after 60+ days of history.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg text-xs transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </Modal>
  );
};

