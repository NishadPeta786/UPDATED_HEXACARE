import { useMemo, useState } from 'react';
import { Building2, CheckCircle2, Star } from 'lucide-react';
import type { HospitalRatingSummary, PublicHospitalReview } from '../types/clinical.ts';

export function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'xs' | 'sm' | 'md';
}) {
  const rounded = Math.round(rating);
  const iconClass =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <span
      className="inline-flex items-center gap-0.5 shrink-0"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconClass} ${
            star <= rounded
              ? 'fill-amber-400 text-amber-500'
              : 'fill-slate-100 text-slate-300'
          }`}
        />
      ))}
    </span>
  );
}

interface HospitalRatingsSectionProps {
  reviews: PublicHospitalReview[];
  summary: HospitalRatingSummary | null;
  initialHospitalId?: string;
  heading?: string;
  subheading?: string;
  showHospitalFilter?: boolean;
  maxVisible?: number;
}

type StarFilter = 'all' | '5' | '4' | '3_or_less';

export default function HospitalRatingsSection({
  reviews,
  summary,
  initialHospitalId = 'all',
  heading = 'Verified Hospital Ratings & Patient Feedback',
  subheading = 'Transparent ratings and recovery experiences shared directly by HexaCare patients to help new patients choose care with confidence.',
  showHospitalFilter = true,
  maxVisible,
}: HospitalRatingsSectionProps) {
  const [hospitalFilter, setHospitalFilter] = useState<string>(initialHospitalId);
  const [starFilter, setStarFilter] = useState<StarFilter>('all');

  const hospitalOptions = useMemo(() => {
    if (summary?.byHospital?.length) {
      return summary.byHospital;
    }
    const map = new Map<string, { hospitalId: string; hospitalName: string; count: number; sum: number }>();
    for (const r of reviews) {
      const prev = map.get(r.hospitalId) ?? {
        hospitalId: r.hospitalId,
        hospitalName: r.hospitalName,
        count: 0,
        sum: 0,
      };
      prev.count += 1;
      prev.sum += r.overallRating;
      map.set(r.hospitalId, prev);
    }
    return Array.from(map.values()).map((entry) => ({
      hospitalId: entry.hospitalId,
      hospitalName: entry.hospitalName,
      averageRating: entry.count > 0 ? Number((entry.sum / entry.count).toFixed(1)) : 0,
      totalReviews: entry.count,
    }));
  }, [reviews, summary]);

  const hospitalScopedReviews = useMemo(() => {
    if (hospitalFilter === 'all') return reviews;
    return reviews.filter((r) => r.hospitalId === hospitalFilter);
  }, [reviews, hospitalFilter]);

  const scopedStats = useMemo(() => {
    const dist: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of hospitalScopedReviews) {
      const clamped = Math.min(5, Math.max(1, Math.round(r.overallRating))) as 1 | 2 | 3 | 4 | 5;
      dist[clamped] += 1;
      sum += clamped;
    }
    const total = hospitalScopedReviews.length;
    const avg = total > 0 ? Number((sum / total).toFixed(1)) : 0;
    return { total, avg, dist };
  }, [hospitalScopedReviews]);

  const filteredReviews = useMemo(() => {
    const list = hospitalScopedReviews.filter((r) => {
      if (starFilter === '5') return r.overallRating === 5;
      if (starFilter === '4') return r.overallRating === 4;
      if (starFilter === '3_or_less') return r.overallRating <= 3;
      return true;
    });
    return maxVisible ? list.slice(0, maxVisible) : list;
  }, [hospitalScopedReviews, starFilter, maxVisible]);

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-950">{heading}</h2>
          <p className="mt-1 text-xs text-slate-600 max-w-2xl leading-relaxed">{subheading}</p>
        </div>

        {showHospitalFilter && hospitalOptions.length > 0 && (
          <div className="shrink-0">
            <label htmlFor="ratings-hospital-filter" className="sr-only">
              Filter by hospital
            </label>
            <select
              id="ratings-hospital-filter"
              value={hospitalFilter}
              onChange={(e) => setHospitalFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            >
              <option value="all">
                All HexaCare Hospitals ({summary?.totalReviews ?? reviews.length})
              </option>
              {hospitalOptions.map((h) => (
                <option key={h.hospitalId} value={h.hospitalId}>
                  {h.hospitalName} ({h.totalReviews > 0 ? `${h.averageRating.toFixed(1)}★ · ${h.totalReviews}` : 'No reviews yet'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Aggregate Rating Score + 5-Star to 1-Star Distribution */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pb-5 border-b border-slate-200">
        <div className="md:col-span-4 space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold font-mono tabular-nums text-slate-950">
              {scopedStats.total > 0 ? scopedStats.avg.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-mono text-slate-500">/ 5.0</span>
          </div>
          <StarRow rating={scopedStats.avg} size="md" />
          <div className="text-xs text-slate-600 font-mono tabular-nums">
            Based on {scopedStats.total} verified patient{' '}
            {scopedStats.total === 1 ? 'review' : 'reviews'}
          </div>
        </div>

        <div className="md:col-span-8 space-y-2">
          {([5, 4, 3, 2, 1] as const).map((stars) => {
            const count = scopedStats.dist[stars];
            const pct = scopedStats.total > 0 ? Math.round((count / scopedStats.total) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="w-12 font-mono tabular-nums text-slate-700 shrink-0">
                  {stars} star{stars === 1 ? '' : 's'}
                </span>
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      stars >= 4
                        ? 'bg-teal-700'
                        : stars === 3
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono tabular-nums text-slate-500 shrink-0">
                  {count} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Star Rating Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              { id: 'all', label: `All Ratings (${hospitalScopedReviews.length})` },
              { id: '5', label: `5 Stars (${scopedStats.dist[5]})` },
              { id: '4', label: `4 Stars (${scopedStats.dist[4]})` },
              {
                id: '3_or_less',
                label: `3 Stars & Below (${scopedStats.dist[3] + scopedStats.dist[2] + scopedStats.dist[1]})`,
              },
            ] as Array<{ id: StarFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStarFilter(tab.id)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                starFilter === tab.id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500">
          Verified patient submissions · Updated live
        </span>
      </div>

      {/* Review List */}
      {filteredReviews.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
          No patient reviews match this filter yet.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {filteredReviews.map((review) => (
            <article key={review.id} className="py-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <StarRow rating={review.overallRating} size="sm" />
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {review.overallRating}.0 / 5
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-semibold text-slate-900">
                    {review.reviewerDisplayName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Verified Patient</span>
                  </span>
                </div>

                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  {review.submittedDate ? `${review.submittedDate} · ` : ''}
                  {review.submittedAt}
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{review.description}</p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>{review.hospitalName}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{review.department}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Home Recovery:{' '}
                  <span
                    className={
                      review.recoveryFeeling === 'Better'
                        ? 'text-emerald-700 font-medium'
                        : review.recoveryFeeling === 'Worse'
                          ? 'text-red-700 font-medium'
                          : 'text-amber-700 font-medium'
                    }
                  >
                    {review.recoveryFeeling}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Via {review.submittedVia}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
