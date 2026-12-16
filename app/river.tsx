const topics = ["{ AI }", "< Web3 />", "$ Open Source", "[ Design ]", "# Startups", "> DevOps_"];

export default function River() {
  // Deterministic ripples keep the server-rendered illustration stable.
  const noise = (index: number) => {
    const n = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  return (
    <figure className="sangam">
      <svg viewBox="0 0 640 506" role="img" aria-label="Three digital rivers meeting at the Sangam beneath Prayagraj’s cable-stayed bridge at sunset">
        <defs>
          <linearGradient id="dusk" x2="0" y2="1">
            <stop stopColor="#7165b0"/><stop offset=".36" stopColor="#d08caa"/>
            <stop offset=".7" stopColor="#ffac67"/><stop offset="1" stopColor="#ffde93"/>
          </linearGradient>
          <linearGradient id="water" x2="0" y2="1">
            <stop stopColor="#b36d87"/><stop offset=".38" stopColor="#534578"/><stop offset="1" stopColor="#151425"/>
          </linearGradient>
          <linearGradient id="sun" x2="0" y2="1">
            <stop stopColor="#fff9ce"/><stop offset="1" stopColor="#ffbf5f"/>
          </linearGradient>
          <clipPath id="arch"><path d="M0 475V320a320 320 0 0 1 640 0v155q0 26-26 26H26Q0 501 0 475Z"/></clipPath>
          <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/></filter>
        </defs>
        <g clipPath="url(#arch)">
          <path fill="url(#dusk)" d="M0 0h640v350H0z"/>
          <circle cx="398" cy="244" r="111" fill="url(#sun)"/>
          {[0,1,2,3,4,5].map(i=><path key={i} stroke="#ffa968" strokeWidth={1+i} d={`M280 ${262+i*14}h235`}/>)}
          <g fill="#ffe8be" opacity=".56">
            <path d="M68 155h84l33 3H52zM426 194h212v-11l-86 5h-75zM15 246l127-9 21 4h107l-62 5zM235 94h64l62 3H207z"/>
          </g>
          <g fill="none" stroke="#261d31" strokeWidth="2.4" strokeLinecap="round">
            {[[292,147,1],[329,121,.65],[264,114,.73],[375,103,.49],[305,86,.38]].map(([x,y,s])=>
              <path key={x} transform={`translate(${x} ${y}) scale(${s}) rotate(-12)`} d="M-14 -5Q-5 -6 0 1Q4 -6 15 -7"/>)}
          </g>
          <path fill="#ae6067" d="M0 304l145 4 79 13 65-2 81 4 142-16 128-10v61H0z"/>
          <g fill="#59344e">
            {Array.from({length:100},(_,i)=>{const h=noise(i * 9 + 1)*19+Math.abs(i-60)*.3;return <rect key={i} x={i*6.5} y={343-h} width={7+noise(i * 9 + 2)*14} height={h+6}/>})}
          </g>
          <path fill="url(#water)" d="M0 341h640v165H0z"/>
          <g className="ripples">
            {Array.from({length:370},(_,i)=>{
              const t=noise(i * 9 + 3), reflection=i<128;
              const x=reflection?398+(noise(i * 9 + 4)-.5)*(187-95*t):noise(i * 9 + 5)*640;
              return <rect key={i} x={x} y={343+t*164} width={3+noise(i * 9 + 6)*34} height={.7+noise(i * 9 + 7)*2.7}
                fill={reflection?(i%2?"#ffd275":"#ff9055"):i%3?"#171529":"#dca2d6"} opacity={(1-t*.85)*noise(i * 9 + 8)+.12}/>;
            })}
          </g>
          <g fill="#151322">
            {[{x:190,y:63,w:235},{x:520,y:192,w:117}].map(({x,y,w},k)=>{
              const deck=253+x*.12;
              return <g key={x}>
                {Array.from({length:16},(_,i)=>[-1,1].map(side=>{
                  const end=x+side*w*(1-i/17);
                  return <line key={side*i+":"+side} x1={x} y1={y+i*(deck-y)*.03} x2={end} y2={253+end*.12} stroke="#211927" strokeWidth={k ? .85 : 1.25}/>;
                }))}
                <path transform={`translate(${x} 0)`} d={`M-4 ${y}h8L12 ${deck}h-24zM-8 ${deck}h16v${353-deck}h-16zM-15 346h30v8h-30z`}/>
                <circle cx={x} cy={y} r="2" fill="#ffeed4"/>
              </g>
            })}
            <path d="M0 250l640 77v7L0 265zM0 341h640v3H0z"/>
            {Array.from({length:24},(_,i)=><g key={i} transform={`translate(${i*28} ${250+i*3.36})`}><path d="M0 1v-12h4" fill="none" stroke="#151322" strokeWidth="1.5"/><circle cx="4" cy="-11" r="1.6" fill="#fff1a0"/></g>)}
            <path d="M0 301l116 26v6h24v6h16v6h18v8H76l-76 22zM640 320l-84 18v6h-32v5h-23v5h139z"/>
          </g>
          <g fill="none" strokeLinecap="round">
            {["#ff9f69","#c0a5ff","#c6ff00"].map((c,i)=><path key={c} stroke={c} strokeWidth="2" strokeDasharray="3 8" className="current" d={`M${-60+i*275} 520 Q${90+i*210} 445 371 424T420 363`}/>)}
          </g>
          <g fill="#100f19" transform="translate(208 401)">
            <path d="M-64 -10Q-4 3 58 -9L39 5h-83zM-29 -1v-11q3-9 9-2l5 14zM12 -2l-3-18q2-6 6-3l6 20z"/>
            <circle cx="-25" cy="-18" r="4"/><circle cx="12" cy="-27" r="4"/>
            <path stroke="#100f19" strokeWidth="2.6" d="M6 -19l37 34"/>
            <path d="M-47 9h84l-56 4zM-28 16h51l-16 3z"/>
          </g>
          <path fill="#0c0b14" d="M0 411l75 28h32v12h35v13h40v15h44v11h63v16H0zM640 408l-54 21h-22v12h-18v13h-28v18h-24v13h-38v21h184z"/>
          <rect width="640" height="506" filter="url(#grain)" opacity=".12" style={{mixBlendMode:"soft-light"}}/>
        </g>
      </svg>
      <figcaption>{topics.map(t=><span key={t}>{t}</span>)}</figcaption>
    </figure>
  );
}
