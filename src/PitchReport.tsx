import { spinLength } from "./aerodynamics";
import { sample, wornSurface, wearLevel, type Delivery } from "./physics";
export function PitchReport({
  surface,
  delivery: d,
  wear,
  end,
  contact,
}: {
  surface: number;
  delivery: Delivery | null;
  wear: number[];
  end: number;
  contact?: import("./contact").Contact;
}) {
  const pitch = wornSurface(surface, wearLevel(wear, end));
  const points = d
    ? Array.from({ length: 101 }, (_, i) => sample(d, (d.seconds * i) / 100))
    : [];
  const x = (z: number) => 18 + z * 20;
  const impact = points.at(-1);
  const flight = d?.flight;
  const movement = (v: number) => {
    const cm = Math.round(Math.abs(v) * 100);
    return cm + " cm" + (cm === 0 ? "" : v > 0 ? " off" : " leg");
  };
  const rpm = (w: [number, number, number]) =>
    Math.round((spinLength(w) * 30) / Math.PI);
  const shape =
    d &&
    flight &&
    (d.spin
      ? flight.skid
        ? "Skid"
        : d.variation === 4
          ? "Topspin dip"
          : "Spin drift"
      : d.variation >= 6
        ? "Cutter"
        : flight.reverse
          ? "Reverse swing"
          : [4, 5].includes(d.variation)
            ? "Conventional swing"
            : "Seam");
  return (
    <div className="pitchReport">
      <h3>{pitch.name} pitch</h3>
      <p>{pitch.report}</p>
      <div className="conditions">
        {[
          ["Bounce", pitch.bounce / 0.75],
          ["Pace", pitch.pace],
          ["Seam", pitch.seam / 2],
          ["Turn", pitch.grip / 2],
        ].map(([name, n]) => (
          <div key={name}>
            {name}
            <div>
              <span style={{ width: Math.min(1, Number(n)) * 100 + "%" }} />
            </div>
          </div>
        ))}
      </div>
      <div className="wearPanel">
        <div>
          <b>Pitch wear</b>
          <small>
            Each end shows its most worn patch. Darker squares indicate more
            wear.
          </small>
        </div>
        {[0, 1].map((e) => (
          <div key={e} className={e === end ? "endNow" : ""}>
            <b>
              End {e + 1} · {Math.round(wearLevel(wear, e) * 100)}%
            </b>
            <div className="patchGrid">
              {wear.slice(e * 9, e * 9 + 9).map((v, i) => (
                <span
                  key={i}
                  title={
                    ["Full", "Good", "Short"][Math.floor(i / 3)] +
                    " · " +
                    Math.round(v * 100) +
                    "%"
                  }
                  style={{
                    background: "hsl(37 53% " + (77 - v * 59) + "%)",
                    outline: d?.cell === e * 9 + i ? "2px solid #baf958" : "",
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      {contact && (
        <div className="lastShot">
          <div className="blade">
            <span
              style={{
                left:
                  Math.max(-12, Math.min(112, 50 + contact.across * 680)) + "%",
                top:
                  Math.max(-10, Math.min(110, 64 - contact.along * 160)) + "%",
              }}
            />
          </div>
          <div>
            <b>
              {contact.shot} · {contact.label}
            </b>
            {contact.mode < 2 && contact.power != null && (
              <small>
                {contact.power}% power
                {contact.target != null &&
                  " · Aim " +
                    Math.round((contact.target * 180) / Math.PI) +
                    "°"}
                {!contact.miss &&
                  " · Exit " +
                    Math.round((contact.angle * 180) / Math.PI) +
                    "°"}
              </small>
            )}
            <small>
              {contact.miss
                ? "No bat contact"
                : Math.round(contact.exitSpeed * 3.6) +
                  " km/h off the bat"}{" "}
              ·{" "}
              {contact.depth > 0.32
                ? "Front foot"
                : contact.depth < -0.32
                  ? "Back foot"
                  : "Neutral"}
            </small>
          </div>
        </div>
      )}
      {!d || !impact ? (
        <p>
          After a delivery, open this report to review its flight, bounce and
          movement.
        </p>
      ) : (
        <>
          <h3>Last delivery · {d.name}</h3>
          {flight && (
            <div className="flightReadout">
              <strong>{shape}</strong>
              <span>
                {rpm(flight.pre.omega)} → {rpm(flight.post.omega)} rpm
              </span>
              <span>Ball wear {Math.round(100 * flight.air.roughness)}%</span>
            </div>
          )}
          <svg
            viewBox="0 0 426 212"
            aria-label="Side and overhead views of the last ball"
          >
            <rect width="426" height="212" fill="#0c1525" rx="10" />
            <g fill="#bfcfe1" fontSize="10" fontWeight="650" letterSpacing="1">
              <text x="16" y="19">
                SIDE VIEW
              </text>
              <text x="16" y="119">
                OVERHEAD
              </text>
              <text x="390" y="142">
                {d.side === 1 ? "OFF" : "LEG"}
              </text>
              <text x="390" y="194">
                {d.side === 1 ? "LEG" : "OFF"}
              </text>
            </g>
            <path d="M18 92H374" stroke={pitch.tint} strokeWidth="5" />
            <rect
              x="18"
              y="142"
              width="356"
              height="47"
              fill={pitch.tint}
              opacity=".2"
            />
            <path d="M18 165.5H374" stroke="#ffffff55" strokeDasharray="5 4" />
            <path
              d={"M" + x(d.land) + " 27V194"}
              stroke="#a8c5ed70"
              strokeDasharray="3 3"
            />
            {flight && (
              <line
                x1={x(0)}
                y1={165.5 - d.releaseX * d.side * 32}
                x2={x(d.land)}
                y2={165.5 - (flight.post.start.x - d.swing) * d.side * 32}
                stroke="#74d7ff"
                strokeWidth="1.8"
                strokeDasharray="5 4"
              />
            )}
            {[false, true].map((top) => {
              const y = (p: typeof impact) =>
                top ? 165.5 - p.x * d.side * 32 : 89 - p.height * 26;
              return (
                <g key={String(top)}>
                  <polyline
                    points={points.map((p) => x(p.z) + "," + y(p)).join(" ")}
                    stroke="#bdf766"
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={x(d.land)}
                    cy={y(sample(d, d.bounceAt))}
                    r="4"
                    fill="#ffca62"
                  />
                  <circle
                    cx={374}
                    cy={y(impact)}
                    r="4.5"
                    fill="#ff5166"
                    stroke="white"
                  />
                </g>
              );
            })}
          </svg>
          <div className="stats">
            {[
              ["Release", Math.round(d.speed * 3.6) + " km/h"],
              ["After bounce", Math.round(d.outgoing * 3.6) + " km/h"],
              ["Length", d.length.toFixed(1) + " m"],
              ["Height at bat", Math.round(impact.height * 100) + " cm"],
              ["Air movement", movement(d.swing)],
              ["Off the pitch", movement(d.breakAngle * d.length)],
            ].map(([key, v]) => (
              <small key={key}>
                {key}
                <b>{v}</b>
              </small>
            ))}
          </div>
          <p>
            {flight && "Blue dashes show the initial line. "}Gold marks the
            bounce and red marks the batter. Sideways movement is exaggerated.
            {flight && " Spin is shown at release and after bounce."}
          </p>
        </>
      )}
    </div>
  );
}
