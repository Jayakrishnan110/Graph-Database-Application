import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Criticality, Exposure, NodeType, RelationshipType, Severity } from './types';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/**
 * One entry per node label. Every surface that renders a node — badge, table
 * row, legend, graph canvas — reads its colours from here, so "supplier" is the
 * same green everywhere.
 */
export const NODE_STYLES: Record<
  NodeType,
  { label: string; hex: string; chip: string; dot: string; ring: string; soft: string }
> = {
  product: {
    label: 'Product',
    hex: '#6D28D9',
    chip: 'bg-violet-50 text-violet-700 ring-violet-200',
    dot: 'bg-violet-600',
    ring: 'ring-violet-300',
    soft: 'bg-violet-50'
  },
  part: {
    label: 'Part',
    hex: '#1D4ED8',
    chip: 'bg-blue-50 text-blue-700 ring-blue-200',
    dot: 'bg-blue-700',
    ring: 'ring-blue-300',
    soft: 'bg-blue-50'
  },
  supplier: {
    label: 'Supplier',
    hex: '#047857',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-700',
    ring: 'ring-emerald-300',
    soft: 'bg-emerald-50'
  },
  country: {
    label: 'Country',
    hex: '#B45309',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-600',
    ring: 'ring-amber-300',
    soft: 'bg-amber-50'
  },
  risk: {
    label: 'Risk event',
    hex: '#B91C1C',
    chip: 'bg-red-50 text-red-700 ring-red-200',
    dot: 'bg-red-700',
    ring: 'ring-red-300',
    soft: 'bg-red-50'
  },
  category: {
    label: 'Category',
    hex: '#4B5563',
    chip: 'bg-slate-100 text-slate-700 ring-slate-200',
    dot: 'bg-slate-500',
    ring: 'ring-slate-300',
    soft: 'bg-slate-50'
  },
  unknown: {
    label: 'Node',
    hex: '#64748B',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    dot: 'bg-slate-400',
    ring: 'ring-slate-200',
    soft: 'bg-slate-50'
  }
};

export const SEVERITY_STYLES: Record<Severity, { chip: string; bar: string; label: string }> = {
  CRITICAL: { chip: 'bg-red-100 text-red-900 ring-red-300', bar: 'bg-red-700', label: 'Critical' },
  HIGH: { chip: 'bg-red-50 text-red-700 ring-red-200', bar: 'bg-red-600', label: 'High' },
  MEDIUM: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500', label: 'Medium' },
  LOW: { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200', bar: 'bg-emerald-600', label: 'Low' }
};

export const EXPOSURE_STYLES: Record<Exposure, { chip: string; bar: string; label: string }> = {
  HIGH: { chip: 'bg-red-50 text-red-700 ring-red-200', bar: 'bg-red-600', label: 'High' },
  MEDIUM: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500', label: 'Medium' },
  LOW: { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200', bar: 'bg-emerald-600', label: 'Low' }
};

export const CRITICALITY_STYLES: Record<Criticality, string> = {
  HIGH: 'bg-red-50 text-red-700 ring-red-200',
  MEDIUM: 'bg-amber-50 text-amber-800 ring-amber-200',
  LOW: 'bg-slate-100 text-slate-600 ring-slate-200'
};

export const RELATIONSHIP_LABELS: Record<RelationshipType, string> = {
  REQUIRES: 'REQUIRES',
  SUPPLIED_BY: 'SUPPLIED_BY',
  DEPENDS_ON: 'DEPENDS_ON',
  LOCATED_IN: 'LOCATED_IN',
  AFFECTS: 'AFFECTS',
  BELONGS_TO: 'BELONGS_TO'
};

/** Colour ramp for a 0-100 country risk score. */
export function riskScoreTone(score: number) {
  if (score >= 60) return { chip: 'bg-red-50 text-red-700 ring-red-200', bar: 'bg-red-600' };
  if (score >= 35) return { chip: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500' };
  return { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200', bar: 'bg-emerald-600' };
}

export const NODE_ROUTES: Partial<Record<NodeType, (id: string) => string>> = {
  product: (id) => `/products/${id}`,
  supplier: (id) => `/suppliers/${id}`,
  risk: (id) => `/risks/${id}`
};
