type Readings = {
  hr?: number | null;        // puls, bpm           (MAX30102)
  spo2?: number | null;      // %                   (MAX30102)
  tempObj?: number | null;   // temp corp, °C       (MLX90614)
  tempAmb?: number | null;   // temp ambient, °C    (MLX90614)
  bpSys?: number | null;     // tensiune sistolică  (estimat din PPG)
  bpDia?: number | null;     // tensiune diastolică
};
type Props = { connected?: boolean; readings?: Readings };

const fmt = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined || Number.isNaN(v) ? "—" : v.toFixed(d);

const fmtBp = (s?: number | null, d?: number | null) =>
  s == null || d == null ? "—" : `${Math.round(s)}/${Math.round(d)}`;

export function DigitalTwin({ connected = false, readings = {} }: Props) {
  const { hr, spo2, tempObj, tempAmb, bpSys, bpDia } = readings;

  // scară de febră: galben → portocaliu → roșu
  const FEVER_STOPS: [number, number[]][] = [
    [37.0, [247, 209, 84]],  // galben cald
    [38.0, [243, 156, 53]],  // portocaliu
    [39.5, [224, 71, 59]],   // roșu
  ];
  const feverColor = (t: number) => {
    if (t <= FEVER_STOPS[0][0]) return FEVER_STOPS[0][1];
    for (let i = 0; i < FEVER_STOPS.length - 1; i++) {
      const [t0, c0] = FEVER_STOPS[i];
      const [t1, c1] = FEVER_STOPS[i + 1];
      if (t <= t1) {
        const f = (t - t0) / (t1 - t0);
        return c0.map((c, k) => Math.round(c + (c1[k] - c) * f));
      }
    }
    return FEVER_STOPS[FEVER_STOPS.length - 1][1];
  };
  const hasTemp = connected && tempObj != null;
  const heat = hasTemp ? Math.max(0, Math.min(1, (tempObj! - 37) / 2.2)) : 0;
  const [hr_, hg_, hb_] = feverColor(hasTemp ? tempObj! : 37);

  return (
    <section className={`dtx ${connected ? "is-online" : "is-offline"}`}>
      <header className="dtx-head">
        <h3>Digital Twin <span>— Dispozitiv &amp; corp</span></h3>
        <span className="dtx-status"><i className="dtx-status-dot" />{connected ? "Conectat" : "Deconectat"}</span>
      </header>

      <svg className="dtx-svg" viewBox="0 0 700 430" role="img" aria-label="Geaman digital: dispozitiv portabil, corp si parametri fiziologici">
        <defs>
          <linearGradient id="dtxBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dde9e9" /><stop offset="1" stopColor="#c3d6d6" />
          </linearGradient>
          <linearGradient id="dtxScreen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#13434c" /><stop offset="1" stopColor="#0b262c" />
          </linearGradient>
          <linearGradient id="dtxCase" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbfdfd" /><stop offset="1" stopColor="#e6eded" />
          </linearGradient>

          {/* anatomical body (drawn once, reused for base fill + fever overlay) */}
          <g id="dtxBodyShape">
            <ellipse cx="440" cy="58" rx="23" ry="27" />
            <path d="M428,84 C424,94 408,100 396,116 C400,148 404,178 412,206 C406,224 402,236 402,248 C402,260 422,268 440,268 C458,268 478,260 478,248 C478,236 474,224 468,206 C476,178 480,148 484,116 C472,100 456,94 452,84 C448,80 432,80 428,84 Z" />
            <path d="M396,116 C380,122 372,136 368,156 C364,184 362,212 364,242 C364,252 368,260 374,262 C380,260 384,252 384,242 C386,212 388,184 390,156 C392,140 394,126 396,116 Z" />
            <path d="M484,116 C500,122 508,136 512,156 C516,184 518,212 516,242 C516,252 512,260 506,262 C500,260 496,252 496,242 C494,212 492,184 490,156 C488,140 486,126 484,116 Z" />
            <path d="M408,262 C402,300 400,344 402,380 C402,394 408,403 418,403 C428,403 432,394 432,380 C434,346 436,306 440,272 C428,268 416,266 408,262 Z" />
            <path d="M472,262 C478,300 480,344 478,380 C478,394 472,403 462,403 C452,403 448,394 448,380 C446,346 444,306 440,272 C452,268 464,266 472,262 Z" />
            <ellipse cx="420" cy="406" rx="13" ry="6" />
            <ellipse cx="460" cy="406" rx="13" ry="6" />
          </g>
        </defs>

        {/* ---------- wireless link device -> body ---------- */}
        <path className="dtx-wire" fill="none" d="M178,188 C250,178 300,172 360,170" />
        <path className="dtx-flow" fill="none" d="M178,188 C250,178 300,172 360,170" />

        {/* ---------- DEVICE (portable monitor) ---------- */}
        <g className="dtx-device">
          <rect className="dtx-case" x="26" y="104" width="150" height="196" rx="22" fill="url(#dtxCase)" />
          {/* top: grille + LED + brand */}
          <rect className="dtx-grille" x="58" y="118" width="56" height="5" rx="2.5" />
          <circle className="dtx-led" cx="150" cy="121" r="4" />
          <text className="dtx-brand" x="40" y="124">VITAL</text>
          {/* screen */}
          <rect className="dtx-screen-bg" x="42" y="136" width="118" height="92" rx="12" fill="url(#dtxScreen)" />
          <svg x="42" y="136" width="118" height="62" viewBox="0 0 118 62" preserveAspectRatio="none">
            <path className="dtx-ecg" d="M0,32 L30,32 L37,32 L43,12 L49,52 L55,32 L74,32 L80,32 L86,8 L92,56 L97,32 L118,32" />
          </svg>
          <text className="dtx-scr-hr" x="52" y="220">{fmt(hr)}<tspan className="dtx-scr-u"> bpm</tspan></text>
          <text className="dtx-scr-spo2" x="150" y="220" textAnchor="end">{fmt(spo2)}<tspan className="dtx-scr-u"> %</tspan></text>
          {/* footer: esp32 + wifi */}
          <rect className="dtx-chip" x="42" y="242" width="60" height="20" rx="6" />
          <text className="dtx-chip-t" x="72" y="256" textAnchor="middle">ESP32</text>
          <g className="dtx-wifi" transform="translate(132,244)">
            <rect x="0" y="11" width="4" height="6" rx="1.5" /><rect x="7" y="6" width="4" height="11" rx="1.5" /><rect x="14" y="1" width="4" height="16" rx="1.5" />
          </g>
          {/* buttons */}
          <circle className="dtx-btn" cx="78" cy="282" r="11" />
          <circle className="dtx-btn" cx="124" cy="282" r="11" />
        </g>

        {/* ---------- BODY ---------- */}
        <use href="#dtxBodyShape" className="dtx-figure" />
        <use
          href="#dtxBodyShape"
          className="dtx-heat"
          style={{ fill: `rgb(${hr_}, ${hg_}, ${hb_})`, opacity: heat * 0.7 }}
        />

        {/* hotspots */}
        <g className="dtx-hot"><circle className="dtx-ring" cx="440" cy="52" r="6" /><circle className="dtx-core" cx="440" cy="52" r="5" /></g>
        <g className="dtx-heart" transform="translate(456,148)">
          <path d="M0,-3 C-4,-9 -12,-5 -12,2 C-12,8 -4,12 0,15 C4,12 12,8 12,2 C12,-5 4,-9 0,-3 Z" />
        </g>
        <g className="dtx-hot"><circle className="dtx-ring" cx="506" cy="250" r="6" /><circle className="dtx-core" cx="506" cy="250" r="5" /></g>
        <g className="dtx-hot"><circle className="dtx-ring" cx="374" cy="250" r="6" /><circle className="dtx-core" cx="374" cy="250" r="5" /></g>

        {/* stub connectors hotspot -> chip */}
        <g className="dtx-stub" fill="none" strokeLinecap="round">
          <polyline points="456,50 500,46 524,52" />
          <polyline points="468,150 506,150 524,150" />
          <polyline points="512,250 536,250 540,250" />
          <polyline points="368,250 330,250 318,250" />
        </g>

        {/* ---------- CALLOUTS ---------- */}
        <g className="dtx-callout">
          <rect x="524" y="32" width="150" height="44" rx="12" />
          <text className="dtx-lbl" x="538" y="52">TEMP. CORP · MLX90614</text>
          <text className="dtx-val" x="538" y="70">{fmt(tempObj, 1)}<tspan className="dtx-u"> °C</tspan></text>
        </g>
        <g className="dtx-callout">
          <rect x="524" y="128" width="150" height="44" rx="12" />
          <text className="dtx-lbl" x="538" y="148">PULS · MAX30102</text>
          <text className="dtx-val" x="538" y="166">{fmt(hr)}<tspan className="dtx-u"> bpm</tspan></text>
        </g>
        <g className="dtx-callout">
          <rect x="540" y="228" width="146" height="44" rx="12" />
          <text className="dtx-lbl" x="554" y="248">SpO₂ · MAX30102</text>
          <text className="dtx-val" x="554" y="266">{fmt(spo2)}<tspan className="dtx-u"> %</tspan></text>
        </g>
        <g className="dtx-callout">
          <rect x="186" y="228" width="132" height="44" rx="12" />
          <text className="dtx-lbl" x="200" y="248">TENSIUNE · est. PPG</text>
          <text className="dtx-val" x="200" y="266">{fmtBp(bpSys, bpDia)}<tspan className="dtx-u"> mmHg</tspan></text>
        </g>
        <g className="dtx-callout dtx-amb">
          <rect x="26" y="58" width="150" height="40" rx="12" />
          <text className="dtx-lbl" x="40" y="76">TEMP. AMBIENT</text>
          <text className="dtx-val dtx-val-sm" x="40" y="92">{fmt(tempAmb, 1)}<tspan className="dtx-u"> °C</tspan></text>
        </g>
      </svg>
    </section>
  );
}
