/**
 * Hand-authored scene art for My Workshop. One static SVG; every shape takes its fill from a class
 * (a/b/c wood, m metal, p paper, k accent, g glass) bound to theme tokens in workshop.css. Locked pieces
 * reuse the same shapes as chalk outlines; `.x` details are hidden until earned.
 * Scene units: 400 × 560. Wall above y 330, floor below.
 */
import type { ReactNode } from 'react';

export const SCENE_W = 400;
export const SCENE_H = 560;

const Cert = ({ x }: { x: number }) => (
  <>
    <rect className="a" x={x} y={18} width={36} height={48} />
    <rect className="p" x={x + 4} y={22} width={28} height={40} />
    <path className="x" d={`M${x + 8} 29h20M${x + 8} 34h20M${x + 8} 39h14`} />
    <circle className="k" cx={x + 18} cy={51} r={4.5} />
  </>
);

const Crate = ({ x, y, w, h, c }: { x: number; y: number; w: number; h: number; c: string }) => (
  <>
    <rect className={c} x={x} y={y} width={w} height={h} />
    <path className="x" d={`M${x} ${y + h / 2}h${w}M${x + 2} ${y + 2}l${w - 4} ${h - 4}`} />
  </>
);

export const ART: Record<string, ReactNode> = {
  cert1: <Cert x={14} />,
  cert2: <Cert x={58} />,
  cert3: <Cert x={102} />,
  cert4: <Cert x={146} />,
  lamp: (
    <>
      <path d="M208 0v40" />
      <path className="k" d="M189 64 198 40h20l9 24Z" />
      <circle className="l" cx={208} cy={65} r={5} />
    </>
  ),
  toolwall: (
    <>
      <rect className="c" x={232} y={16} width={156} height={104} rx={3} />
      <path className="x peg" d="M244 30h132M244 54h132M244 78h132M244 102h132" />
      <rect className="b" x={246} y={34} width={14} height={28} rx={3} />
      <rect className="m" x={251} y={62} width={4} height={38} />
      <path className="x" d="M251 70h-2m2 8h-2m2 8h-2" />
      <rect className="b" x={282} y={32} width={10} height={32} rx={2} />
      <path className="m" d="M284 64h6v34l-3 5-3-5Z" />
      <rect className="p" x={317} y={58} width={24} height={40} rx={5} />
      <rect className="k" x={324} y={46} width={10} height={12} />
      <path className="x" d="M322 74h14M322 82h14" />
      <path className="x" d="M353 40v60M366 44v50" />
    </>
  ),
  mirror: (
    <>
      <path className="a" d="M18 240V152a30 30 0 0 1 60 0v88Z" />
      <path className="g" d="M25 233v-80a23 23 0 0 1 46 0v80Z" />
      <path className="x glint" d="M36 218l22-52M46 222l16-38" />
    </>
  ),
  warped: (
    <>
      <path className="x" d="M122 138l26-22 26 22" />
      <circle className="x" cx={148} cy={116} r={2.5} />
      <rect className="a" x={96} y={138} width={104} height={72} />
      <rect className="p" x={103} y={145} width={90} height={58} />
      <path className="b" d="M110 178c20-26 42 22 76-6v12c-34 28-56-20-76 6Z" />
      <path className="x" d="M114 183c20-20 40 20 70-4" />
    </>
  ),
  shelf: (
    <>
      <rect className="b" x={222} y={146} width={9} height={80} />
      <rect className="b" x={369} y={146} width={9} height={80} />
      <rect className="a" x={216} y={182} width={168} height={8} />
      <rect className="a" x={216} y={218} width={168} height={8} />
      <path className="x" d="M216 186h6m-6 4h6m162-8h-6m6 4h-6M216 222h6m-6 4h6m162-8h-6m6 4h-6" />
      <rect className="c" x={240} y={160} width={22} height={22} />
      <rect className="c" x={268} y={168} width={16} height={14} />
      <path className="b" d="M300 182l10-16 10 16Z" />
      <rect className="c" x={248} y={200} width={30} height={18} />
      <rect className="b" x={330} y={198} width={20} height={20} />
    </>
  ),
  rack: (
    <>
      <rect className="m" x={22} y={254} width={6} height={70} />
      <rect className="m" x={118} y={254} width={6} height={70} />
      <rect className="b" x={14} y={302} width={120} height={10} />
      <rect className="c" x={20} y={290} width={108} height={10} />
      <rect className="a" x={14} y={278} width={120} height={10} />
      <rect className="c" x={24} y={266} width={100} height={10} />
      <path className="x" d="M30 307h30m22 0h20M40 295h40m20 0h12M24 283h50m24 0h30" />
    </>
  ),
  broom: (
    <>
      <path className="x" d="M152 226v6" />
      <rect className="a" x={149.5} y={230} width={5} height={70} />
      <path className="c" d="M141 326l5-28h12l5 28Z" />
      <path className="x" d="M149 304v18m5-18v18" />
    </>
  ),
  square: (
    <>
      <rect className="b" x={176} y={250} width={9} height={46} />
      <rect className="m" x={185} y={288} width={26} height={8} />
      <path className="x" d="M180 256v6m0 6v6" />
    </>
  ),
  rosette: (
    <>
      <path className="k" d="M232 276l-7 28 10-6 5 6 3-26Z" />
      <path className="k" d="M244 278l3 26 5-6 10 6-7-28Z" />
      <circle className="k" cx={240} cy={266} r={14} />
      <circle className="c" cx={240} cy={266} r={7} />
    </>
  ),
  samples: (
    <>
      <rect className="b" x={272} y={250} width={56} height={40} />
      <rect className="a" x={277} y={255} width={22} height={13} />
      <rect className="c" x={301} y={255} width={22} height={13} />
      <rect className="p" x={277} y={272} width={22} height={13} />
      <rect className="b" x={301} y={272} width={22} height={13} />
    </>
  ),
  workbench: (
    <>
      <ellipse className="s" cx={94} cy={484} rx={92} ry={5} />
      <rect className="a" x={24} y={410} width={12} height={72} />
      <rect className="a" x={152} y={410} width={12} height={72} />
      <rect className="a" x={36} y={450} width={116} height={7} />
      <rect className="a" x={20} y={396} width={148} height={14} />
      <rect className="c" x={12} y={384} width={164} height={13} />
      <path className="x" d="M20 390h60M110 390h50" />
      <rect className="m" x={4} y={386} width={12} height={24} />
      <path className="x" d="M0 398h5" />
      <rect className="b" x={56} y={377} width={46} height={7} />
      <path className="m" d="M110 382l24-3 2 3-26 3Z" />
    </>
  ),
  jar: (
    <>
      <rect className="g" x={138} y={358} width={24} height={26} rx={5} />
      <path className="a" d="M142 380l4-6 5 5 5-7 3 8Z" />
      <rect className="m" x={141} y={354} width={18} height={5} />
    </>
  ),
  stool: (
    <>
      <ellipse className="s" cx={211} cy={484} rx={24} ry={3.5} />
      <path className="a" d="M196 450h6l-4 32h-7ZM218 450h6l5 32h-7Z" />
      <rect className="a" x={198} y={468} width={26} height={4} />
      <rect className="c" x={190} y={440} width={42} height={10} rx={4} />
    </>
  ),
  chest: (
    <>
      <ellipse className="s" cx={272} cy={485} rx={36} ry={4} />
      <rect className="a" x={242} y={454} width={60} height={28} />
      <path className="c" d="M240 454v-8a14 14 0 0 1 14-14h36a14 14 0 0 1 14 14v8Z" />
      <rect className="m" x={254} y={432} width={5} height={50} />
      <rect className="m" x={285} y={432} width={5} height={50} />
      <path className="b" d="M242 460h6l-2 6 2 6h-6ZM296 460h6v12h-6l2-6Z" />
      <rect className="m" x={266} y={448} width={10} height={12} rx={2} />
    </>
  ),
  cabinet: (
    <>
      <ellipse className="s" cx={350} cy={485} rx={46} ry={4} />
      <rect className="b" x={310} y={346} width={80} height={8} />
      <rect className="a" x={314} y={354} width={72} height={120} />
      <rect className="c" x={318} y={358} width={32} height={112} />
      <rect className="c" x={350} y={358} width={32} height={112} />
      <path className="x" d="M324 366h20v40h-20ZM324 414h20v48h-20ZM356 366h20v40h-20ZM356 414h20v48h-20Z" />
      <circle className="m" cx={344} cy={414} r={2.5} />
      <circle className="m" cx={356} cy={414} r={2.5} />
      <rect className="b" x={318} y={474} width={10} height={9} />
      <rect className="b" x={372} y={474} width={10} height={9} />
    </>
  ),
  parcels: (
    <>
      <ellipse className="s" cx={50} cy={550} rx={48} ry={4} />
      <rect className="c" x={12} y={510} width={50} height={38} />
      <rect className="p" x={31} y={510} width={10} height={38} />
      <rect className="a" x={64} y={524} width={24} height={24} />
      <rect className="a" x={20} y={488} width={36} height={22} />
      <rect className="p" x={26} y={494} width={14} height={9} />
      <path className="x" d="M24 504h8" />
      <path d="M44 488l-2 22" />
    </>
  ),
  lathe: (
    <>
      <ellipse className="s" cx={180} cy={550} rx={84} ry={4} />
      <rect className="m" x={100} y={486} width={34} height={34} />
      <rect className="m" x={226} y={494} width={24} height={26} />
      <path className="b" d="M134 497h14c2-6 12-6 14 0h44c2-8 14-8 16 0v10c-2 8-14 8-16 0h-44c-2 6-12 6-14 0h-14Z" />
      <rect className="m" x={104} y={520} width={150} height={8} />
      <rect className="m" x={110} y={528} width={8} height={20} />
      <rect className="m" x={236} y={528} width={8} height={20} />
      <path className="c" d="M136 538h34c-2 10-10 10-17 10s-15 0-17-10ZM182 541h24c-2 7-8 7-12 7s-10 0-12-7Z" />
      <rect className="m" x={158} y={514} width={30} height={3} />
    </>
  ),
  conveyor: (
    <>
      <ellipse className="s" cx={327} cy={550} rx={66} ry={4} />
      <rect className="m" x={278} y={532} width={6} height={16} />
      <rect className="m" x={368} y={532} width={6} height={16} />
      <rect className="m" x={266} y={522} width={122} height={10} rx={5} />
      <path className="x belt" d="M276 527h104" />
      <Crate x={282} y={500} w={28} h={22} c="a" />
      <Crate x={320} y={506} w={22} h={16} c="c" />
      <Crate x={352} y={494} w={30} h={28} c="b" />
    </>
  ),
};
