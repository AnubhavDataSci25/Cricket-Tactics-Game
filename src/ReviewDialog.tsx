import { useEffect, useRef } from "react";
import type { Contact } from "./contact";
import type { Delivery } from "./physics";
import { resolveReview, type Review, type newReviews } from "./review";
import { outAtCrease, type CreaseCheck } from "./thirdUmpire";
import { ReviewPlayer } from "./ReviewPlayer";

export type Pending = (
  | (Review & { crease?: undefined })
  | { crease: CreaseCheck; name: string; reviewed: true }
) & {
  delivery: Delivery;
  contact: Contact;
  finish: (reviewed: boolean) => void;
};

const verdict = (out: boolean) => (out ? "OUT" : "NOT OUT");

export function Evidence({
  contact: c,
  delivery: d,
  decision,
  crease = null,
  night = false,
}: {
  contact: Contact;
  delivery: Delivery;
  decision: Review | null;
  crease?: CreaseCheck | null;
  night?: boolean;
}) {
  const a = decision?.appeal;
  const result = crease
    ? outAtCrease(crease)
    : decision?.reviewed
      ? a?.out
      : a?.original;
  return (
    <div className="evidence">
      <ReviewPlayer
        night={night}
        contact={c}
        delivery={d}
        crease={crease}
        tracking={a?.kind === "LBW"}
        verdict={result}
      />
      {crease ? (
        <div className="checks">
          <div>
            End<b>{crease.end}’s</b>
          </div>
          <div>
            Return
            <b>
              {crease.kind === "Stumping"
                ? "Keeper"
                : crease.direct
                  ? "Direct hit"
                  : "Gather"}
            </b>
          </div>
          <div>
            At bail break
            <b>
              {Math.abs(crease.margin * 1000).toFixed(1)} ms{" "}
              {result ? "late" : "safe"}
            </b>
          </div>
        </div>
      ) : (
        <div className="checks">
          <div>
            Edge check<b>{c.miss ? "No bat" : c.label}</b>
          </div>
          {a?.kind === "LBW" && (
            <>
              <div>
                Pitching<b>{a.pitching}</b>
              </div>
              <div>
                Impact<b>{a.contact}</b>
              </div>
              <div>
                Wickets<b>{a.wickets}</b>
              </div>
            </>
          )}
          {a && (
            <div>
              On field<b>{verdict(a.original)}</b>
            </div>
          )}
        </div>
      )}
      {result !== undefined && (
        <div className="ruling" aria-live="polite">
          <b style={{ color: result ? "#ff8490" : "var(--lime)" }}>
            {verdict(result)}
          </b>
          <span>
            {crease
              ? crease.kind + " · Third umpire"
              : !decision?.reviewed
                ? "On-field decision"
                : a?.call
                  ? "Umpire’s call"
                  : a?.original === a?.out
                    ? "Decision upheld"
                    : "Overturned"}
          </span>
        </div>
      )}
      {!crease && (
        <small>
          Simulated tracking · {Math.round(d.speed * 3.6)} km/h ·{" "}
          {d.round ? "Round" : "Over"} the wicket
        </small>
      )}
    </div>
  );
}

export function ReviewDialog({
  pending: p,
  night = false,
  reviews,
  challenge,
}: {
  pending: Pending;
  night?: boolean;
  reviews: ReturnType<typeof newReviews>;
  challenge: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const lost = !p.crease && resolveReview(reviews, p).lost;
  const who = !p.crease && p.side === "user" ? "Your" : "CPU";
  return (
    <dialog
      ref={dialog}
      aria-label={p.crease ? "Third umpire" : "Decision review"}
      className={p.reviewed ? "drs screening" : "drs"}
      onCancel={(e) => e.preventDefault()}
    >
      <div className="match-panel-title">
        {p.crease
          ? "Third umpire · " + p.name
          : "DRS · " +
            p.appeal.kind +
            " · " +
            (p.reviewed ? who + " review" : "On-field decision")}
      </div>
      {p.crease ? (
        <>
          <Evidence
            night={night}
            contact={p.contact}
            delivery={p.delivery}
            decision={null}
            crease={p.crease}
          />
          <p>Automatic referral · No review charged</p>
        </>
      ) : p.reviewed ? (
        <>
          <Evidence
            night={night}
            contact={p.contact}
            delivery={p.delivery}
            decision={p}
          />
          <p>
            {who} review {lost ? "lost" : "retained"} ·{" "}
            {reviews[p.side] - Number(lost)} remaining
          </p>
        </>
      ) : (
        <>
          <div className="on-field">
            {p.appeal.kind === "LBW" ? "LBW appeal" : "Caught · Edge appeal"}
            <b>{verdict(p.appeal.original)}</b>
            <p>
              {reviews.user} {reviews.user === 1 ? "review" : "reviews"}{" "}
              remaining this innings
            </p>
          </div>
        </>
      )}
      <div className="drs-actions">
        {!p.reviewed && (
          <button className="challenge" onClick={challenge}>
            Review <kbd>U</kbd>
          </button>
        )}
        <button onClick={() => p.finish(p.reviewed)}>
          {p.reviewed ? "Continue" : "Accept"} <kbd>Space</kbd>
        </button>
      </div>
    </dialog>
  );
}
