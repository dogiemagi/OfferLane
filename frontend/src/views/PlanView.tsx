import { useEffect, useRef, useState } from "react";
import { getPlan, patchPlan, saveMock } from "../api";
import Icon from "../Icon";
import PlanStep from "../steps/PlanStep";
import type { MockAnswer, MockReport, ResumeReview, SavedPlan, StudyPlan } from "../types";

type SaveState = "saved" | "saving" | "error";

/** Loads one saved plan and keeps edits (progress, extra questions, review) in sync with the server. */
export default function PlanView({ id, onBack, onEdit }: { id: number; onBack: () => void; onEdit: (p: SavedPlan) => void }) {
  const [data, setData] = useState<SavedPlan | null>(null);
  const [error, setError] = useState("");
  const [save, setSave] = useState<SaveState>("saved");
  const pending = useRef<Partial<SavedPlan>>({});
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setData(null); setError("");
    getPlan(id).then(setData).catch((e) => setError(e.message));
  }, [id]);

  const flush = async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    setSave("saving");
    try { await patchPlan(id, patch); setSave(Object.keys(pending.current).length ? "saving" : "saved"); }
    catch { pending.current = { ...patch, ...pending.current }; setSave("error"); }
  };
  // Debounce saves so ticking many boxes quickly sends one request.
  const queue = (patch: Partial<SavedPlan>) => {
    pending.current = { ...pending.current, ...patch };
    setSave("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  };
  useEffect(() => () => { window.clearTimeout(timer.current); void flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="alert" role="alert"><Icon name="alert" size={16} />{error} <button className="btn sm" onClick={onBack}>Back to dashboard</button></div>;
  if (!data) return <div className="loading"><div className="spin" /><div><b>Opening your plan</b></div></div>;

  const update = (patch: Partial<SavedPlan>) => { setData({ ...data, ...patch }); queue(patch); };

  return (
    <>
      <div className="crumbs">
        <button className="btn ghost sm" onClick={onBack}><Icon name="arrowLeft" size={15} />Dashboard</button>
        <span className={"save " + save} role="status">
          {save === "saved" ? <><Icon name="check" size={14} />Saved</> : save === "saving" ? "Saving…" : <>Not saved <button className="btn sm" onClick={flush}>Retry</button></>}
        </span>
      </div>
      <PlanStep
        plan={data.plan}
        setPlan={(plan: StudyPlan) => update({ plan })}
        profile={data.profile}
        goal={data.goal}
        done={data.done}
        setDone={(done) => update({ done })}
        review={data.review}
        setReview={(review: ResumeReview) => update({ review })}
        onMockDone={(answers: MockAnswer[], report: MockReport) => { saveMock(id, answers, report).catch(() => undefined); }}
        onEdit={() => onEdit(data)}
        planId={id}
        createdAt={data.created_at}
        onPlanChanged={() => { getPlan(id).then((p) => setData((d) => (d ? { ...d, plan: p.plan } : p))).catch(() => undefined); }}
      />
    </>
  );
}
