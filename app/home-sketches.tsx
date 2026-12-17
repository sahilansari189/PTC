export function PartnerSketch() {
  return (
    <svg className="partnerSketch" aria-hidden="true" viewBox="0 0 380 254"
      fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 222q154-4 336 0M69 231h43m158 0h48M32 117l-15-5m22-6-9-15m21 9-1-10M338 99l8-15m1 25 17-7"/>
      {/* The left builder points to the screen. */}
      <path d="M57 220q-3-70 36-76l19 3q14 0 27 20l25-23 19-2q9 1 1 7l-10 2 8 4-3 8-12 1-30 34-20-14M87 145l4-20m19 9-2 14q-13 10-21-2M79 170l-8 33 44 6q12 2 13 11H74q-14 1-17-9M87 203l7-20m19 2 2 21"/>
      <path d="M84 117q-11-3-9-11t11-3l7-17 28 4 3 15 7 8-8 3q-2 27-27 13M115 102v3m-13-2v3m9 13q4 4 9 0"/>
      <path fill="currentColor" d="M78 128q-13 3-13-10-15-4-6-17-9-14 6-19 0-15 16-13 7-14 22-6 18-7 20 8 18 1 12 15-8 11-22 6l-20-6-7 17q-13-8-11 8l9 6z"/>
      {/* The second builder wears glasses and a top knot. */}
      <path d="M229 218l-4-37q6-30 37-40l26 3q33 4 39 60l-7 16M264 140l2-11m18-10 3 24q-13 15-25-1M250 166l-4 31m52-25 7 27-39 8q-13 3-14 13h56q13-1 14-10m-34-9-4-15"/>
      <path d="M244 89l-3 17-7 9 9 1q0 25 29 12m6-24q11-9 12 2t-11 11M249 120q5 5 11-1M236 101l16 1-1 11q-14 4-15-12zm20 1 17-1q-1 17-16 11zm-4 3h4m17-1 9-2"/>
      <path fill="currentColor" d="M237 88q5-31 42-22 31 10 19 47l-4 14-11-5 1-6q14-15-5-13l-13-21q-12 13-29 6z"/>
      <path d="M284 67q-4-16 12-19 19-3 22 12 4 18-19 21m-5-15q0-10 11-9m4 37q3 10-2 20"/>
      <path d="M252 153q14 23 43 2M48 218l-4-27H22l4 28m-4-23q-18 0-6 14l9 1m6-30q-10-7 1-15m7 14q-5-5 2-10"/>
      <path fill="var(--surface)" d="M125 158l108-2 13 58H138zM128 214h127l-4 7H132z"/>
      <path d="M175 180l-9 7 11 5m14-17-7 21m14-16 10 6-8 7"/>
      <path d="M135 78l5-16q-24-5-22-26 2-24 44-25 42-2 43 24 3 27-51 29zM145 36h1m13 0h1m13-1h1" />
      <path pathLength="1" d="M222 29q40-7 43 14 3 17-21 21l-1 13-14-12q-24 1-24-16m18-3 8 7 14-16M180 114l-10-15m23 13 3-21m9 25 12-11"/>
    </svg>
  );
}

const drawings = [
  "M7 24Q6 9 26 9T46 23Q46 37 24 36L12 45L14 34Q7 31 7 24ZM19 23h1m6 0h1m6 0h1M36 41q7 4 13 2l9 7-2-12q9-16-5-20",
  "M20 44L13 23Q19 10 38 6Q45 20 34 36ZM15 28L6 37l12-1m12 3-1 12 10-15M14 44l-6 9m13-4-4 8M25 22a4 4 0 1 0 8 0 4 4 0 1 0-8 0M51 10v14m-7-7h14",
  "M9 20h40l-4 27H14zM5 48h50l-5 6H10zM23 34l-4 3 5 3m10-6 5 3-4 3M42 14q-6-10 5-12-2 10 10 10-5 7-15 2",
  "M9 45l29-30 9 9-30 29-12 3zM38 15l7-7q4-3 10 7l-8 9M9 45l8 8M45 37l11 11-8 8-12-11M24 20L13 9l-8 8 11 11m-5-6 5-5m29 34 5-5",
  "M14 17v30m0-11q29 1 29-16M8 11a6 6 0 1 0 12 0 6 6 0 1 0-12 0M8 53a6 6 0 1 0 12 0 6 6 0 1 0-12 0M37 14a6 6 0 1 0 12 0 6 6 0 1 0-12 0",
  "M22 42Q-2 13 29 9Q57 10 39 37l-2 6zM23 49l13-1m-10 7h7M29 42l-3-16 6 5 5-7M9 9l5 5M52 5l-5 8M54 26l6-1",
  "M6 12l50-2-2 34-46 1zM31 45v9m-12 1h25M25 20l14 8-14 9z",
  "M7 20l49-2-1 32-47 2zM20 19l1-9 19-1 2 10M7 28q22 15 49-1M28 34v7h8v-7",
];

export function ActivitySketch({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={drawings[index]} />
    </svg>
  );
}
