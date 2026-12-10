import { ArrowRight, CheckCircle2 } from 'lucide-react';

type AppView = 'worklist' | 'review' | 'analytics' | 'ingest' | 'blueprint';

interface BlueprintGuideViewProps {
  onNavigate: (view: AppView) => void;
}

const TEAM_ROLES = [
  {
    number: '01',
    designation: 'Data & Machine Learning Engineer',
    stackFocus: 'Python · Scikit-Learn / XGBoost · SHAP · UCI Dataset',
    summary:
      'Owns the readmission prediction model and explains why each patient gets a specific score.',
    responsibilities: [
      'Clean the UCI "Diabetes 130-US Hospitals" dataset (age, length of stay, prior inpatient/ER visits, HbA1c, insulin changes, medications).',
      'Train an interpretable baseline (Logistic Regression or Gradient Boosted Trees) and extract top SHAP risk drivers per patient.',
      'Build the synthetic intervention mapping table linking drivers (e.g., high polypharmacy -> Pharmacist Medication Review).',
    ],
    demoRole:
      'Explains the ML model metrics, feature importance, and shows live risk scoring during the judges Q&A.',
  },
  {
    number: '02',
    designation: 'Backend & API Engineer',
    stackFocus: 'Node / FastAPI · PostgreSQL · AWS · Gemini API',
    summary:
      'Connects patient records, ML inference, database storage, and AI plain-language generation.',
    responsibilities: [
      'Design PostgreSQL tables: patients, risk_predictions, interventions, clinician_reviews, and follow_up_tasks.',
      'Expose clean REST APIs: POST /api/score (single & CSV batch), PATCH /api/review, and POST /api/ai/discharge-summary.',
      'Integrate server-side LLM generation for plain-language discharge guides in regional languages and automated SMS reminders.',
    ],
    demoRole:
      'Walks judges through the architecture diagram, API flow, and security (clinician-in-the-loop audit trail).',
  },
  {
    number: '03',
    designation: 'Frontend & Clinical UX Designer',
    stackFocus: 'React · TypeScript · Tailwind CSS · Recharts',
    summary:
      'Turns raw predictions into a fast, zero-clutter hospital workflow for busy nurses and doctors.',
    responsibilities: [
      'Build the Prioritized Care Coordinator Worklist sorted by 30-day risk score with department & review filters.',
      'Design the Clinician Review workspace: explainable risk driver bars, intervention checkboxes, and follow-up status tracker.',
      'Build the Department Readmission Dashboard and interactive Bed-Capacity Impact calculator.',
    ],
    demoRole:
      'Drives the live screen share during the 3-minute hackathon pitch smoothly from Worklist -> Review -> Multilingual Guide.',
  },
  {
    number: '04',
    designation: 'Clinical Workflow & Product Lead',
    stackFocus: 'Healthcare Domain · Pitch Deck · QA Testing',
    summary:
      'Makes sure the app solves the real hospital problem and delivers a winning judge presentation.',
    responsibilities: [
      'Define realistic patient personas (e.g., high-risk elderly diabetes patient with 3 prior stays & Telugu discharge need).',
      'Verify every Minimum Scope + Bonus rubric requirement works end-to-end before submission.',
      'Craft the 5-slide pitch: Problem (30-day readmission cost & bed crunch) -> Live Demo -> Bed-Capacity ROI -> Next Steps.',
    ],
    demoRole:
      'Opens the pitch with the hospital story, frames clinician-in-the-loop safety, and closes with bed-capacity ROI.',
  },
];

const SCOPE_MATRIX: Array<{
  group: 'Minimum Scope' | 'Expected Capability' | 'Bonus';
  requirement: string;
  implementation: string;
  targetView: AppView;
  actionLabel: string;
}> = [
  {
    group: 'Minimum Scope',
    requirement: '1. Train or apply a simple model on a public dataset and score patients',
    implementation:
      'Calibrated UCI Diabetes 130-US Hospitals logistic regression + LACE index scoring single intakes and CSV batches.',
    targetView: 'ingest',
    actionLabel: 'Open Patient Intake',
  },
  {
    group: 'Minimum Scope',
    requirement: '2. Explain the top risk drivers for each patient',
    implementation:
      'SHAP-style additive percentage-point contributions with observed values and clinical rationales.',
    targetView: 'review',
    actionLabel: 'Inspect Risk Drivers',
  },
  {
    group: 'Minimum Scope',
    requirement: '3. Prioritized worklist with suggested interventions',
    implementation:
      'Risk-sorted care coordinator queue with filter tabs, top drivers, and driver-mapped interventions.',
    targetView: 'worklist',
    actionLabel: 'Open Worklist',
  },
  {
    group: 'Minimum Scope',
    requirement: '4. Clinician review and follow-up tracking screen',
    implementation:
      'Clinician sign-off workflow (Approve / Modify / Flag), custom interventions, and Day +2/+7/+14/+30 follow-up log.',
    targetView: 'review',
    actionLabel: 'Open Clinician Review',
  },
  {
    group: 'Expected Capability',
    requirement: 'Dashboard of readmission trends by department',
    implementation:
      'Department comparison bar chart (baseline vs. assisted) and 6-month readmission trajectory.',
    targetView: 'analytics',
    actionLabel: 'Open Analytics',
  },
  {
    group: 'Bonus',
    requirement: 'Patient-friendly discharge instructions in a regional language',
    implementation:
      'AI-generated 6th-grade reading level discharge guide in English, Hindi, Telugu, Tamil, Kannada, or Spanish.',
    targetView: 'review',
    actionLabel: 'Try Regional Guide',
  },
  {
    group: 'Bonus',
    requirement: 'Automated follow-up reminder messages',
    implementation:
      'One-click AI SMS/WhatsApp reminder composer tied to each follow-up task and patient language.',
    targetView: 'review',
    actionLabel: 'Compose Reminder',
  },
  {
    group: 'Bonus',
    requirement: 'Bed-capacity impact estimate',
    implementation:
      'Interactive simulator calculating avoided readmissions, bed-days freed, equivalent beds, and annual cost savings.',
    targetView: 'analytics',
    actionLabel: 'Open Simulator',
  },
];

