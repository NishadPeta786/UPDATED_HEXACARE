import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEPARTMENT_BENCHMARKS, MONTHLY_TREND_DATA } from '../data/patients.ts';
import type { PatientRecord } from '../types/clinical.ts';

interface AnalyticsViewProps {
  patients: PatientRecord[];
}

export default function AnalyticsView({ patients }: AnalyticsViewProps) {
  // Interactive Bed-Capacity Impact Simulator state
  const [monthlyDischarges, setMonthlyDischarges] = useState(760);
  const [baselineReadmitRate, setBaselineReadmitRate] = useState(21.2);
  const [interventionReductionPct, setInterventionReductionPct] = useState(28);
  const [avgReadmissionLos, setAvgReadmissionLos] = useState(6.2);
  const [currency, setCurrency] = useState<'USD' | 'INR'>('INR');

  // Combine live cohort averages with department benchmark series
  const departmentData = useMemo(() => {
    return DEPARTMENT_BENCHMARKS.map((row) => {
      const deptPatients = patients.filter((p) => p.department === row.department);
      const liveMeanRisk = deptPatients.length
        ? Number(
            (
              deptPatients.reduce((sum, p) => sum + p.riskScore, 0) / deptPatients.length
            ).toFixed(1)
          )
        : row.currentRate;
      return {
        ...row,
        liveCohortCount: deptPatients.length,
        liveMeanRisk,
      };
    });
  }, [patients]);

  // Bed-capacity math
  const impact = useMemo(() => {
    const baselineReadmissionsPerMonth = (monthlyDischarges * baselineReadmitRate) / 100;
    const preventedPerMonth = Math.round(
      baselineReadmissionsPerMonth * (interventionReductionPct / 100)
    );
    const bedDaysFreedPerMonth = Math.round(preventedPerMonth * avgReadmissionLos);
    const equivalentNewBeds = Number((bedDaysFreedPerMonth / 30).toFixed(1));
    const costPerReadmissionUsd = 14800;
    const costPerReadmissionInr = 165000;
    const annualSavings =
      preventedPerMonth *
      12 *
      (currency === 'USD' ? costPerReadmissionUsd : costPerReadmissionInr);

    return {
      baselineReadmissionsPerMonth: Math.round(baselineReadmissionsPerMonth),
      preventedPerMonth,
      bedDaysFreedPerMonth,
      equivalentNewBeds,
      annualSavings,
    };
  }, [
    monthlyDischarges,
    baselineReadmitRate,
    interventionReductionPct,
    avgReadmissionLos,
    currency,
  ]);

  function formatCurrency(value: number): string {
    if (currency === 'USD') {
      return `$${(value / 1_000_000).toFixed(2)}M`;
    }
    const crores = value / 10_000_000;
    return `₹${crores.toFixed(2)} Cr`;
  }

  return (
    <div className="space-y-6">
      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Department Readmission Comparison */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              30-Day Readmission Rate by Department
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Comparing historical baseline, national benchmark, and current assisted rate (%)
            </p>
          </div>

          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={departmentData}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="baselineRate"
                  name="Pre-AI Baseline (%)"
                  fill="#94A3B8"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="currentRate"
                  name="HexaCare Assisted (%)"
                  fill="#0F766E"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 6-Month Trajectory */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              6-Month Hospital Readmission Trend
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Monthly 30-day readmission rate before vs. after care coordination rollout
            </p>
          </div>

          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={MONTHLY_TREND_DATA}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[10, 25]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="baseline"
                  name="Expected Baseline (%)"
                  stroke="#94A3B8"
                  fill="#E2E8F0"
                  fillOpacity={0.5}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="assisted"
                  name="With HexaCare (%)"
                  stroke="#0F766E"
                  fill="#99F6E4"
                  fillOpacity={0.35}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Bonus: Bed-Capacity & Financial Impact Estimator */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bed-Capacity & Cost Impact Estimator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Adjust hospital volume and intervention adherence to model bed-days freed and annual readmission savings
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start">
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                currency === 'INR'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              INR (₹)
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                currency === 'USD'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              USD ($)
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sliders */}
          <div className="lg:col-span-6 space-y-5">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700">Monthly Hospital Discharges</label>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {monthlyDischarges} patients/mo
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={2500}
                step={20}
                value={monthlyDischarges}
                onChange={(e) => setMonthlyDischarges(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700">Baseline 30-Day Readmission Rate</label>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {baselineReadmitRate.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={32}
                step={0.5}
                value={baselineReadmitRate}
                onChange={(e) => setBaselineReadmitRate(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700">
                  Relative Readmission Reduction from Targeted Care
                </label>
                <span className="font-mono font-semibold tabular-nums text-teal-700">
                  {interventionReductionPct}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={1}
                value={interventionReductionPct}
                onChange={(e) => setInterventionReductionPct(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700">Average Readmission Length of Stay</label>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {avgReadmissionLos.toFixed(1)} days
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={12}
                step={0.2}
                value={avgReadmissionLos}
                onChange={(e) => setAvgReadmissionLos(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </div>
          </div>

          {/* Calculated Impact Outputs */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            <div className="bg-slate-50 p-5">
              <div className="text-xs text-slate-500">Avoided Readmissions / Month</div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {impact.preventedPerMonth}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Out of {impact.baselineReadmissionsPerMonth} baseline
              </div>
            </div>

            <div className="bg-slate-50 p-5">
              <div className="text-xs text-slate-500">Hospital Bed-Days Freed / Month</div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-teal-800">
                {impact.bedDaysFreedPerMonth}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Available for acute admissions
              </div>
            </div>

            <div className="bg-slate-50 p-5">
              <div className="text-xs text-slate-500">Effective New Inpatient Beds</div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                +{impact.equivalentNewBeds}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Zero new ward construction
              </div>
            </div>

            <div className="bg-slate-50 p-5">
              <div className="text-xs text-slate-500">Projected Annual Savings</div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
                {formatCurrency(impact.annualSavings)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Direct avoidable stay cost
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Department Detail Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Department Breakdown & Active Worklist Load
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-4">Department</th>
                <th className="py-3 px-4 text-right">Monthly Discharges</th>
                <th className="py-3 px-4 text-right">Baseline Rate</th>
                <th className="py-3 px-4 text-right">Current Rate</th>
                <th className="py-3 px-4 text-right">Delta</th>
                <th className="py-3 pl-4 pr-5 text-right">Active Worklist Cases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {departmentData.map((row) => {
                const delta = Number((row.currentRate - row.baselineRate).toFixed(1));
                return (
                  <tr key={row.department} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-4 font-medium text-slate-900">
                      {row.department}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.discharges}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {row.baselineRate}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {row.currentRate}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {delta}%
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right font-mono tabular-nums text-slate-700">
                      {row.liveCohortCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
