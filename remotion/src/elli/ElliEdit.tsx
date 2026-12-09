import React, {useEffect, useState} from 'react';
import {
  AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from 'remotion';
import type {Card, EditSpec, Sub} from './types';

// Style tokens from the elliemomento edit guide.
export const C = {mint: '#8BEBFC', red: '#F85956', yellow: '#FBDB73', blue: '#0161C6', ink: '#111111'};
const SUB_Y = 1230; // ~64% of 1920
const SAFE_TOP = 290; // keep top graphics below the Reels top UI dead zone (~15%)
const EMPH_SHADOW = '0 2px 10px rgba(0,0,0,.75), 0 0 4px rgba(0,0,0,.6)'; // emphasis text: no outline, dark blurred halo (matches VLLO shadow)
const RED_SHADOW = '0 2px 12px rgba(0,0,0,.95), 0 0 7px rgba(0,0,0,.9), 0 0 2px rgba(0,0,0,.8)'; // red emphasis: one step darker
const FONTS: [string, string][] = [
  ['Anemone', 'fonts/Cafe24Anemone.ttf'],
  ['Kkubulim', 'fonts/BMkkubulim.ttf'],
  ['Neujoh', 'fonts/Neujoh-Regular.ttf'],
  ['PretendardM', 'fonts/Pretendard-Medium.otf'],
  ['PretendardSB', 'fonts/Pretendard-SemiBold.otf'],
  ['PretendardB', 'fonts/Pretendard-Bold.otf'],
];

const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(FONTS.map(([name, file]) => new FontFace(name, `url(${staticFile(file)})`).load()
      .then((f) => document.fonts.add(f))))
      .then(() => continueRender(handle))
      .catch((e) => { console.error(e); continueRender(handle); });
  }, [handle]);
};

const stroke = (px: number, color: string) => {
  // Solid outline via stacked text-shadows (crisper than -webkit-text-stroke on rounded fonts).
  const s: string[] = [];
  for (let a = 0; a < 360; a += 30) {
    const r = (a * Math.PI) / 180;
    s.push(`${(Math.cos(r) * px).toFixed(1)}px ${(Math.sin(r) * px).toFixed(1)}px 0 ${color}`);
  }
  return s.join(',');
};