export default function BlueprintGuideView({ onNavigate }: BlueprintGuideViewProps) {
  return (
    <div className="space-y-6">
      {/* Executive Problem Breakdown */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="max-w-3xl">
          <h1 className="text-xl font-semibold text-slate-900">
            Hackathon Problem Analysis, Team Designations & Architecture Guide
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your problem statement asks for an{' '}
            <strong className="font-semibold text-slate-900">
              AI Hospital Readmission Risk & Care Coordination Assistant
            </strong>{' '}
            that spots high-risk patients <em>before discharge</em>, explains <em>why</em> they are at risk, suggests targeted interventions, keeps a <em>clinician in the loop</em> for every sign-off, and tracks 30-day follow-ups. Every required screen and bonus feature is already live in this workspace so your team can understand the full flow and demo immediately.
          </p>
        </div>

        {/* End-to-End 4-Step Flow */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 p-4">
            <div className="text-xs font-mono text-teal-800 font-semibold">Step 01 · Ingest</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">Patient Data Input</div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Demographics, LOS, prior inpatient/ER visits, HbA1c, insulin changes, and medications via form or UCI CSV.
            </p>
          </div>
          <div className="bg-slate-50 p-4">
            <div className="text-xs font-mono text-teal-800 font-semibold">Step 02 · Predict</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">Risk + Explainability</div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              ML model computes 0–100% 30-day risk score, LACE index, and exact point contribution per risk driver.
            </p>
          </div>
          <div className="bg-slate-50 p-4">
            <div className="text-xs font-mono text-teal-800 font-semibold">Step 03 · Review</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">Clinician Sign-Off</div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Doctor/RN reviews prioritized queue, edits/approves interventions, and signs off before discharge.
            </p>
          </div>
          <div className="bg-slate-50 p-4">
            <div className="text-xs font-mono text-teal-800 font-semibold">Step 04 · Follow-Up</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">Patient Care & ROI</div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Multilingual plain-language discharge guide, automated reminders, and bed-capacity impact tracking.
            </p>
          </div>
        </div>
      </section>

      {/* Recommended Team Designations */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Recommended Team Designations (4-Member Split for Beginners)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Assign one role per teammate (or combine Roles 03 & 04 for a 3-person team) so everyone has a clear, non-overlapping responsibility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TEAM_ROLES.map((role) => (
            <article
              key={role.number}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {role.number}. {role.designation}
                  </h3>
                </div>
                <div className="mt-2 text-xs font-mono text-teal-800">{role.stackFocus}</div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{role.summary}</p>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {role.responsibilities.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                <span className="font-medium text-slate-800">During Pitch: </span>
                {role.demoRole}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Requirement-to-Live-Feature Checklist */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Hackathon Rubric Coverage — Live Demo Shortcuts
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every Minimum Scope item and all 3 Bonus features from your problem statement are wired into this app. Click any row to jump directly to that screen during your demo.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-4">Category</th>
                <th className="py-3 px-4">Problem Statement Requirement</th>
                <th className="py-3 px-4">How It Works Here</th>
                <th className="py-3 pl-4 pr-5 text-right">Demo Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {SCOPE_MATRIX.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/80">
                  <td className="py-3.5 pl-5 pr-4 font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-slate-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{row.group}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-slate-900">{row.requirement}</td>
                  <td className="py-3.5 px-4 text-slate-600">{row.implementation}</td>
                  <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onNavigate(row.targetView)}
                      className="inline-flex items-center gap-1 text-teal-800 hover:text-teal-950 font-medium cursor-pointer"
                    >
                      <span>{row.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
