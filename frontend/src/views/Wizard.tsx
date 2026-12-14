import { useState } from "react";
import { savePlan } from "../api";
import Icon from "../Icon";
import UploadStep from "../steps/UploadStep";
import ReviewStep from "../steps/ReviewStep";
import GoalStep from "../steps/GoalStep";
import { EMPTY_GOAL, type Goal, type Profile } from "../types";

const STEPS = ["Resume", "Review", "Goal"];

/** New plan: resume → review → goal; the generated plan is saved to the account. */
export default function Wizard({ onCreated, onCancel, start }: {
  onCreated: (id: number) => void; onCancel: () => void; start?: { profile: Profile; goal: Goal };
}) {
  const [step, setStep] = useState(start ? 1 : 0);
  const [profile, setProfile] = useState<Profile | null>(start?.profile ?? null);
  const [goal, setGoal] = useState<Goal>(start?.goal ?? EMPTY_GOAL);

  return (
    <div className="narrow">
      <div className="crumbs"><button className="btn ghost sm" onClick={onCancel}><Icon name="arrowLeft" size={15} />Dashboard</button></div>
      <ol className="stepper" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="dot">{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
            <span className="lbl">{s}</span>
          </li>
        ))}
      </ol>
      {step === 0 && (
        <UploadStep onDone={(p) => {
          const { suggested_role, ...rest } = p;
          setProfile(rest);
          if (suggested_role && !goal.role) setGoal({ ...goal, role: suggested_role });
          setStep(1);
        }} />
      )}
      {step === 1 && profile && <ReviewStep profile={profile} onBack={() => setStep(0)} onNext={(p) => { setProfile(p); setStep(2); }} />}
      {step === 2 && profile && (
        <GoalStep profile={profile} goal={goal} onBack={() => setStep(1)}
          onPlan={async (g, plan) => { const saved = await savePlan(profile, g, plan); onCreated(saved.id); }} />
      )}
    </div>
  );
}
