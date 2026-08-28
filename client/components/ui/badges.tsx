import {
  CRITICALITY_STYLES,
  EXPOSURE_STYLES,
  NODE_STYLES,
  SEVERITY_STYLES,
  riskScoreTone,
  cn
} from '@/lib/design';
import type { Criticality, Exposure, NodeType, Severity } from '@/lib/types';
import { Badge } from './primitives';

export function SeverityBadge({ severity }: { severity: Severity }) {
  const style = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.MEDIUM;
  return <Badge className={style.chip}>{style.label}</Badge>;
}

export function ExposureBadge({ exposure, score }: { exposure: Exposure; score?: number }) {
  const style = EXPOSURE_STYLES[exposure] ?? EXPOSURE_STYLES.LOW;
  return (
    <Badge className={style.chip}>
      {style.label}
      {score !== undefined ? <span className="tabular font-bold opacity-70">{score}</span> : null}
    </Badge>
  );
}

export function CriticalityBadge({ criticality }: { criticality: Criticality }) {
  return <Badge className={CRITICALITY_STYLES[criticality] ?? CRITICALITY_STYLES.LOW}>{criticality}</Badge>;
}

export function NodeTypeBadge({ type }: { type: NodeType }) {
  const style = NODE_STYLES[type] ?? NODE_STYLES.unknown;
  return (
    <Badge className={style.chip} dot={style.dot}>
      {style.label}
    </Badge>
  );
}

export function RiskScoreBadge({ score, label }: { score: number; label?: string }) {
  return (
    <Badge className={riskScoreTone(score).chip}>
      {label ? `${label} ` : ''}
      <span className="tabular">{score}</span>
    </Badge>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const active = status === 'ACTIVE';
  return (
    <Badge
      className={cn(
        active ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-slate-100 text-slate-600 ring-slate-200'
      )}
      dot={active ? 'bg-red-600' : 'bg-slate-400'}
    >
      {active ? 'Active' : 'Monitoring'}
    </Badge>
  );
}

export function SoleSourceBadge() {
  return <Badge className="bg-orange-50 text-orange-800 ring-orange-200">Sole source</Badge>;
}
