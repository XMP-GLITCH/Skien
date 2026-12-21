import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_PREFS, getSetting, save, setSetting, uid, type Piece, type Prefs, type StitchEntry } from '../db';
import { byCourseOrder, HOOKS, PATTERN_SOURCES, PLIES, PROJECT_TYPES, SWATCHES, YARN_TYPES, YARN_WEIGHTS } from '../presets';
import { AddChip, ChipToggle, Sheet } from './ui';

const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function stripItems(p: Piece, names: Record<string, StitchEntry>) {
  const items: { key: string; text: string; colour?: string }[] = [];
  if (p.projectType) items.push({ key: 'pt', text: p.projectType });
  if (p.yarnWeight !== undefined) items.push({ key: 'yw', text: `${YARN_WEIGHTS[p.yarnWeight]?.name} yarn` });
  p.yarnTypes.forEach((y) => items.push({ key: 'yt' + y, text: y + (y === 'Milk cotton' && p.ply ? ` ${p.ply}` : '') }));
  p.colours.forEach((c) => items.push({ key: 'c' + c, text: '', colour: c }));
  if (p.hookMm) items.push({ key: 'h', text: `${p.hookMm} mm hook` });
  p.stitches.forEach((s) => names[s] && items.push({ key: 's' + s, text: names[s].abbr }));
  p.techniques.forEach((s) => names[s] && items.push({ key: 't' + s, text: names[s].name }));
  if (p.patternSource) items.push({ key: 'ps', text: p.patternSource });
  return items;
}

export default function StripSheet({ piece, open, onClose, update }: {
  piece: Piece; open: boolean; onClose: () => void; update: (patch: Partial<Piece>) => void;
}) {
  const stitches = (useLiveQuery(() => db.stitches.filter((s) => !s.deleted).toArray(), []) ?? []).sort(byCourseOrder);
  const prefs = useLiveQuery(() => getSetting<Prefs>('prefs', DEFAULT_PREFS), []) ?? DEFAULT_PREFS;
  const p = piece;
  const weight = p.yarnWeight !== undefined ? YARN_WEIGHTS[p.yarnWeight] : undefined;

  const addStitch = async (name: string, kind: 'stitch' | 'technique') => {
    const rec: StitchEntry = { id: uid(), name, abbr: name.toLowerCase(), kind, isPreset: 0, links: [], photoAssetIds: [], updatedAt: '' };
    await save('stitches', rec);
    update(kind === 'stitch' ? { stitches: [...p.stitches, rec.id] } : { techniques: [...p.techniques, rec.id] });
  };
  const addCustom = async (field: 'customProjectTypes' | 'customYarnTypes', v: string) => {
    await setSetting('prefs', { ...prefs, [field]: [...(prefs[field] ?? []), v] });
  };

  return (
    <Sheet open={open} onClose={onClose} title="What I'm using" wide>
      <div className="strip-groups">
        <Group label="Project type">
          {[...PROJECT_TYPES, ...(prefs.customProjectTypes ?? [])].map((t) => (
            <ChipToggle key={t} on={p.projectType === t} onClick={() => update({ projectType: p.projectType === t ? undefined : t })}>{t}</ChipToggle>
          ))}
          <AddChip onAdd={(v) => { addCustom('customProjectTypes', v); update({ projectType: v }); }} />
        </Group>

        <Group label="Yarn weight" hint={weight ? `Suggested hook: ${weight.hook}` : undefined}>
          {YARN_WEIGHTS.map((w) => (
            <ChipToggle key={w.n} on={p.yarnWeight === w.n} onClick={() => update({ yarnWeight: p.yarnWeight === w.n ? undefined : w.n })}>
              <small>{w.n}</small> {w.name}
            </ChipToggle>
          ))}
        </Group>

        <Group label="Yarn">
          {[...YARN_TYPES, ...(prefs.customYarnTypes ?? [])].map((t) => (
            <ChipToggle key={t} on={p.yarnTypes.includes(t)} onClick={() => update({ yarnTypes: toggle(p.yarnTypes, t) })}>{t}</ChipToggle>
          ))}
          <AddChip onAdd={(v) => { addCustom('customYarnTypes', v); update({ yarnTypes: [...p.yarnTypes, v] }); }} />
        </Group>
        {p.yarnTypes.includes('Milk cotton') && (
          <Group label="Milk cotton ply">
            {PLIES.map((t) => (
              <ChipToggle key={t} on={p.ply === t} onClick={() => update({ ply: p.ply === t ? undefined : t })}>{t}</ChipToggle>
            ))}
          </Group>
        )}

        <Group label="Colours">
          {SWATCHES.map((c) => (
            <button key={c} className={`swatch ${p.colours.includes(c) ? 'on' : ''}`} style={{ background: c }}
              onClick={() => update({ colours: toggle(p.colours, c) })} aria-label={`Colour ${c}`} aria-pressed={p.colours.includes(c)} />
          ))}
          <label className="swatch custom" aria-label="Pick any colour">
            +
            <input type="color" onChange={(e) => update({ colours: [...p.colours.filter((c) => c !== e.target.value), e.target.value] })} />
          </label>
          {p.colours.filter((c) => !SWATCHES.includes(c)).map((c) => (
            <button key={c} className="swatch on" style={{ background: c }} onClick={() => update({ colours: toggle(p.colours, c) })} aria-label={`Colour ${c}`} />
          ))}
        </Group>

        <Group label="Hook">
          {HOOKS.map((h) => {
            const suggested = weight && h >= weight.hookMin && h <= weight.hookMax;
            return (
              <ChipToggle key={h} on={p.hookMm === h} onClick={() => update({ hookMm: p.hookMm === h ? undefined : h })}>
                {h.toFixed(1)} mm{suggested && p.hookMm !== h ? <small> ✓</small> : null}
              </ChipToggle>
            );
          })}
        </Group>

        <Group label="Stitches">
          {stitches.filter((s) => s.kind === 'stitch').map((s) => (
            <ChipToggle key={s.id} on={p.stitches.includes(s.id)} onClick={() => update({ stitches: toggle(p.stitches, s.id) })} title={s.name}>
              {s.abbr}{s.abbr.toLowerCase() !== s.name.toLowerCase() && <small>{s.name}</small>}
            </ChipToggle>
          ))}
          <AddChip onAdd={(v) => addStitch(v, 'stitch')} />
        </Group>

        <Group label="Techniques">
          {stitches.filter((s) => s.kind === 'technique').map((s) => (
            <ChipToggle key={s.id} on={p.techniques.includes(s.id)} onClick={() => update({ techniques: toggle(p.techniques, s.id) })}>{s.name}</ChipToggle>
          ))}
          <AddChip onAdd={(v) => addStitch(v, 'technique')} />
        </Group>

        <Group label="Pattern from">
          {PATTERN_SOURCES.map((t) => (
            <ChipToggle key={t} on={p.patternSource === t} onClick={() => update({ patternSource: p.patternSource === t ? undefined : t })}>{t}</ChipToggle>
          ))}
        </Group>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="strip-group">
      <div className="spread" style={{ marginBottom: 10 }}>
        <span className="label">{label}</span>
        {hint && <span className="muted" style={{ fontSize: 14 }}>{hint}</span>}
      </div>
      <div className="chips">{children}</div>
    </div>
  );
}