const Subtitle: React.FC<{sub: Sub; age: number}> = ({sub}) => {
  const style = sub.style ?? 'normal';
  // Fixed size per style (guide: sizes are uniform). A caption too wide for one line wraps to two, growing upward.
  const size = style === 'normal' ? 50 : style === 'mint' ? 66 : 70;
  const twoLines = sub.text.length * size * 0.92 > 980;
  const base: React.CSSProperties = {position: 'absolute', left: 50, right: 50, top: twoLines ? SUB_Y - Math.round(size * 1.15) : SUB_Y, textAlign: 'center',
    whiteSpace: twoLines ? 'normal' : 'nowrap', lineHeight: 1.15, wordBreak: 'keep-all'};
  const text =
    style === 'normal' ? (
      <div style={{...base, fontFamily: 'PretendardM', fontSize: 50, color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,.75), 0 0 2px rgba(0,0,0,.8)'}}>{sub.text}</div>
    ) : (
      <div style={{...base, top: SUB_Y - 8, fontFamily: style === 'mint' ? 'Anemone' : 'Kkubulim', fontSize: size,
        color: style === 'mint' ? C.mint : style === 'yellow' ? C.yellow : C.red, textShadow: style === 'mint' ? EMPH_SHADOW : RED_SHADOW}}>{sub.text}</div>
    );
  return (
    <>
      {sub.label ? (
        <div style={{position: 'absolute', top: (twoLines ? SUB_Y - Math.round(size * 1.15) : SUB_Y) - 70, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
          <span style={{background: '#fff', color: C.ink, fontFamily: 'PretendardSB', fontSize: 32, padding: '6px 16px', borderRadius: 6}}>{sub.label}</span>
        </div>
      ) : null}
      {text}
    </>
  );
};

const Title: React.FC<{spec: NonNullable<EditSpec['title']>; f: number; fps: number}> = ({spec, f, fps}) => {
  const reveal = (start: number) => interpolate(f, [start, start + 0.5 * fps], [100, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const line: React.CSSProperties = {fontFamily: 'Neujoh', fontSize: 84, lineHeight: 1.15, textAlign: 'center', whiteSpace: 'nowrap'};
  return (
    <div style={{position: 'absolute', top: SAFE_TOP, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6}}>
      <div style={{...line, color: '#fff', textShadow: EMPH_SHADOW, clipPath: `inset(0 ${reveal(0)}% 0 0)`}}>{spec.line1}</div>
      <div style={{...line, color: C.mint, textShadow: EMPH_SHADOW, clipPath: `inset(0 ${reveal(0.35 * fps)}% 0 0)`}}>{spec.line2}</div>
      {spec.label && f > 0.9 * fps ? (
        <span style={{marginTop: 10, background: '#fff', color: C.ink, fontFamily: 'PretendardSB', fontSize: 32, padding: '6px 16px', borderRadius: 6}}>{spec.label}</span>
      ) : null}
    </div>
  );
};

const Pop: React.FC<{from: number; children: React.ReactNode; style?: React.CSSProperties}> = ({from, children, style}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame: f - from, fps, config: {damping: 14, stiffness: 220}});
  // Once the pop has basically landed, drop the transform entirely: a spring that keeps wobbling by
  // fractions of a pixel makes text re-rasterize every frame, which reads as flicker in the render.
  if (f - from > 8 && Math.abs(1 - s) < 0.02) return <div style={style}>{children}</div>;
  return <div style={{...style, transform: `scale(${(0.8 + 0.2 * s).toFixed(3)})`, opacity: Math.min(1, s * 1.5)}}>{children}</div>;
};


// Re-enactment panels: iOS-like mail notification / text thread / in-person talk, frosted glass.
const BUB_THEM: React.CSSProperties = {background: '#E9E9EB', color: '#111'};
const BUB_ME: React.CSSProperties = {background: '#0A84FF', color: '#fff'};
const ChatPanel: React.FC<{c: NonNullable<EditSpec['chats']>[number]; t: number; fps: number; skin: SkinDef}> = ({c, t, fps, skin}) => {
  const msgs = c.msgs.filter((m) => t >= m.t).slice(-4);
  const surface: React.CSSProperties = {...skin.surface, background: 'rgba(255,255,255,.80)', borderRadius: 44, width: 820, padding: '26px 32px', display: 'flex', flexDirection: 'column', gap: 14};
  if (c.kind === 'mail') {
    return (
      <div style={surface}>
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <div style={{width: 58, height: 58, borderRadius: 14, background: 'linear-gradient(180deg,#5AC8FA,#0A84FF)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34}}>✉️</div>
          <div style={{fontFamily: 'PretendardSB', fontSize: 28, color: '#6b6b70', flex: 1}}>MAIL</div>
          <div style={{fontFamily: 'PretendardSB', fontSize: 26, color: '#8e8e93'}}>now</div>
        </div>
        <div style={{fontFamily: 'PretendardB', fontSize: 38, color: '#111'}}>{c.title}</div>
        {c.subtitle ? <div style={{fontFamily: 'PretendardSB', fontSize: 32, color: '#111'}}>{c.subtitle}</div> : null}
        {msgs.map((m) => (
          <div key={m.text} style={{fontFamily: 'PretendardM', fontSize: 32, color: '#3a3a3c', lineHeight: 1.35}}>{m.text}</div>
        ))}
      </div>
    );
  }
  if (c.kind === 'person') {
    // Face-to-face talk: a black silhouette of the other person with plain speech bubbles beside it (no phone UI).
    const bub: React.CSSProperties = {...GLASS_FX, background: 'rgba(255,255,255,.80)', border: '1.5px solid rgba(255,255,255,.7)', color: '#111', fontFamily: 'PretendardSB', fontSize: 36, lineHeight: 1.3,
      padding: '18px 30px', borderRadius: 40, boxShadow: '0 8px 24px rgba(0,0,0,.18)', maxWidth: 640};
    return (
      <div style={{width: 960, display: 'flex', alignItems: 'flex-start', gap: 22}}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, flexShrink: 0}}>
          <svg width="210" height="250" viewBox="0 0 210 250">
            <circle cx="105" cy="70" r="54" fill="#111" />
            <path d="M10 250 C10 170 50 135 105 135 C160 135 200 170 200 250 Z" fill="#111" />
          </svg>
          <span style={{fontFamily: 'PretendardB', fontSize: 30, color: '#fff', textShadow: EMPH_SHADOW}}>{c.title}</span>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 10, flex: 1}}>
          {msgs.map((m) => (
            <Pop key={m.text} from={Math.round(m.t * fps)} style={{display: 'flex', justifyContent: m.me ? 'flex-end' : 'flex-start', transformOrigin: m.me ? '100% 50%' : '0% 50%'}}>
              <div style={{...bub, ...(m.me ? {background: 'rgba(139,235,252,.92)'} : {}), borderBottomLeftRadius: m.me ? 40 : 10, borderBottomRightRadius: m.me ? 10 : 40}}>{m.text}</div>
            </Pop>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div style={surface}>
      <div style={{display: 'flex', alignItems: 'center', gap: 16, paddingBottom: 10, borderBottom: '1.5px solid rgba(0,0,0,.08)'}}>
        <div style={{width: c.kind === 'talk' ? 84 : 64, height: c.kind === 'talk' ? 84 : 64, borderRadius: '50%', background: c.kind === 'talk' ? 'rgba(1,97,198,.12)' : 'linear-gradient(180deg,#a8adb7,#858a94)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: c.kind === 'talk' ? 54 : 32, color: '#fff', fontFamily: 'PretendardB'}}>{c.avatar ?? c.title.slice(0, 1)}</div>
        <div style={{display: 'flex', flexDirection: 'column'}}>
          <div style={{fontFamily: 'PretendardB', fontSize: 36, color: '#111'}}>{c.title}</div>
          {c.subtitle ? <div style={{fontFamily: 'PretendardSB', fontSize: 25, color: '#8e8e93'}}>{c.subtitle}</div> : null}
        </div>
      </div>
      {msgs.map((m) => (
        <Pop key={m.text} from={Math.round(m.t * fps)} style={{display: 'flex', justifyContent: m.me ? 'flex-end' : 'flex-start', transformOrigin: m.me ? '100% 50%' : '0% 50%'}}>
          <div style={{...(m.me ? BUB_ME : BUB_THEM), fontFamily: 'PretendardM', fontSize: 33, lineHeight: 1.3, padding: '14px 24px', borderRadius: 30, maxWidth: 600}}>{m.text}</div>
        </Pop>
      ))}
    </div>
  );
};

// Card skins. 'solid' is the v3 look; the glass skins are frosted, rounded "Apple glass" variants.
export type Skin = 'solid' | 'glass' | 'glassDark' | 'glassMint' | 'glassPills' | 'frost65' | 'frost80';
type SkinDef = {surface: React.CSSProperties; heading: string; key: string; body: string; tip: React.CSSProperties; label: React.CSSProperties; pills?: boolean};
const GLASS_FX: React.CSSProperties = {backdropFilter: 'blur(28px) saturate(180%)', WebkitBackdropFilter: 'blur(28px) saturate(180%)'};
const SKINS: Record<Skin, SkinDef> = {
  solid: {surface: {background: '#fff', borderRadius: 20, boxShadow: '0 12px 36px rgba(0,0,0,.28)'}, heading: C.ink, key: C.blue, body: '#333',
    tip: {background: C.blue, color: '#fff'}, label: {background: '#fff', color: C.ink}},
  glass: {surface: {...GLASS_FX, background: 'rgba(255,255,255,.30)', border: '1.5px solid rgba(255,255,255,.6)', borderRadius: 44,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,.75), inset 0 -1px 0 rgba(255,255,255,.2), 0 18px 44px rgba(0,0,0,.18)'}, heading: '#111', key: C.blue, body: '#1d1d1f',
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.72)', color: '#fff', border: '1.5px solid rgba(255,255,255,.45)'},
    label: {...GLASS_FX, background: 'rgba(255,255,255,.34)', color: '#111', border: '1.5px solid rgba(255,255,255,.6)'}},
  frost65: {surface: {...GLASS_FX, background: 'rgba(255,255,255,0.65)', border: '1.5px solid rgba(255,255,255,.8)', borderRadius: 44,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,.9), 0 16px 40px rgba(0,0,0,.2)'}, heading: '#111', key: C.blue, body: '#2a2a2c',
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.85)', color: '#fff', border: '1.5px solid rgba(255,255,255,.5)'},
    label: {...GLASS_FX, background: 'rgba(255,255,255,0.7)', color: '#111', border: '1.5px solid rgba(255,255,255,.8)'}},
  frost80: {surface: {...GLASS_FX, background: 'rgba(255,255,255,0.8)', border: '1.5px solid rgba(255,255,255,.8)', borderRadius: 44,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,.9), 0 16px 40px rgba(0,0,0,.2)'}, heading: '#111', key: C.blue, body: '#2a2a2c',
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.85)', color: '#fff', border: '1.5px solid rgba(255,255,255,.5)'},
    label: {...GLASS_FX, background: 'rgba(255,255,255,0.85)', color: '#111', border: '1.5px solid rgba(255,255,255,.8)'}},
  glassDark: {surface: {...GLASS_FX, background: 'rgba(24,24,28,.42)', border: '1px solid rgba(255,255,255,.22)', borderRadius: 44,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25), 0 18px 44px rgba(0,0,0,.25)'}, heading: '#fff', key: C.mint, body: 'rgba(255,255,255,.88)',
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.72)', color: '#fff', border: '1px solid rgba(255,255,255,.3)'},
    label: {...GLASS_FX, background: 'rgba(24,24,28,.45)', color: '#fff', border: '1px solid rgba(255,255,255,.22)'}},
  glassMint: {surface: {...GLASS_FX, background: 'linear-gradient(135deg, rgba(139,235,252,.42), rgba(255,255,255,.22))', border: '1.5px solid rgba(255,255,255,.6)', borderRadius: 44,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,.7), 0 18px 44px rgba(10,85,102,.18)'}, heading: '#0b2f37', key: '#0161C6', body: '#12302f',
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.72)', color: '#fff', border: '1.5px solid rgba(255,255,255,.45)'},
    label: {...GLASS_FX, background: 'rgba(139,235,252,.45)', color: '#0b2f37', border: '1.5px solid rgba(255,255,255,.6)'}},
  glassPills: {surface: {...GLASS_FX, background: 'rgba(255,255,255,.32)', border: '1.5px solid rgba(255,255,255,.6)', borderRadius: 999,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,.75), 0 12px 30px rgba(0,0,0,.16)'}, heading: '#111', key: C.blue, body: '#1d1d1f', pills: true,
    tip: {...GLASS_FX, background: 'rgba(1,97,198,.72)', color: '#fff', border: '1.5px solid rgba(255,255,255,.45)'},
    label: {...GLASS_FX, background: 'rgba(255,255,255,.34)', color: '#111', border: '1.5px solid rgba(255,255,255,.6)'}},
};

const TipBadge: React.FC<{n: number; total: number; label: string; skin: SkinDef}> = ({n, total, label, skin}) => (
  <div style={{position: 'absolute', top: SAFE_TOP, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 12}}>
    <span style={{...skin.tip, fontFamily: 'PretendardB', fontSize: 34, padding: '8px 22px', borderRadius: 999}}>TIP {n}/{total}</span>
    <span style={{...skin.label, fontFamily: 'PretendardB', fontSize: 34, padding: '8px 22px', borderRadius: 999}}>{label}</span>
  </div>
);

const InfoCard: React.FC<{card: Card; t: number; skin: SkinDef; alpha?: number}> = ({card, t, skin, alpha}) => {
  const warn = card.kind === 'warn';
  const head = <div style={{fontFamily: 'PretendardB', fontSize: 35, color: warn ? '#E5484D' : skin.heading}}>{warn ? '⚠️ ' : ''}{card.heading}</div>;
  const rows = card.rows.map((r, i) => (t < (card.rowTimes?.[i] ?? 0) ? null :
    <div key={i} style={{display: 'flex', gap: 18, fontSize: 31, fontFamily: 'PretendardSB', color: skin.body, alignItems: 'baseline',
      ...(skin.pills ? {...skin.surface, padding: '14px 30px', alignSelf: 'center'} : {})}}>
      {card.kind === 'check' ? <span style={{color: '#1aa56a'}}>✓</span> : null}
      <span style={{minWidth: r.length > 1 && !skin.pills ? (card.plain ? 250 : 210) : 0, color: r.length > 1 ? skin.key : skin.body, fontFamily: r.length > 1 ? 'PretendardB' : 'PretendardSB'}}>{r[0]}</span>
      {r[1] ? <span style={{background: !card.plain && i === card.rows.length - 1 && card.rows.length > 2 ? C.yellow : 'transparent', color: !card.plain && i === card.rows.length - 1 && card.rows.length > 2 ? C.ink : skin.body, borderRadius: 6, padding: '0 4px'}}>{r[1]}</span> : null}
    </div>
  ));
  if (skin.pills) {
    return (
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12}}>
        <div style={{...skin.surface, padding: '14px 34px'}}>{head}</div>
        {rows}
      </div>
    );
  }
  return (
    <div style={{...skin.surface, width: 780, padding: '24px 36px', display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', whiteSpace: 'nowrap', ...(alpha ? {background: `rgba(255,255,255,${alpha})`} : {})}}>
      {head}
      {rows}
      {card.note ? <div style={{fontFamily: 'PretendardM', fontSize: 22, color: skin.body, opacity: 0.6, marginTop: 2}}>{card.note}</div> : null}
    </div>
  );
};


const IconMark: React.FC<{kind: 'youtube' | 'instagram' | 'emoji'; emoji?: string}> = ({kind, emoji}) => {
  const box: React.CSSProperties = {width: 150, height: 150, borderRadius: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 30px rgba(0,0,0,.25)'};
  if (kind === 'youtube') {
    return <div style={{...box, background: '#FF0000'}}><div style={{width: 0, height: 0, borderTop: '30px solid transparent', borderBottom: '30px solid transparent', borderLeft: '52px solid #fff', marginLeft: 12}} /></div>;
  }
  if (kind === 'instagram') {
    return (
      <div style={{...box, background: 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)'}}>
        <div style={{width: 84, height: 84, border: '9px solid #fff', borderRadius: 26, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
          <div style={{width: 34, height: 34, border: '9px solid #fff', borderRadius: '50%'}} />
          <div style={{position: 'absolute', top: 6, right: 6, width: 11, height: 11, background: '#fff', borderRadius: '50%'}} />
        </div>
      </div>
    );
  }
  return <div style={{...box, background: 'rgba(255,255,255,.85)', fontSize: 88}}>{emoji}</div>;
};

// Slow push-in before a punch-in: scale eases from `from` to `to` over [start, end).
const rampScale = (ramps: EditSpec['ramps'], t: number) => {
  const r = ramps?.find(([a, b]) => t >= a && t < b);
  if (!r) return 1;
  const [a, b, from, to] = r;
  const p = (t - a) / (b - a);
  return from + (to - from) * (p * p * (3 - 2 * p));
};

export const ElliEdit: React.FC<{spec: EditSpec; skin?: Skin}> = ({spec, skin: skinName = 'solid'}) => {
  useFonts();
  const skin = SKINS[skinName] ?? SKINS.solid;
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = f / fps;
  const zoomed = spec.zooms.some(([a, b]) => t >= a && t < b);
  const scale = spec.framing
    ? (spec.framing.filter(([s0]) => s0 <= t + 1e-6).pop()?.[1] ?? 1)
    : zoomed ? 1.15 : rampScale(spec.ramps, t);
  const shown = spec.subs.filter((s) => s.text); // voiceover-only entries have no caption
  const subIdx = shown.findIndex((s, i) => t >= s.t && t < (shown[i + 1]?.t ?? spec.duration));
  const sub = subIdx >= 0 ? shown[subIdx] : null;
  const tip = spec.tips.find((x) => t >= x.start && t < x.end);
  const card = spec.cards.find((c) => t >= c.start && t < c.end);
  const tiles = (spec.tiles ?? []).filter((x) => t >= x.start && t < x.end);
  const icons = (spec.icons ?? []).filter((x) => t < x.end);
  const bubbles = (spec.bubbles ?? []).filter((x) => t >= x.start && t < x.end);
  const scatter = (spec.scatter ?? []).filter((x) => t >= x.start && t < x.end);
  const overlay = (spec.overlays ?? []).find((x) => t >= x.start && t < x.end);
  const chat = (spec.chats ?? []).find((x) => t >= x.start && t < x.end);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <AbsoluteFill style={{transform: `scale(${scale})`, transformOrigin: '50% 38%'}}>
        <OffthreadVideo src={staticFile(spec.video)} muted />
      </AbsoluteFill>
      {spec.title && t < spec.title.end ? <Title spec={spec.title} f={f} fps={fps} /> : null}
      {tip ? <Pop key={`tip${tip.n}`} from={Math.round(tip.start * fps)}><TipBadge n={tip.n} total={spec.total} label={tip.label} skin={skin} /></Pop> : null}
      {card ? (
        <Pop key={card.start} from={Math.round(card.start * fps)} style={{position: 'absolute', top: SAFE_TOP + 80, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
          <InfoCard card={card} t={t} skin={skin} alpha={card.alpha ?? spec.cardAlpha} />
        </Pop>
      ) : null}
      {tiles.length ? (
        <div style={{position: 'absolute', top: SAFE_TOP + 80, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 24}}>
          {tiles.map((x) => (
            <Pop key={x.title} from={Math.round(x.start * fps)}>
              <div style={{...skin.surface, ...(spec.cardAlpha ? {background: `rgba(255,255,255,${spec.cardAlpha})`} : {}), borderRadius: skin.pills ? 48 : skin.surface.borderRadius, width: 380, padding: '22px 30px', display: 'flex', flexDirection: 'column', gap: 6}}>
                <div style={{fontFamily: 'PretendardB', fontSize: 44, color: skin.key}}>{x.title}</div>
                <div style={{fontFamily: 'PretendardSB', fontSize: 30, color: skin.body, lineHeight: 1.3, whiteSpace: 'pre-line'}}>{x.body}</div>
              </div>
            </Pop>
          ))}
        </div>
      ) : null}
      {icons.length && t >= Math.min(...icons.map((x) => x.start)) ? (
        <div style={{position: 'absolute', top: SAFE_TOP + 40, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 56}}>
          {icons.map((x) => (
            <div key={x.label} style={{width: 190, visibility: t >= x.start ? 'visible' : 'hidden'}}>
              <Pop from={Math.round(x.start * fps)} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14}}>
                <IconMark kind={x.kind} emoji={x.emoji} />
                <span style={{fontFamily: 'PretendardB', fontSize: 34, color: '#fff', textShadow: EMPH_SHADOW}}>{x.label}</span>
              </Pop>
            </div>
          ))}
        </div>
      ) : null}
      {overlay ? (
        <Pop key={overlay.src} from={Math.round(overlay.start * fps)} style={{position: 'absolute', top: SAFE_TOP, bottom: 1920 - (SUB_Y - 28), left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'flex-end'}}>
          {overlay.frame === false ? (
            <Img src={staticFile(overlay.src)} style={{width: overlay.width ?? 820, display: 'block'}} />
          ) : (
            <div style={{...skin.surface, padding: 16, borderRadius: 44}}>
              <Img src={staticFile(overlay.src)} style={{width: overlay.width ?? 820, display: 'block', borderRadius: 30}} />
            </div>
          )}
        </Pop>
      ) : null}
      {chat ? (
        <Pop key={chat.start} from={Math.round(chat.start * fps)} style={{position: 'absolute', top: SAFE_TOP + 10, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
          <ChatPanel c={chat} t={t} fps={fps} skin={skin} />
        </Pop>
      ) : null}
      {spec.list && t >= spec.list.start && t < spec.list.end ? (
        <Pop from={Math.round(spec.list.start * fps)} style={{position: 'absolute', top: SAFE_TOP + 20, left: 70}}>
          <div style={{...skin.surface, background: 'rgba(255,255,255,.72)', borderRadius: 40, padding: '24px 34px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 330}}>
            <div style={{fontFamily: 'PretendardB', fontSize: 36, color: C.ink, marginBottom: 4}}>{spec.list.title}</div>
            {spec.list.items.filter((it) => t >= it.t).map((it) => (
              <Pop key={it.text} from={Math.round(it.t * fps)}>
                <div style={{fontFamily: 'PretendardSB', fontSize: 34, color: '#2a2a2c'}}>✓ {it.text}</div>
              </Pop>
            ))}
          </div>
        </Pop>
      ) : null}
      {scatter.map((x) => (
        <div key={x.emoji + x.x} style={{position: 'absolute', left: x.x, top: x.y, transform: `rotate(${x.rot ?? 0}deg)`}}>
          <Pop from={Math.round(x.start * fps)}>
            <div style={{...skin.surface, background: 'rgba(255,255,255,.78)', borderRadius: 34, width: 120, height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 66}}>{x.emoji}</div>
          </Pop>
        </div>
      ))}
      {bubbles.map((x) => {
        const left = x.side !== 'right';
        return (
          <div key={x.text} style={{position: 'absolute', top: SAFE_TOP + 250, left: 0, right: 0, display: 'flex', justifyContent: 'center', transform: `translateX(${left ? -40 : 40}px) rotate(${left ? -2.5 : 2.5}deg)`}}>
            <Pop from={Math.round(x.start * fps)} style={{position: 'relative'}}>
              <div style={{...skin.surface, background: 'rgba(255,255,255,.88)', borderRadius: 60, padding: '26px 46px', fontFamily: 'PretendardB', fontSize: 50, color: C.ink, whiteSpace: 'nowrap'}}>{x.text}</div>
              {/* thought-bubble tail: two dots trailing toward the speaker */}
              <div style={{position: 'absolute', bottom: -34, left: left ? '62%' : '32%', width: 30, height: 30, borderRadius: '50%', background: 'rgba(255,255,255,.88)', boxShadow: '0 6px 14px rgba(0,0,0,.15)'}} />
              <div style={{position: 'absolute', bottom: -64, left: left ? '58%' : '38%', width: 17, height: 17, borderRadius: '50%', background: 'rgba(255,255,255,.88)', boxShadow: '0 4px 10px rgba(0,0,0,.15)'}} />
            </Pop>
          </div>
        );
      })}
      {spec.cta && t >= spec.cta.start ? (
        <Pop from={Math.round(spec.cta.start * fps)} style={{position: 'absolute', top: 160, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
          <div style={{background: C.mint, color: C.ink, fontFamily: 'PretendardB', fontSize: 46, lineHeight: 1.35, textAlign: 'center', padding: '20px 40px', borderRadius: 8, whiteSpace: 'pre-line'}}>{spec.cta.text}</div>
        </Pop>
      ) : null}
      {sub ? <Subtitle sub={sub} age={t - sub.t} /> : null}
    </AbsoluteFill>
  );
};
